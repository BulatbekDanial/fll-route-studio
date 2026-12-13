/**
 * Проверка данных из файлов и localStorage: всё неизвестное отбрасывается,
 * старые форматы переводятся в текущий.
 */
import { BOUNDS, DEFAULT_ATTACHMENT, DEFAULT_CHANGEOVER, DEFAULT_ROBOT, DEFAULT_SETTINGS, PORTS } from '../config/fieldConfig.js';
import { MISSIONS } from '../config/seasons/bioglow.js';
import { createWaypoint } from './pathPlanner.js';

const num = (value, fallback) => (value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : fallback);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const dir = (v) => (Number(v) < 0 ? -1 : 1);
const MISSION_IDS = new Set(MISSIONS.map((m) => m.id));

/** Одно действие в точке маршрута. */
export function sanitizeAction(action) {
  if (!action || typeof action !== 'object') return null;
  switch (action.type) {
    case 'motor':
      if (!PORTS.includes(action.port)) return null;
      return { type: 'motor', port: action.port, degrees: num(action.degrees, 90), speed: clamp(Math.abs(num(action.speed, 500)), 10, 1100) };
    case 'wait':
      return { type: 'wait', ms: clamp(num(action.ms, 500), 0, 60000) };
    case 'wall':
      return { type: 'wall', direction: dir(action.direction), speed: clamp(num(action.speed, 150), 30, 500) };
    case 'line':
      return {
        type: 'line',
        direction: dir(action.direction),
        speed: clamp(num(action.speed, 150), 20, 600),
        max: clamp(num(action.max, 400), 10, 2500),
      };
    default:
      return null;
  }
}

/** Действия точки: новый формат actions[] или старый одиночный attachmentAction. */
function sanitizeActions(item) {
  const list = Array.isArray(item?.actions) ? item.actions : item?.attachmentAction ? [item.attachmentAction] : [];
  return list.map(sanitizeAction).filter(Boolean);
}

/** Точки из файла: координаты в пределах стола, новые id. */
export function sanitizeWaypoints(list) {
  if (!Array.isArray(list)) throw new Error('В файле нет списка точек (waypoints).');
  return list.map((item, i) => {
    const wp = createWaypoint(clamp(num(item?.x, 0), BOUNDS.minX, BOUNDS.maxX), clamp(num(item?.y, 0), BOUNDS.minY, BOUNDS.maxY), {
      speed: clamp(num(item?.speed, DEFAULT_ROBOT.defaultSpeed), 10, 1000),
      angle: item?.angle == null ? (i === 0 ? 90 : null) : num(item.angle, 90),
    });
    wp.reverse = Boolean(item?.reverse);
    wp.path = item?.path === 'arc' ? 'arc' : 'line';
    wp.mission = MISSION_IDS.has(item?.mission) ? item.mission : null;
    wp.actions = sanitizeActions(item);
    return wp;
  });
}

let attachmentCounter = 0;
export function createAttachment(patch = {}) {
  attachmentCounter += 1;
  return { ...DEFAULT_ATTACHMENT, pivot: { ...DEFAULT_ATTACHMENT.pivot }, ...patch, id: `att-${Date.now().toString(36)}-${attachmentCounter}` };
}

function sanitizeAttachments(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((a) => a && typeof a.submodel === 'string')
    .map((a) =>
      createAttachment({
        submodel: a.submodel,
        port: PORTS.includes(a.port) ? a.port : DEFAULT_ATTACHMENT.port,
        axis: ['x', 'y', 'z'].includes(a.axis) ? a.axis : 'z',
        ratio: clamp(num(a.ratio, 1), -50, 50),
        pivot: { x: num(a.pivot?.x, 0), y: num(a.pivot?.y, 0), z: num(a.pivot?.z, 0) },
      }),
    );
}

// Габариты прежнего робота по умолчанию (Альфа, до v0.10): такие сохранения переводим на новый
// прежние размеры по умолчанию (Альфа и первая версия Navy Sharks) — заменяются текущими
const OLD_DEFAULTS = [
  { axleTrack: 96, length: 136, width: 120, height: 108, modelYaw: 0, pivotOffset: 0 },
  { axleTrack: 170, length: 121, width: 200, height: 89, modelYaw: -90, pivotOffset: 16 },
];

export function sanitizeRobot(data) {
  const robot = { ...DEFAULT_ROBOT, attachments: [] };
  if (!data || typeof data !== 'object') return robot;
  const old = OLD_DEFAULTS.find((d) => Object.entries(d).every(([k, v]) => Number(data[k]) === v));
  Object.keys(DEFAULT_ROBOT).forEach((key) => {
    if (old && key in old) return;
    const value = data[key];
    if (typeof DEFAULT_ROBOT[key] === 'number' && value !== null && value !== '' && Number.isFinite(Number(value))) robot[key] = Number(value);
    if (typeof DEFAULT_ROBOT[key] === 'string' && PORTS.includes(value)) robot[key] = value;
  });
  robot.attachments = sanitizeAttachments(data.attachments);
  return robot;
}

export function sanitizeSettings(data) {
  const settings = { ...DEFAULT_SETTINGS, docks: { ...DEFAULT_SETTINGS.docks } };
  if (!data || typeof data !== 'object') return settings;
  Object.keys(DEFAULT_SETTINGS).forEach((key) => {
    if (typeof DEFAULT_SETTINGS[key] === 'boolean' && typeof data[key] === 'boolean') settings[key] = data[key];
    if (typeof DEFAULT_SETTINGS[key] === 'number' && Number.isFinite(Number(data[key]))) settings[key] = clamp(Number(data[key]), 0, 20);
  });
  const docks = data.docks;
  const values = docks ? Object.values(docks) : [];
  // доки — перестановка M13, M14, M15
  if (docks && ['mine', 'city', 'farm'].every((k) => ['M13', 'M14', 'M15'].includes(docks[k])) && new Set(values).size === 3) {
    settings.docks = { mine: docks.mine, city: docks.city, farm: docks.farm };
  }
  return settings;
}

let runCounter = 0;
export function createRun(name, waypoints = [], changeover = DEFAULT_CHANGEOVER) {
  runCounter += 1;
  return { id: `run-${Date.now().toString(36)}-${runCounter}`, name, waypoints, changeover };
}

export function sanitizeRuns(list) {
  if (!Array.isArray(list) || !list.length) return [createRun('Заезд 1')];
  return list.map((r, i) =>
    createRun(
      typeof r?.name === 'string' ? r.name : `Заезд ${i + 1}`,
      sanitizeWaypoints(r?.waypoints ?? []),
      clamp(num(r?.changeover, DEFAULT_CHANGEOVER), 0, 120),
    ),
  );
}

let entryCounter = 0;
export function createJournalEntry(runName, results) {
  entryCounter += 1;
  return { id: `try-${Date.now().toString(36)}-${entryCounter}`, ts: Date.now(), runName, results };
}

/** Журнал тренировок: [{ id, ts, runName, results: { M02: 20, ... } }]. */
export function sanitizeJournal(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((e) => e && typeof e.results === 'object' && e.results)
    .slice(-1000)
    .map((e) => {
      const results = {};
      Object.entries(e.results).forEach(([id, points]) => {
        if (MISSION_IDS.has(id) && Number.isFinite(Number(points))) results[id] = clamp(Number(points), 0, 100);
      });
      const entry = createJournalEntry(typeof e.runName === 'string' ? e.runName : '', results);
      entry.ts = Number.isFinite(Number(e.ts)) ? Number(e.ts) : Date.now();
      return entry;
    });
}
