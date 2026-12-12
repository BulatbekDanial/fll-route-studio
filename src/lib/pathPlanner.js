/**
 * Планировщик маршрута.
 *
 * Превращает список точек в элементарные команды: поворот на месте, прямая, дуга
 * и действия в точке (мотор насадки, пауза, упор в борт, езда до чёрной линии).
 * Один план используется для 3D-прогона, проверки маршрута, разброса, автосчёта и кода,
 * поэтому всё, что видно в симуляторе, совпадает с программой робота.
 *
 * Система координат поля (мм): начало — левый ближний угол мата, X вправо, Y к дальнему борту.
 * Курс: 0° — вдоль +X, 90° — к дальнему борту, плюс — против часовой стрелки.
 * Точка маршрута — центр оси ведущих колёс.
 *
 * Время считается с разгоном и торможением (трапеция скорости), как это делает Pybricks.
 */
import { BOUNDS } from '../config/fieldConfig.js';
import { DEG, pointPolylineDistance, robotCorners, robotToField } from './geometry.js';

export const MIN_SEGMENT_MM = 2;
const TURN_EPSILON_DEG = 0.5;
const RAD = 180 / Math.PI;
const SQUARE_SETTLE_S = 0.3; // сколько робот дожимается в борт после остановки
const LINE_STEP_MM = 2;

/** Приводит угол к диапазону (-180; 180]. */
export function normalizeAngle(deg) {
  const a = ((((deg + 180) % 360) + 360) % 360) - 180;
  return a === -180 ? 180 : a;
}

let counter = 0;

/**
 * Новая точка маршрута.
 * path: 'line' — повернуться и ехать по прямой; 'arc' — ехать по дуге.
 * actions: действия после приезда в точку, по порядку:
 *   { type: 'motor', port, degrees, speed }   мотор насадки
 *   { type: 'wait', ms }                      пауза
 *   { type: 'wall', direction, speed }        упор в борт (1 — передом, −1 — задом)
 *   { type: 'line', direction, speed, max }   ехать до чёрной линии, не дальше max мм
 * mission: id миссии, ради которой робот едет в эту точку.
 */
export function createWaypoint(x, y, { speed = 300, angle = null } = {}) {
  counter += 1;
  return {
    id: `wp-${Date.now().toString(36)}-${counter}`,
    x: Math.round(x),
    y: Math.round(y),
    angle, // курс в точке; у первой точки — стартовый курс; null — не поворачиваться
    speed, // мм/с на отрезке, ведущем к этой точке
    reverse: false,
    path: 'line',
    mission: null,
    actions: [],
  };
}

/* --------------------------- Профиль скорости --------------------------- */

/** Трапеция скорости: расстояние d, крейсерская скорость v, ускорение a (0 — без разгона). */
export function makeProfile(distance, speed, accel) {
  const d = Math.abs(distance);
  const v = Math.max(1, speed);
  if (!(accel > 0)) return { d, a: 0, vPeak: v, tAcc: 0, dAcc: 0, T: d / v };
  let tAcc = v / accel;
  let dAcc = (v * v) / (2 * accel);
  let vPeak = v;
  let T;
  if (2 * dAcc >= d) {
    vPeak = Math.sqrt(d * accel);
    tAcc = vPeak / accel;
    dAcc = d / 2;
    T = 2 * tAcc;
  } else {
    T = 2 * tAcc + (d - 2 * dAcc) / v;
  }
  return { d, a: accel, vPeak, tAcc, dAcc, T };
}

/** Сколько пройдено к моменту t. */
export function profileDistance(p, t) {
  if (t <= 0 || p.d === 0) return 0;
  if (t >= p.T) return p.d;
  if (!p.a) return p.vPeak * t;
  if (t < p.tAcc) return 0.5 * p.a * t * t;
  if (t > p.T - p.tAcc) return p.d - 0.5 * p.a * (p.T - t) ** 2;
  return p.dAcc + p.vPeak * (t - p.tAcc);
}

/** Обратная функция: когда пройдено s. */
export function profileTime(p, s) {
  if (s <= 0 || p.d === 0) return 0;
  if (s >= p.d) return p.T;
  if (!p.a) return s / p.vPeak;
  if (s < p.dAcc) return Math.sqrt((2 * s) / p.a);
  if (s > p.d - p.dAcc) return p.T - Math.sqrt((2 * (p.d - s)) / p.a);
  return p.tAcc + (s - p.dAcc) / p.vPeak;
}

/* ----------------------------- Геометрия ходов ----------------------------- */

/**
 * Дуга из позы pose в точку target. Возвращает null, если точка лежит на прямой.
 * radius — со знаком (+ центр слева от робота), sweep — изменение курса (+ налево),
 * direction — +1 вперёд, −1 назад.
 */
export function arcTo(pose, target, reverse) {
  const th = (pose.heading + (reverse ? 180 : 0)) * DEG;
  const dx = target.x - pose.x;
  const dy = target.y - pose.y;
  const f = dx * Math.cos(th) + dy * Math.sin(th);
  const l = -dx * Math.sin(th) + dy * Math.cos(th);
  if (Math.abs(l) < 0.5) return null;

  const rv = (f * f + l * l) / (2 * l); // радиус для робота, смотрящего по ходу движения
  const phi = 2 * Math.atan2(l, f); // рад, против часовой
  const radius = reverse ? -rv : rv;
  const h = pose.heading * DEG;
  return {
    radius,
    sweep: phi * RAD,
    direction: reverse ? -1 : 1,
    length: Math.abs(rv * phi),
    center: { x: pose.x - Math.sin(h) * radius, y: pose.y + Math.cos(h) * radius },
  };
}

/** Поза на дуге с центром center после поворота на angle градусов. */
export function rotateAbout(pose, center, angle) {
  const a = angle * DEG;
  const rx = pose.x - center.x;
  const ry = pose.y - center.y;
  return {
    x: center.x + rx * Math.cos(a) - ry * Math.sin(a),
    y: center.y + rx * Math.sin(a) + ry * Math.cos(a),
    heading: pose.heading + angle,
  };
}

/**
 * Упор в борт: робот едет передом (direction 1) или задом (−1), пока угол корпуса
 * не коснётся борта стола, затем выравнивается о борт.
 * Возвращает точку касания, итоговую позу, пройденный путь и угол подъезда.
 */
export function wallContact(pose, direction, footprint) {
  const h = pose.heading * DEG;
  const ux = direction * Math.cos(h);
  const uy = direction * Math.sin(h);
  let best = { t: Infinity, wall: null };
  robotCorners(pose, footprint).forEach(([cx, cy]) => {
    const tries = [];
    if (ux > 1e-9) tries.push([(BOUNDS.maxX - cx) / ux, 'right']);
    if (ux < -1e-9) tries.push([(BOUNDS.minX - cx) / ux, 'left']);
    if (uy > 1e-9) tries.push([(BOUNDS.maxY - cy) / uy, 'far']);
    if (uy < -1e-9) tries.push([(BOUNDS.minY - cy) / uy, 'near']);
    tries.forEach(([t, wall]) => {
      if (t < best.t) best = { t: Math.max(0, t), wall };
    });
  });

  const NORMALS = { right: [1, 0], left: [-1, 0], far: [0, 1], near: [0, -1] };
  const [nx, ny] = NORMALS[best.wall];
  const contact = { x: pose.x + ux * best.t, y: pose.y + uy * best.t };
  // Перед (или зад) робота ложится на борт: курс — по нормали к борту
  const face = direction > 0 ? [nx, ny] : [-nx, -ny];
  const heading = Math.atan2(face[1], face[0]) * RAD;
  const half = footprint.length / 2;
  const s = direction > 0 ? half + footprint.offset : half - footprint.offset;
  const final = { ...contact, heading };
  if (best.wall === 'right') final.x = BOUNDS.maxX - s;
  if (best.wall === 'left') final.x = BOUNDS.minX + s;
  if (best.wall === 'far') final.y = BOUNDS.maxY - s;
  if (best.wall === 'near') final.y = BOUNDS.minY + s;

  const approach = Math.acos(Math.max(-1, Math.min(1, ux * nx + uy * ny))) * RAD;
  return { wall: best.wall, travel: best.t, contact, final, approach };
}

/** Где датчик цвета робота в позе pose. */
export function sensorPoint(pose, robot) {
  return robotToField(pose, robot.sensorOffset ?? 0, robot.sensorSide ?? 0);
}

/**
 * Езда до чёрной линии: робот едет по курсу, пока датчик не окажется над линией.
 * Возвращает { distance, found }.
 */
export function lineSearch(pose, direction, maxDistance, robot, lines) {
  const h = pose.heading * DEG;
  const ux = direction * Math.cos(h);
  const uy = direction * Math.sin(h);
  for (let d = 0; d <= maxDistance; d += LINE_STEP_MM) {
    const p = sensorPoint({ x: pose.x + ux * d, y: pose.y + uy * d, heading: pose.heading }, robot);
    for (const line of lines) {
      if (pointPolylineDistance(p.x, p.y, line.points) <= line.width / 2) return { distance: d, found: true };
    }
  }
  return { distance: maxDistance, found: false };
}

/* ------------------------------- План ------------------------------- */

function waitDuration(action) {
  if (action.type === 'motor') return Math.abs(action.degrees) / Math.max(1, Math.abs(action.speed));
  if (action.type === 'wait') return Math.max(0, action.ms) / 1000;
  return 0;
}

/**
 * Строит план движения.
 * @param {Array} waypoints точки маршрута
 * @param {object} robot параметры робота (скорости, разгон, датчик)
 * @param {object} env  autoReverse — ехать назад вместо разворота больше 90°;
 *                      footprint — { length, width, offset } для упора в борт;
 *                      lines — линии мата для команды «до линии».
 */
export function buildPlan(waypoints, robot, { autoReverse = false, footprint = null, lines = [] } = {}) {
  const commands = [];
  const poses = []; // поза робота после каждой точки
  const waypointEnd = []; // время, к которому выполнены все команды точки
  if (!waypoints.length) {
    return { commands, poses, waypointEnd, startPose: null, startHeading: 90, totalDistance: 0, totalTime: 0 };
  }
  const fp = footprint ?? { length: robot.length, width: robot.width, offset: -(robot.pivotOffset ?? 0) };
  const accel = robot.acceleration ?? 0;
  const turnAccel = robot.turnAcceleration ?? 0;

  const start = waypoints[0];
  const startHeading = normalizeAngle(start.angle ?? 90);
  let pose = { x: start.x, y: start.y, heading: startHeading };
  let time = 0;
  let totalDistance = 0;

  const rel = (heading) => normalizeAngle(heading - startHeading);

  const push = (command) => {
    command.t0 = time;
    command.startPose = { ...pose };
    commands.push(command);
    time += command.duration;
  };

  const turnTo = (target, waypointIndex) => {
    const to = normalizeAngle(target);
    const delta = normalizeAngle(to - pose.heading);
    if (Math.abs(delta) < TURN_EPSILON_DEG) return;
    const profile = makeProfile(delta, robot.turnRate, turnAccel);
    push({
      type: 'turn',
      waypointIndex,
      from: pose.heading,
      to,
      delta,
      relHeading: rel(to), // курс относительно старта — его показывает гироскоп после сброса
      profile,
      duration: profile.T,
    });
    pose = { ...pose, heading: to };
  };

  const straightTo = (wp, i, speed) => {
    const dx = wp.x - pose.x;
    const dy = wp.y - pose.y;
    const distance = Math.hypot(dx, dy);
    const bearing = Math.atan2(dy, dx) * RAD;
    let reverse = Boolean(wp.reverse);
    let autoReversed = false;
    if (!reverse && autoReverse && Math.abs(normalizeAngle(bearing - pose.heading)) > 90) {
      reverse = true;
      autoReversed = true;
    }
    turnTo(reverse ? bearing + 180 : bearing, i);
    const profile = makeProfile(distance, speed, accel);
    push({
      type: 'straight',
      waypointIndex: i,
      distance: reverse ? -distance : distance,
      speed,
      autoReversed,
      from: { x: pose.x, y: pose.y },
      to: { x: wp.x, y: wp.y },
      relHeading: rel(pose.heading),
      profile,
      duration: profile.T,
    });
    totalDistance += distance;
    pose = { x: wp.x, y: wp.y, heading: pose.heading };
  };

  const arcToPoint = (arc, wp, i, speed) => {
    const endHeading = normalizeAngle(pose.heading + arc.sweep);
    const profile = makeProfile(arc.length, speed, accel);
    push({
      type: 'arc',
      waypointIndex: i,
      radius: arc.radius,
      sweep: arc.sweep,
      direction: arc.direction,
      distance: arc.length * arc.direction,
      center: arc.center,
      speed,
      from: { x: pose.x, y: pose.y },
      to: { x: wp.x, y: wp.y },
      relHeading: rel(endHeading),
      profile,
      duration: profile.T,
    });
    totalDistance += arc.length;
    pose = { x: wp.x, y: wp.y, heading: endHeading };
  };

  const runActions = (wp, i) => {
    (wp.actions ?? []).forEach((action) => {
      if (action.type === 'wall') {
        const hit = wallContact(pose, action.direction, fp);
        const travel = hit.travel;
        push({
          type: 'wall',
          waypointIndex: i,
          action,
          wall: hit.wall,
          approach: hit.approach,
          distance: action.direction * travel,
          speed: action.speed,
          from: { x: pose.x, y: pose.y },
          contact: hit.contact,
          to: { x: hit.final.x, y: hit.final.y },
          fromHeading: pose.heading,
          toHeading: normalizeAngle(hit.final.heading),
          relHeading: rel(hit.final.heading),
          travelTime: travel / action.speed,
          duration: travel / action.speed + SQUARE_SETTLE_S,
        });
        totalDistance += travel;
        pose = { x: hit.final.x, y: hit.final.y, heading: normalizeAngle(hit.final.heading) };
      } else if (action.type === 'line') {
        const found = lineSearch(pose, action.direction, action.max, robot, lines);
        const h = pose.heading * DEG;
        const to = {
          x: pose.x + action.direction * Math.cos(h) * found.distance,
          y: pose.y + action.direction * Math.sin(h) * found.distance,
        };
        const profile = makeProfile(found.distance, action.speed, accel);
        push({
          type: 'line',
          waypointIndex: i,
          action,
          found: found.found,
          distance: action.direction * found.distance,
          speed: action.speed,
          from: { x: pose.x, y: pose.y },
          to,
          relHeading: rel(pose.heading),
          profile,
          duration: profile.T,
        });
        totalDistance += found.distance;
        pose = { ...to, heading: pose.heading };
      } else {
        push({ type: action.type, waypointIndex: i, action, duration: waitDuration(action) });
      }
    });
  };

  const startPose = { ...pose };
  runActions(start, 0);
  poses.push({ ...pose });
  waypointEnd.push(time);

  for (let i = 1; i < waypoints.length; i += 1) {
    const wp = waypoints[i];
    const speed = Math.max(10, wp.speed || robot.defaultSpeed);
    const distance = Math.hypot(wp.x - pose.x, wp.y - pose.y);

    if (distance >= MIN_SEGMENT_MM) {
      const arc = wp.path === 'arc' ? arcTo(pose, wp, Boolean(wp.reverse)) : null;
      if (arc) arcToPoint(arc, wp, i, speed);
      else straightTo(wp, i, speed);
    }

    if (wp.angle != null) turnTo(wp.angle, i);
    runActions(wp, i);
    poses.push({ ...pose });
    waypointEnd.push(time);
  }

  return { commands, poses, waypointEnd, startPose, startHeading, totalDistance, totalTime: time };
}

/* ------------------------------ Анимация ------------------------------ */

/**
 * Поза внутри команды c.
 * f — доля пройденного пути для команд с профилем скорости (прямая, дуга, поворот, линия)
 * и доля времени для остальных (упор в борт, мотор, пауза).
 */
export function poseInCommand(c, f) {
  const pose = { ...c.startPose };
  if (c.type === 'straight' || c.type === 'line') {
    pose.x = c.from.x + (c.to.x - c.from.x) * f;
    pose.y = c.from.y + (c.to.y - c.from.y) * f;
  } else if (c.type === 'turn') {
    pose.heading = c.from + c.delta * f;
  } else if (c.type === 'arc') {
    return rotateAbout(c.startPose, c.center, c.sweep * f);
  } else if (c.type === 'wall') {
    const travelShare = c.duration > 0 ? c.travelTime / c.duration : 1;
    if (f < travelShare) {
      const g = travelShare > 0 ? f / travelShare : 1;
      pose.x = c.from.x + (c.contact.x - c.from.x) * g;
      pose.y = c.from.y + (c.contact.y - c.from.y) * g;
    } else {
      // дожим: робот разворачивается вдоль борта
      const g = travelShare < 1 ? (f - travelShare) / (1 - travelShare) : 1;
      pose.x = c.contact.x + (c.to.x - c.contact.x) * g;
      pose.y = c.contact.y + (c.to.y - c.contact.y) * g;
      pose.heading = c.fromHeading + normalizeAngle(c.toHeading - c.fromHeading) * g;
    }
  }
  return pose;
}

/** Доля выполнения команды через dt секунд после её начала (в смысле poseInCommand). */
export function commandFraction(c, dt) {
  if (c.duration <= 0) return 1;
  if (c.profile) return c.profile.d > 0 ? profileDistance(c.profile, dt) / c.profile.d : 1;
  return Math.min(1, Math.max(0, dt / c.duration));
}

/**
 * Поза робота в момент времени time (секунды от старта) — для анимации.
 * Возвращает { x, y, heading, index, done }.
 */
export function poseAt(plan, time) {
  const { commands, poses } = plan;
  if (!poses.length) return null;
  if (!commands.length) return { ...poses[0], index: -1, done: true };
  if (time >= plan.totalTime) {
    return { ...poses[poses.length - 1], index: commands.length - 1, done: true };
  }
  let index = commands.findIndex((c) => time < c.t0 + c.duration);
  if (index < 0) index = commands.length - 1;
  const c = commands[index];
  return { ...poseInCommand(c, commandFraction(c, time - c.t0)), index, done: false };
}

/** Углы моторов насадок к моменту time: { C: 90, D: -45 }. */
export function motorAnglesAt(plan, time) {
  const angles = {};
  for (const c of plan.commands) {
    if (c.type !== 'motor' || c.t0 >= time) continue;
    const share = c.duration > 0 ? Math.min(1, (time - c.t0) / c.duration) : 1;
    angles[c.action.port] = (angles[c.action.port] ?? 0) + c.action.degrees * share;
  }
  return angles;
}

/** Линии пути для отрисовки: [{ points: [[x, y], ...], reverse, waypointIndex }]. */
export function samplePath(plan) {
  const segments = [];
  plan.commands.forEach((c) => {
    if (c.type === 'straight' || c.type === 'line') {
      segments.push({ points: [[c.from.x, c.from.y], [c.to.x, c.to.y]], reverse: c.distance < 0, waypointIndex: c.waypointIndex });
    } else if (c.type === 'wall') {
      segments.push({
        points: [[c.from.x, c.from.y], [c.contact.x, c.contact.y], [c.to.x, c.to.y]],
        reverse: c.distance < 0,
        waypointIndex: c.waypointIndex,
      });
    } else if (c.type === 'arc') {
      const n = Math.max(8, Math.ceil(Math.abs(c.sweep) / 4));
      const points = [];
      for (let k = 0; k <= n; k += 1) {
        const p = poseInCommand(c, k / n);
        points.push([p.x, p.y]);
      }
      segments.push({ points, reverse: c.direction < 0, waypointIndex: c.waypointIndex });
    }
  });
  return segments;
}

const WALL_NAMES = { near: 'ближний', far: 'дальний', left: 'левый', right: 'правый' };

/** Человекочитаемое описание команды для строки состояния и блоков. */
export function describeCommand(c) {
  if (!c) return '';
  switch (c.type) {
    case 'turn':
      return `Поворот ${c.delta > 0 ? 'налево' : 'направо'} на ${Math.abs(c.delta).toFixed(0)}°`;
    case 'straight':
      return `${c.distance >= 0 ? 'Вперёд' : 'Назад'} ${Math.abs(c.distance).toFixed(0)} мм`;
    case 'arc':
      return `Дуга ${c.sweep > 0 ? 'налево' : 'направо'} ${Math.abs(c.sweep).toFixed(0)}°, R ${Math.abs(c.radius).toFixed(0)} мм${c.direction < 0 ? ', назад' : ''}`;
    case 'wall':
      return `Упор ${c.action.direction > 0 ? 'передом' : 'задом'} в ${WALL_NAMES[c.wall]} борт`;
    case 'line':
      return `${c.action.direction > 0 ? 'Вперёд' : 'Назад'} до линии${c.found ? `, ${Math.abs(c.distance).toFixed(0)} мм` : ' — не найдена'}`;
    case 'motor':
      return `Мотор ${c.action.port}: ${c.action.degrees}°`;
    case 'wait':
      return `Пауза ${c.action.ms} мс`;
    default:
      return '';
  }
}
