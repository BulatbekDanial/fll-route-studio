/**
 * Подсчёт очков BIOGLOW по физическому состоянию моделей — как судья смотрит на поле.
 *
 * Правило модели получает q:
 *   q.coord(name) — угол шарнира (рад) или ход ползуна (мм) части name от начала;
 *   q.disp(name)  — на сколько мм сдвинулся центр части;
 *   q.tilt(name)  — наклон части, градусы; q.up(name) — «верх» части по вертикали (1 → −1);
 *   q.tagged(tag) — все части с меткой (семена) с положением на поле { x, y, h };
 *   q.inside(p)   — точка { x, y } внутри основания этой модели.
 * Возвращает { пункт: true | число }. Для пунктов «не трогать» (avoid) true — модель задета.
 *
 * Пороги подобраны под упрощённые механизмы из models.jsx; когда механизмы будут собраны
 * по инструкциям точнее, правьте пороги здесь.
 */
import { pointInPolygon, rectCorners } from '../lib/geometry.js';

const moved = (q, name) => q.disp(name) > 15 || q.tilt(name) > 8;

export const RULES = {
  droneRails: (q) => ({ drone: q.coord('drone') > 30 }), // оторвался от мата
  lidarMap: (q) => ({ lidar: q.up('map') < -0.5 }),
  seedStalk: (q) => ({ seeds: ['seed1', 'seed2', 'seed3'].filter((n) => q.disp(n) > 30).length }),
  rock: (q) => ({ flag: q.coord('flagR') > 1 }),
  nest: (q) => {
    const n = ['leafL', 'leafR'].filter((name) => q.disp(name) > 40).length;
    return { leaf1: n >= 1, leaf2: n >= 2 };
  },
  roots: (q) => {
    const d = q.coord('root');
    return { root: d > 34 ? 20 : d > 12 ? 10 : 0 };
  },
  leafcutter: (q) => ({ fragments: q.coord('ant') > 24 ? 4 : 0, extended: q.coord('mycelium') > 34 }),
  tree: (q) => ({ platform: q.coord('platform') > 25, vine: q.coord('vine') > 1.2, seed: q.disp('seed') > 30 }),
  spiderHabitat: (q) => ({ spider: moved(q, 'habitat') }),
  snailHabitat: (q) => ({ snail: moved(q, 'habitat') }),
  windowPast: (q) => ({ cover: q.coord('cover') > 1.4 }),
  cane: (q) => ({ cane: q.coord('cane') > 0.7 }),
  biocentric: (q) => ({ canopy: q.coord('canopy') > 22, skylight: q.coord('skylight') > 4, hatch: q.coord('hatch') > 1.3 }),
  seedStation: (q) => {
    const inside = q.tagged('seed').filter((s) => q.inside(s));
    return { inside: inside.length, touching: inside.filter((s) => s.h < 20).length };
  },
};

/**
 * Результат для всех моделей: [{ key, mission, item, avoid, value, t }] в формате автосчёта.
 * spots — точки начисления очков (scoreSpots), sim — PhysicsSim.
 */
export function physicsTriggers(sim, parts, spots, t) {
  const byPart = new Map();
  sim.bodies.forEach((e) => {
    const list = byPart.get(e.part.key) ?? [];
    list.push(e);
    byPart.set(e.part.key, list);
  });
  const states = new Map(sim.bodies.map((e) => [e, sim.bodyState(e)]));
  const tagged = (tag) => sim.bodies.filter((e) => e.tag === tag).map((e) => states.get(e));

  const triggers = [];
  parts.forEach((part) => {
    const rule = RULES[part.model];
    if (!rule) return;
    const own = byPart.get(part.key) ?? [];
    const get = (name) => states.get(own.find((e) => e.name === name));
    const poly = rectCorners(part.x, part.y, part.w, part.d, part.rot);
    const q = {
      coord: (n) => get(n)?.coord ?? 0,
      disp: (n) => get(n)?.disp ?? 0,
      tilt: (n) => get(n)?.tilt ?? 0,
      up: (n) => get(n)?.up ?? 1,
      tagged,
      inside: (p) => pointInPolygon([p.x, p.y], poly),
    };
    const result = rule(q);
    spots
      .filter((s) => s.partKey === part.key && s.item && s.item in result)
      .forEach((s) => {
        const value = result[s.item];
        if (!value) return;
        triggers.push({ key: s.key, mission: s.mission, item: s.item, avoid: s.avoid, value: typeof value === 'number' ? value : null, t });
      });
  });
  return triggers;
}
