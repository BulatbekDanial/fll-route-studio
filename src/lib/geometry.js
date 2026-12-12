/**
 * Плоская геометрия поля: прямоугольники, проверка пересечения, привязка к бортам.
 * Все углы — градусы против часовой стрелки, 0 — вдоль +X поля.
 */
import { BOUNDS } from '../config/fieldConfig.js';

export const DEG = Math.PI / 180;

/**
 * Углы прямоугольника с центром (cx, cy): w — вдоль направления rot, d — поперёк.
 */
export function rectCorners(cx, cy, w, d, rot) {
  const c = Math.cos(rot * DEG);
  const s = Math.sin(rot * DEG);
  const hx = w / 2;
  const hy = d / 2;
  return [
    [hx, hy],
    [-hx, hy],
    [-hx, -hy],
    [hx, -hy],
  ].map(([a, b]) => [cx + a * c - b * s, cy + a * s + b * c]);
}

/**
 * Точка модели → поле. У модели ось X смотрит в направлении rot,
 * а ось Z (её «лицо») — на ближний борт при rot = 0.
 */
export function localToField(part, lx, lz) {
  const c = Math.cos(part.rot * DEG);
  const s = Math.sin(part.rot * DEG);
  return { x: part.x + lx * c + lz * s, y: part.y + lx * s - lz * c };
}

/** Основание модели как многоугольник на поле (с учётом смещения cx / cz). */
export function partFootprint(part) {
  const center = localToField(part, part.cx ?? 0, part.cz ?? 0);
  return rectCorners(center.x, center.y, part.w, part.d, part.rot);
}

function project(poly, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const [x, y] of poly) {
    const p = x * ax + y * ay;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return [min, max];
}

/** Пересекаются ли два выпуклых многоугольника (теорема о разделяющей оси). */
export function polygonsOverlap(a, b, margin = 0) {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      const ax = -(y2 - y1);
      const ay = x2 - x1;
      const len = Math.hypot(ax, ay) || 1;
      const [aMin, aMax] = project(a, ax / len, ay / len);
      const [bMin, bMax] = project(b, ax / len, ay / len);
      if (aMax < bMin - margin || bMax < aMin - margin) return false;
    }
  }
  return true;
}

/** Прямоугольник робота в позе: центр габаритов смещён от оси колёс на offset вдоль курса. */
export function robotCorners(pose, footprint) {
  const c = Math.cos(pose.heading * DEG);
  const s = Math.sin(pose.heading * DEG);
  const off = footprint.offset ?? 0;
  return rectCorners(pose.x + c * off, pose.y + s * off, footprint.length, footprint.width, pose.heading);
}

export function pointInPolygon([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Привязка точки к бортам: если центр оси почти на таком расстоянии от борта,
 * при котором робот касается борта задом, передом или боком, — дотягиваем ровно.
 */
export function snapToWalls({ x, y }, footprint, threshold = 25) {
  const half = [footprint.width / 2, footprint.length / 2 - footprint.offset, footprint.length / 2 + footprint.offset];
  const snap = (value, wall, sign) => {
    for (const h of half) {
      const target = wall + sign * h;
      if (Math.abs(value - target) <= threshold) return Math.round(target);
    }
    return value;
  };
  let nx = snap(x, BOUNDS.minX, 1);
  if (nx === x) nx = snap(x, BOUNDS.maxX, -1);
  let ny = snap(y, BOUNDS.minY, 1);
  if (ny === y) ny = snap(y, BOUNDS.maxY, -1);
  return { x: nx, y: ny };
}

/** Расстояние от точки до отрезка. */
export function pointSegmentDistance(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Расстояние от точки до ломаной. */
export function pointPolylineDistance(px, py, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i += 1) best = Math.min(best, pointSegmentDistance(px, py, points[i - 1], points[i]));
  return best;
}

/** Точка в системе робота (вперёд, влево) → поле. */
export function robotToField(pose, forward, left) {
  const c = Math.cos(pose.heading * DEG);
  const s = Math.sin(pose.heading * DEG);
  return { x: pose.x + forward * c - left * s, y: pose.y + forward * s + left * c };
}
