/**
 * Разбор текста LDraw (.ldr / .mpd) без three.js:
 *   • подмодели (секции «0 FILE»), чтобы назначать их насадками;
 *   • текст модели без выбранных подмоделей и отдельный текст для каждой из них —
 *     насадку грузим отдельно и вращаем вокруг своей оси;
 *   • положения шин — колея, диаметр колёс и положение оси из самой модели.
 *
 * Матрица ссылки «1 colour x y z a b c d e f g h i file»: p' = R·p + t,
 * R = [[a b c] [d e f] [g h i]], t = (x, y, z). Единицы — LDU (1 LDU = 0.4 мм), ось Y вниз.
 */

export const LDU_TO_MM = 0.4;

const REF = /^\s*1\s+(\S+)\s+((?:\S+\s+){12})(.+?)\s*$/;
const FILE = /^\s*0\s+FILE\s+(.+?)\s*$/i;

export const normName = (name) => name.trim().replace(/\\/g, '/').toLowerCase();

/** { files: Map<ключ, { name, lines }>, order: [ключи], main: ключ главной модели } */
export function parseMpd(text) {
  const lines = text.split(/\r?\n/);
  const files = new Map();
  const order = [];
  const multi = lines.some((l) => FILE.test(l));
  let current = null;

  if (!multi) {
    current = { name: 'main.ldr', lines };
    files.set('main.ldr', current);
    return { files, order: ['main.ldr'], main: 'main.ldr' };
  }
  for (const line of lines) {
    const m = line.match(FILE);
    if (m) {
      const key = normName(m[1]);
      current = files.get(key) ?? null;
      if (!current) {
        current = { name: m[1].trim(), lines: [], part: false };
        files.set(key, current);
        order.push(key);
      } else {
        current = null; // повтор имени — игнорируем, как LDraw-редакторы
      }
      continue;
    }
    if (/^\s*0\s+NOFILE\b/i.test(line)) {
      current = null;
      continue;
    }
    if (current) {
      // деталь библиотеки, встроенная в файл (model2.ldr из Studio), — не подмодель
      if (/^\s*0\s+!LDRAW_ORG\s+(Part|Primitive|Subpart|Shortcut)/i.test(line)) current.part = true;
      current.lines.push(line);
    }
  }
  return { files, order, main: order[0] };
}

/** Ссылка на деталь или подмодель: { colour, t, r, file } или null. */
export function parseRef(line) {
  const m = line.match(REF);
  if (!m) return null;
  const n = m[2].trim().split(/\s+/).map(Number);
  if (n.length !== 12 || n.some((v) => !Number.isFinite(v))) return null;
  return { colour: m[1], t: n.slice(0, 3), r: n.slice(3), file: m[3] };
}

const IDENTITY = { t: [0, 0, 0], r: [1, 0, 0, 0, 1, 0, 0, 0, 1] };

function compose(parent, child) {
  const a = parent.r;
  const b = child.r;
  const r = [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
  const [x, y, z] = child.t;
  const t = [
    a[0] * x + a[1] * y + a[2] * z + parent.t[0],
    a[3] * x + a[4] * y + a[5] * z + parent.t[1],
    a[6] * x + a[7] * y + a[8] * z + parent.t[2],
  ];
  return { t, r };
}

/**
 * Обход модели от главной секции. onRef(ref, transform, colour, inSubmodel) вызывается
 * для каждой ссылки; вернуть false — не заходить внутрь подмодели.
 */
function walk(mpd, onRef) {
  const visit = (key, transform, colour, depth) => {
    if (depth > 32) return;
    const file = mpd.files.get(key);
    if (!file) return;
    for (const line of file.lines) {
      const ref = parseRef(line);
      if (!ref) continue;
      const child = compose(transform, ref);
      const refColour = ref.colour === '16' ? colour : ref.colour;
      const childKey = normName(ref.file);
      const isSubmodel = mpd.files.has(childKey) && !mpd.files.get(childKey).part;
      if (onRef(ref, child, refColour, isSubmodel) === false || !isSubmodel) continue;
      visit(childKey, child, refColour, depth + 1);
    }
  };
  visit(mpd.main, IDENTITY, '16', 0);
}

/** Имена подмоделей (все секции, кроме главной). */
export function submodelNames(mpd) {
  return mpd.order.slice(1).filter((key) => !mpd.files.get(key).part).map((key) => mpd.files.get(key).name);
}

const fmt = (v) => String(Number(v.toFixed(5)));
const refLine = (colour, { t, r }, file) => `1 ${colour} ${t.map(fmt).join(' ')} ${r.map(fmt).join(' ')} ${file}`;

/**
 * Текст MPD с переименованными секциями (prefix + номер) — так встроенные подмодели
 * разных загрузок не путаются в кэше LDrawLoader. dropRefs — ключи подмоделей,
 * ссылки на которые убираются (насадки грузятся отдельно).
 */
function serialize(mpd, prefix, { dropRefs = new Set(), mainKey = mpd.main, header = [] } = {}) {
  // встроенные детали сохраняют свои имена — загрузчик ищет их по имени детали
  const rename = new Map(mpd.order.filter((key) => !mpd.files.get(key).part).map((key, i) => [key, `${prefix}${i}.ldr`]));
  const order = [mainKey, ...mpd.order.filter((k) => k !== mainKey)];
  const out = [...header];
  order.forEach((key) => {
    out.push(`0 FILE ${rename.get(key) ?? mpd.files.get(key).name}`);
    mpd.files.get(key).lines.forEach((line) => {
      const ref = parseRef(line);
      if (!ref) {
        if (!FILE.test(line)) out.push(line);
        return;
      }
      const target = normName(ref.file);
      if (dropRefs.has(target)) return;
      out.push(rename.has(target) ? refLine(ref.colour, ref, rename.get(target)) : line);
    });
    out.push('0 NOFILE');
  });
  return { text: out.join('\n'), rename };
}

let loadCounter = 0;

/**
 * Делит модель на корпус и насадки. У каждого текста свой префикс имён,
 * поэтому корпус и насадки не делят записи в кэше LDrawLoader.
 * @param keys нормализованные имена подмоделей-насадок
 * Возвращает bodyText и attachments: [{ key, text, count }].
 */
export function splitModel(mpd, keys) {
  loadCounter += 1;
  const prefix = `frs${loadCounter}_`;
  const dropRefs = new Set(keys);
  const body = serialize(mpd, prefix, { dropRefs });

  const attachments = keys.map((key, index) => {
    const own = serialize(mpd, `${prefix}a${index}_`);
    const placements = [];
    walk(mpd, (ref, transform, colour, isSubmodel) => {
      const target = normName(ref.file);
      if (target === key) {
        placements.push(refLine(colour, transform, own.rename.get(key)));
        return false;
      }
      return !dropRefs.has(target) && isSubmodel;
    });
    // Обёртка — главная секция: все вхождения насадки в тех же местах, что в модели
    const wrapper = `0 FILE ${prefix}a${index}_wrap.ldr`;
    return { key, count: placements.length, text: [wrapper, ...placements, '0 NOFILE', own.text].join('\n') };
  });
  return { bodyText: body.text, attachments };
}

/** Текст модели как есть, но с уникальными именами секций. */
export function uniqueModelText(mpd) {
  loadCounter += 1;
  return serialize(mpd, `frs${loadCounter}_`).text;
}

/** Все детали библиотеки в модели: [{ file, t }] (t — положение в LDU). */
export function collectParts(mpd) {
  const parts = [];
  walk(mpd, (ref, transform, _colour, isSubmodel) => {
    if (!isSubmodel) parts.push({ file: normName(ref.file), t: transform.t });
  });
  return parts;
}

/** Описание детали: размеры шины или колеса из первой строки файла библиотеки. */
export function describeTyre(description) {
  const tyre = /\b(tyre|tire)\b/i.test(description);
  const wheel = /\bwheel\b/i.test(description);
  const dims = description.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i);
  if (!(tyre || wheel) || !dims) return null;
  return { kind: tyre ? 'tyre' : 'wheel', diameter: Number(dims[1]), width: Number(dims[2]) };
}

/**
 * Ведущие колёса по положениям шин в системе робота.
 * @param items [{ file, kind, diameter, width, forward, lateral }] (мм)
 * Возвращает { diameter, width, track, axle, file, kind } или null.
 */
export function pickDriveWheels(items) {
  const pool = items.some((i) => i.kind === 'tyre') ? items.filter((i) => i.kind === 'tyre') : items;
  const byFile = new Map();
  pool.forEach((i) => byFile.set(i.file, [...(byFile.get(i.file) ?? []), i]));
  const groups = [...byFile.values()].filter((g) => g.length >= 2).sort((a, b) => b[0].diameter - a[0].diameter);
  for (const group of groups) {
    let best = null;
    for (let a = 0; a < group.length; a += 1) {
      for (let b = a + 1; b < group.length; b += 1) {
        const lateral = Math.abs(group[a].lateral - group[b].lateral);
        const along = Math.abs(group[a].forward - group[b].forward);
        if (along > 24 || lateral < 30) continue; // колёса одной оси стоят напротив друг друга
        if (!best || lateral > best.lateral) best = { a: group[a], b: group[b], lateral };
      }
    }
    if (best) {
      return {
        diameter: best.a.diameter,
        width: best.a.width,
        track: Math.round(best.lateral * 10) / 10,
        axle: Math.round(((best.a.forward + best.b.forward) / 2) * 10) / 10,
        file: best.a.file,
        kind: best.a.kind,
      };
    }
  }
  return null;
}
