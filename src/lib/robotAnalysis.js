/**
 * Разбор модели робота для гаража.
 *
 * analyzeRobot — без интернета: детали из файла LDraw / Studio и их описания из библиотеки
 * LDraw (первая строка файла детали) → моторы, датчики, хаб, колёса, балки, шестерни,
 * подмодели-насадки и примерная масса. CAD-модель (.glb, .stl …) — только габариты.
 *
 * askClaude — по ключу Claude API: ИИ описывает робота по этой сводке и советует, как его
 * настроить и какие миссии BIOGLOW ему по силам.
 */
import { isMeshModel, partDescription, readModelText } from '../components/LDrawLoaderComponent.jsx';
import { collectParts, describeTyre, parseMpd, submodelNames } from './ldraw.js';

const KINDS = [
  ['hub', /\bhub\b|\bbrick\b.*(prime|inventor|technic)|\bmindstorms\b.*\bbrick\b/i],
  ['motor', /\bmotor\b/i],
  ['colorSensor', /colou?r\b.*sensor|sensor.*colou?r/i],
  ['distanceSensor', /distance.*sensor|ultrasonic/i],
  ['forceSensor', /force.*sensor|touch.*sensor/i],
  ['gear', /\bgear\b|\bworm\b|\brack\b|turntable/i],
  ['beam', /\bbeam\b|liftarm|\bframe\b|panel/i],
  ['axle', /\baxle\b/i],
  ['pin', /\bpin\b|connector|bush/i],
];

// Примерная масса, г: детали LEGO в среднем лёгкие, электроника тяжёлая
const MASS = { hub: 160, motor: 60, colorSensor: 15, distanceSensor: 20, forceSensor: 15, tyre: 8, other: 1.3 };

export const KIND_NAMES = {
  hub: 'хаб',
  motor: 'моторы',
  colorSensor: 'датчики цвета',
  distanceSensor: 'датчики расстояния',
  forceSensor: 'датчики силы',
  wheel: 'колёса и шины',
  gear: 'шестерни',
  beam: 'балки и рамы',
  axle: 'оси',
  pin: 'штифты и втулки',
  other: 'прочее',
};

function classify(description) {
  if (!description) return 'other';
  if (describeTyre(description)) return 'wheel';
  return KINDS.find(([, re]) => re.test(description))?.[0] ?? 'other';
}

/**
 * @returns {{ kind: 'ldraw'|'cad', total, groups: { [kind]: [{ file, description, count }] },
 *   submodels: string[], massG: number, libraryFound: boolean }}
 */
export async function analyzeRobot(file, libraryPath) {
  if (isMeshModel(file)) return { kind: 'cad', total: 1, groups: {}, submodels: [], massG: null, libraryFound: true };
  const mpd = parseMpd(await readModelText(file));
  const parts = collectParts(mpd);
  const counts = new Map();
  parts.forEach((p) => counts.set(p.file, (counts.get(p.file) ?? 0) + 1));
  const files = [...counts.keys()];
  const descriptions = await Promise.all(files.map((f) => partDescription(libraryPath, f)));
  const groups = {};
  let massG = 0;
  files.forEach((f, i) => {
    const description = descriptions[i];
    const kind = classify(description);
    const count = counts.get(f);
    (groups[kind] ??= []).push({ file: f.replace(/\.dat$/, ''), description: description || f, count });
    massG += count * (MASS[kind] ?? (kind === 'wheel' ? MASS.tyre : MASS.other));
  });
  Object.values(groups).forEach((list) => list.sort((a, b) => b.count - a.count));
  return {
    kind: 'ldraw',
    total: parts.length,
    groups,
    submodels: submodelNames(mpd).filter((n) => n !== mpd.main),
    massG: Math.round(massG / 10) * 10,
    libraryFound: descriptions.some(Boolean),
  };
}

export const countOf = (analysis, kind) => (analysis?.groups?.[kind] ?? []).reduce((n, g) => n + g.count, 0);

/** Сводка для ИИ: текстом, без файла модели — коротко и без лишних токенов. */
function summary(robot, analysis, dimensions) {
  const lines = [`Робот «${robot.name}», файл ${robot.fileName}.`];
  if (dimensions) lines.push(`Габариты: ${dimensions.length} × ${dimensions.width} × ${dimensions.height} мм (длина × ширина × высота).`);
  if (analysis?.kind === 'cad') lines.push('Модель из CAD, состав деталей неизвестен.');
  else if (analysis) {
    lines.push(`Деталей: ${analysis.total}, примерная масса ${analysis.massG} г.`);
    Object.entries(analysis.groups).forEach(([kind, list]) => {
      const top = list
        .slice(0, kind === 'other' || kind === 'pin' ? 6 : 12)
        .map((g) => `${g.count}× ${g.description}`)
        .join('; ');
      lines.push(`${KIND_NAMES[kind] ?? kind}: ${top}`);
    });
    if (analysis.submodels.length) lines.push(`Подмодели (возможные насадки): ${analysis.submodels.join(', ')}.`);
  }
  return lines.join('\n');
}

const SYSTEM = `Ты — опытный тренер FIRST LEGO League Challenge, сезон 2026–2027 BIOGLOW.
По составу деталей робота команды опиши коротко и по делу, по-русски, простым текстом без таблиц:
1) как устроен робот: тип привода, сколько моторов и для чего они скорее всего, какие датчики;
2) какие подмодели похожи на насадки и что они могут делать;
3) риски: масса, центр тяжести, габариты (зона запуска и высота до 305 мм), люфты;
4) какие миссии BIOGLOW (M01–M15) этому роботу по силам и что доработать.
Если данных не хватает, скажи, чего не хватает. Не выдумывай детали, которых нет в списке.`;

/** Анализ робота через Claude API. Ключ хранится только в этом браузере / программе. */
export async function askClaude({ apiKey, model, robot, analysis, dimensions, signal }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model,
      max_tokens: 1500,
      system: SYSTEM,
      messages: [{ role: 'user', content: summary(robot, analysis, dimensions) }],
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? `Claude API ответил ${res.status}`);
  return (data?.content ?? [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n')
    .trim();
}
