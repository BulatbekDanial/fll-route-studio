/**
 * Разброс положения робота (метод Монте-Карло).
 *
 * План прогоняется много раз со случайными ошибками:
 *   • курс после каждого поворота по гироскопу — цель ± gyroSigma (ошибки не копятся:
 *     программа поворачивает к курсу относительно старта);
 *   • пройденное расстояние — ± distSigma %;
 *   • постановка робота в зону запуска — ±2 мм, ±0.5°.
 * Упор в борт обнуляет ошибку поперёк борта и по курсу, «до линии» — вдоль хода.
 * Для каждой точки маршрута считается эллипс, внутри которого робот окажется в 95 % заездов.
 */
import { lineSearch, rotateAbout, wallContact } from './pathPlanner.js';
import { DEG } from './geometry.js';

const PLACE_MM = 2;
const PLACE_DEG = 0.5;
const SQUARE_DEG = 0.3;
const K95 = Math.sqrt(5.991); // χ²(0.95, 2 степени свободы)

/** Детерминированный генератор, чтобы картинка не прыгала между перерисовками. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand) {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function move(pose, distance) {
  const h = pose.heading * DEG;
  return { x: pose.x + Math.cos(h) * distance, y: pose.y + Math.sin(h) * distance, heading: pose.heading };
}

/** Эллипс по облаку точек: центр, полуоси (95 %), угол большой оси. */
function ellipse(points) {
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  points.forEach((p) => {
    sxx += (p.x - mx) ** 2;
    syy += (p.y - my) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  });
  sxx /= n;
  syy /= n;
  sxy /= n;
  const tr = sxx + syy;
  const det = sxx * syy - sxy * sxy;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc;
  const l2 = Math.max(0, tr / 2 - disc);
  const angle = (Math.atan2(l1 - sxx, sxy || 1e-9) * 180) / Math.PI; // собственный вектор большой оси
  return { x: mx, y: my, rx: K95 * Math.sqrt(l1), ry: K95 * Math.sqrt(l2), angle };
}

/**
 * @returns [{ x, y, rx, ry, angle }] — по одному эллипсу на точку маршрута
 */
export function simulateSpread(plan, robot, { footprint, lines = [], gyroSigma = 1, distSigma = 1, samples = 48, seed = 7 } = {}) {
  if (!plan.startPose || !plan.poses.length) return [];
  const rand = mulberry32(seed);
  const g = () => gaussian(rand);
  const n = plan.poses.length;
  const byWaypoint = Array.from({ length: n }, () => []);
  plan.commands.forEach((c) => byWaypoint[c.waypointIndex].push(c));
  const clouds = Array.from({ length: n }, () => []);

  for (let s = 0; s < samples; s += 1) {
    let p = {
      x: plan.startPose.x + g() * PLACE_MM,
      y: plan.startPose.y + g() * PLACE_MM,
      heading: plan.startPose.heading + g() * PLACE_DEG,
    };
    for (let i = 0; i < n; i += 1) {
      for (const c of byWaypoint[i]) {
        const distError = 1 + (g() * distSigma) / 100;
        switch (c.type) {
          case 'turn':
            p = { ...p, heading: c.to + g() * gyroSigma };
            break;
          case 'straight':
            p = move(p, c.distance * distError);
            break;
          case 'arc': {
            const h = p.heading * DEG;
            const center = { x: p.x - Math.sin(h) * c.radius, y: p.y + Math.cos(h) * c.radius };
            p = rotateAbout(p, center, c.sweep * distError);
            p.heading = c.startPose.heading + c.sweep + g() * gyroSigma; // программа доворачивает по гироскопу
            break;
          }
          case 'wall': {
            const hit = wallContact(p, c.action.direction, footprint);
            p = { ...hit.final, heading: hit.final.heading + g() * SQUARE_DEG };
            break;
          }
          case 'line': {
            const found = lineSearch(p, c.action.direction, c.action.max, robot, lines);
            const d = found.found ? found.distance : c.action.max * distError;
            p = move(p, c.action.direction * d);
            break;
          }
          default:
            break;
        }
      }
      clouds[i].push(p);
    }
  }
  return clouds.map(ellipse);
}
