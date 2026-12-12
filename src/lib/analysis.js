/**
 * Проверка маршрута и автосчёт.
 *
 * analyzePlan — касания моделей и бортов, проскальзывание, старт вне зоны запуска,
 * ненадёжный упор в борт, линия не найдена. Робот — прямоугольник габаритов,
 * позы берутся из плана с шагом ~15 мм и ~5°. Касание модели не всегда ошибка
 * (рычаги надо толкать), поэтому это замечание, а не ошибка.
 *
 * computeTriggers — когда робот (с запасом на насадку) впервые дотягивается до точки
 * начисления очков или задевает модель, которую трогать нельзя.
 */
import { BOUNDS, DRIVE_LIMITS, LAUNCH_AREAS, MAT } from '../config/fieldConfig.js';
import { partFootprint, pointInPolygon, polygonsOverlap, robotCorners } from './geometry.js';
import { poseInCommand, profileTime } from './pathPlanner.js';

const MOVING = new Set(['straight', 'arc', 'turn', 'wall', 'line']);
const MAX_WALL_APPROACH = 25; // град: под большим углом робот о борт не выравнивается

/** Сколько поз проверять внутри команды. */
function samplesFor(c, step = 15) {
  switch (c.type) {
    case 'straight':
    case 'line':
    case 'wall':
      return Math.max(1, Math.ceil(Math.abs(c.distance) / step));
    case 'arc':
      return Math.max(2, Math.ceil(Math.max(Math.abs(c.distance) / step, Math.abs(c.sweep) / 5)));
    case 'turn':
      return Math.max(1, Math.ceil(Math.abs(c.delta) / 5));
    default:
      return 0;
  }
}

/** Момент, когда команда c выполнена на долю f (в смысле poseInCommand). */
function timeAtFraction(c, f) {
  if (c.profile) return c.t0 + profileTime(c.profile, f * c.profile.d);
  return c.t0 + f * c.duration;
}

/** Позы робота вдоль плана: [{ pose, t, command, index }]. */
function samplePoses(plan, step) {
  const out = [];
  plan.commands.forEach((c, index) => {
    if (!MOVING.has(c.type)) return;
    const n = samplesFor(c, step);
    for (let k = 0; k <= n; k += 1) out.push({ pose: poseInCommand(c, k / n), t: timeAtFraction(c, k / n), command: c, index });
  });
  return out;
}

function outsideTable(corners) {
  const tol = 2;
  return corners.some(([x, y]) => x < BOUNDS.minX - tol || x > BOUNDS.maxX + tol || y < BOUNDS.minY - tol || y > BOUNDS.maxY + tol);
}

/** Стоит ли робот в позе целиком в одной из зон запуска. */
export function insideLaunchArea(pose, footprint) {
  const corners = robotCorners(pose, footprint);
  return LAUNCH_AREAS.find((area) =>
    corners.every(([x, y]) => y >= -1 && x >= -1 && x <= MAT.width + 1 && Math.hypot(x - area.cx, y - area.cy) <= area.r + 1),
  );
}

/**
 * @param plan       план из buildPlan
 * @param footprint  { length, width, offset }
 * @param robot      параметры привода
 * @param obstacles  [{ mission, key, poly }]
 * @param options    { collisions, slip }
 * @returns [{ kind, level, message, x, y, waypointIndex, commandIndex, mission }]
 */
export function analyzePlan(plan, footprint, robot, obstacles, { collisions = true, slip = true } = {}) {
  const issues = [];
  if (!plan.startPose) return issues;

  if (!insideLaunchArea(plan.startPose, footprint)) {
    const p = plan.startPose;
    issues.push({ kind: 'launch', level: 'warn', x: p.x, y: p.y, waypointIndex: 0, commandIndex: -1, message: 'Старт не целиком в зоне запуска' });
  }

  const maxWheel = (DRIVE_LIMITS.maxMotorSpeed / 360) * Math.PI * robot.wheelDiameter; // мм/с
  const seen = new Set();

  plan.commands.forEach((c, ci) => {
    const at = c.to ?? c.startPose;
    if (c.type === 'wall' && c.approach > MAX_WALL_APPROACH) {
      issues.push({
        kind: 'wall', level: 'warn', x: c.contact.x, y: c.contact.y, waypointIndex: c.waypointIndex, commandIndex: ci,
        message: `Упор в борт под углом ${Math.round(c.approach)}° — сначала довернитесь к борту`,
      });
    }
    if (c.type === 'line' && !c.found) {
      issues.push({
        kind: 'line', level: 'warn', x: at.x, y: at.y, waypointIndex: c.waypointIndex, commandIndex: ci,
        message: `Линия не найдена за ${c.action.max} мм — робот поедет до предела`,
      });
    }

    if (!slip) return;
    if ((c.type === 'straight' || c.type === 'arc' || c.type === 'line') && c.speed > maxWheel) {
      issues.push({
        kind: 'speed', level: 'warn', x: at.x, y: at.y, waypointIndex: c.waypointIndex, commandIndex: ci,
        message: `Скорость ${c.speed} мм/с выше предела моторов (~${Math.round(maxWheel)} мм/с)`,
      });
    }
    if (c.type === 'arc') {
      const r = Math.abs(c.radius);
      const lateral = (c.speed * c.speed) / Math.max(r, 1);
      const outer = c.speed * (1 + robot.axleTrack / (2 * Math.max(r, 1)));
      if (lateral > DRIVE_LIMITS.maxLateralAccel || outer > maxWheel * 1.02) {
        const mid = poseInCommand(c, 0.5);
        issues.push({
          kind: 'slip', level: 'warn', x: mid.x, y: mid.y, waypointIndex: c.waypointIndex, commandIndex: ci,
          message: `SLIP: дуга R ${Math.round(r)} мм на ${c.speed} мм/с — снизьте скорость или увеличьте радиус`,
        });
      }
    }
    if (c.type === 'turn' && !seen.has('turnrate')) {
      const wheel = ((robot.turnRate * Math.PI) / 180) * (robot.axleTrack / 2);
      if (wheel > maxWheel) {
        seen.add('turnrate');
        issues.push({
          kind: 'speed', level: 'warn', x: c.startPose.x, y: c.startPose.y, waypointIndex: c.waypointIndex, commandIndex: ci,
          message: `Скорость поворота ${robot.turnRate}°/с недостижима для колеи ${robot.axleTrack} мм`,
        });
      }
    }
  });

  if (!collisions) return issues;
  samplePoses(plan, 15).forEach(({ pose, command: c, index }) => {
    const corners = robotCorners(pose, footprint);
    // упор в борт касается борта намеренно
    if (c.type !== 'wall' && !seen.has(`wall-${c.waypointIndex}`) && outsideTable(corners)) {
      seen.add(`wall-${c.waypointIndex}`);
      issues.push({ kind: 'wall', level: 'warn', x: pose.x, y: pose.y, waypointIndex: c.waypointIndex, commandIndex: index, message: 'Робот упирается в борт' });
    }
    for (const o of obstacles) {
      const id = `${c.waypointIndex}-${o.key}`; // одно сообщение на модель и отрезок маршрута
      if (seen.has(id) || !polygonsOverlap(corners, o.poly)) continue;
      seen.add(id);
      issues.push({
        kind: 'collision', level: 'info', x: pose.x, y: pose.y, waypointIndex: c.waypointIndex, commandIndex: index, mission: o.mission,
        message: `Касание модели ${o.mission}`,
      });
    }
  });

  return issues;
}

/**
 * Автосчёт: когда робот впервые дотягивается до точки начисления очков.
 * reach — запас вокруг корпуса на насадку, мм.
 * @returns [{ key, mission, item, avoid, t }] по времени
 */
export function computeTriggers(plan, footprint, parts, spots, { reach = 30 } = {}) {
  if (!plan.startPose || !spots.length) return [];
  const partPolys = Object.fromEntries(parts.map((p) => [p.key, partFootprint(p)]));
  const reachFootprint = { length: footprint.length + 2 * reach, width: footprint.width + 2 * reach, offset: footprint.offset };
  const poses = [{ pose: plan.startPose, t: 0 }, ...samplePoses(plan, 10)];
  const triggers = [];
  spots.forEach((spot) => {
    if (!spot.item) return;
    for (const { pose, t } of poses) {
      const hit = spot.avoid
        ? polygonsOverlap(robotCorners(pose, footprint), partPolys[spot.partKey])
        : pointInPolygon([spot.x, spot.y], robotCorners(pose, reachFootprint));
      if (hit) {
        triggers.push({ key: spot.key, mission: spot.mission, item: spot.item, avoid: spot.avoid, t });
        break;
      }
    }
  });
  return triggers.sort((a, b) => a.t - b.t);
}
