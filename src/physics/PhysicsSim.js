/**
 * Физическая симуляция поля на Rapier.
 *
 * Мир в метрах и килограммах (Rapier плохо работает в миллиметрах), снаружи всё в мм.
 *
 *  • стол: пол и борта;
 *  • модели миссий: неподвижная часть каждой модели — одно тело, подвижные части
 *    (группы <Body> в models.jsx) — отдельные тела с шарниром, ползуном, пружиной,
 *    защёлкой или свободные. Хитбоксы строятся из видимой геометрии (colliders.js);
 *  • робот — тело, которое ездит только по плоскости стола (не опрокидывается) и
 *    сталкивается с бортами и моделями всей своей 3D-формой: низкая насадка проходит
 *    над низкой балкой, высокая — упирается. Насадки — кинематические тела на моторах.
 *
 * Робот исполняет те же команды, что и сгенерированная программа (turn_to по гироскопу,
 * straight с удержанием курса, arc, упор в борт, до линии, моторы насадок), но
 * скорость колёс ограничена, а контакт с препятствием останавливает или сдвигает робота.
 * Если команда не может завершиться (уперлись), через STALL_S она считается застрявшей,
 * и прогон идёт дальше — это и есть «робот застрял» в реальности.
 */
import * as THREE from 'three';
import { BOUNDS, DRIVE_LIMITS, TABLE } from '../config/fieldConfig.js';
import { pointPolylineDistance } from '../lib/geometry.js';
import { makeProfile, normalizeAngle, profileDistance, sensorPoint } from '../lib/pathPlanner.js';

const MM = 0.001;
export const STEP = 1 / 240;
const STALL_S = 1.2; // сколько ждать сверх расчётного времени, прежде чем считать команду застрявшей
const KP_DIST = 10; // 1/с — догоняем отставание по пути
const KP_HEAD = 6; // 1/с — держим курс
const WALL_MIN_S = 0.4;
const WALL_SETTLE_S = 0.2;
const DEG = Math.PI / 180;

// Группы столкновений: пол, борта и подвижные детали, робот, неподвижные части моделей
const FLOOR = 0x1;
const WORLD = 0x2;
const ROBOT = 0x4;
const STATIC = 0x8;
const SETTLE_S = 1.5; // после конца программы мир ещё живёт: детали падают и успокаиваются
const groups = (member, filter) => ((member & 0xffff) << 16) | (filter & 0xffff);

const DENSITY = 450; // кг/м³ — детали LEGO полые, это ~половина плотности ABS
const FRICTION = 0.6;

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/* ------------------------------ Коллайдеры ------------------------------ */

function addShapes(R, world, body, shapes, { density = DENSITY, friction = FRICTION, member, filter }) {
  const g = groups(member, filter);
  const colliders = [];
  shapes.forEach((s) => {
    let desc;
    if (s.kind === 'cuboid') {
      desc = R.ColliderDesc.cuboid(s.half[0] * MM, s.half[1] * MM, s.half[2] * MM)
        .setTranslation(s.pos[0] * MM, s.pos[1] * MM, s.pos[2] * MM)
        .setRotation({ x: s.quat[0], y: s.quat[1], z: s.quat[2], w: s.quat[3] });
    } else if (s.kind === 'cylinder') {
      desc = R.ColliderDesc.cylinder(s.halfHeight * MM, s.r * MM)
        .setTranslation(s.pos[0] * MM, s.pos[1] * MM, s.pos[2] * MM)
        .setRotation({ x: s.quat[0], y: s.quat[1], z: s.quat[2], w: s.quat[3] });
    } else if (s.kind === 'ball') {
      desc = R.ColliderDesc.ball(s.r * MM).setTranslation(s.pos[0] * MM, s.pos[1] * MM, s.pos[2] * MM);
    } else if (s.kind === 'capsule') {
      const a = new THREE.Vector3(...s.a);
      const b = new THREE.Vector3(...s.b);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a);
      const q = new THREE.Quaternion().setFromUnitVectors(Y_AXIS, dir.clone().normalize());
      desc = R.ColliderDesc.capsule((dir.length() / 2) * MM, s.r * MM)
        .setTranslation(mid.x * MM, mid.y * MM, mid.z * MM)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    if (!desc) return;
    desc.setDensity(density).setFriction(friction).setRestitution(0.05).setCollisionGroups(g);
    colliders.push(world.createCollider(desc, body));
  });
  return colliders;
}

const toVec = (v) => ({ x: v.x, y: v.y, z: v.z });

/* ------------------------------- Мир ------------------------------- */

export class PhysicsSim {
  /**
   * @param R      Rapier
   * @param data   из extractScene: { parts, bodies, robot } — хитбоксы моделей и робота
   * @param o.robot  параметры робота
   * @param o.runs   [{ id, name, plan }] — заезды по порядку (режим маршрута)
   * @param o.lines  линии мата для «до линии»
   * Режим своего кода: runs пустой, роботом управляет controller(dt) → { v, w }.
   */
  constructor(R, data, { robot, runs = [], lines = [] }) {
    this.R = R;
    this.robot = robot;
    this.runs = runs.filter((r) => r.plan?.startPose);
    this.lines = lines;
    this.time = 0;
    this.events = []; // { t, run, kind: 'stall', text }
    this.finished = false; // программа робота закончилась
    this.done = false; // и мир успокоился
    this.settle = 0;
    this.controller = null;

    const world = new R.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = STEP;
    world.numSolverIterations = 8;
    this.world = world;

    this.buildTable();
    this.bodies = [];
    this.buildMissions(data.parts, data.bodies);
    this.buildRobot(data.robot);
    if (this.runs.length) this.startRun(0);
  }

  buildTable() {
    const { R, world } = this;
    const floor = world.createRigidBody(R.RigidBodyDesc.fixed());
    const cx = ((BOUNDS.minX + BOUNDS.maxX) / 2) * MM;
    const cz = (-BOUNDS.maxY / 2) * MM;
    world.createCollider(
      R.ColliderDesc.cuboid(2.5, 0.05, 1.5).setTranslation(cx, -0.05, cz).setFriction(0.7).setCollisionGroups(groups(FLOOR, WORLD)),
      floor,
    );
    const { wallHeight: h, wallThickness: t } = TABLE;
    const H = BOUNDS.maxY;
    const walls = [
      [[cx / MM, h / 2, t / 2], [TABLE.width + 2 * t, h, t]],
      [[cx / MM, h / 2, -H - t / 2], [TABLE.width + 2 * t, h, t]],
      [[BOUNDS.minX - t / 2, h / 2, -H / 2], [t, h, H]],
      [[BOUNDS.maxX + t / 2, h / 2, -H / 2], [t, h, H]],
    ];
    walls.forEach(([p, s]) => {
      world.createCollider(
        R.ColliderDesc.cuboid((s[0] / 2) * MM, (s[1] / 2) * MM, (s[2] / 2) * MM)
          .setTranslation(p[0] * MM, p[1] * MM, p[2] * MM)
          .setFriction(0.3)
          .setCollisionGroups(groups(WORLD, WORLD | ROBOT)),
        floor,
      );
    });
  }

  /** Модели миссий: неподвижная часть каждой модели и её подвижные тела. */
  buildMissions(parts, bodies) {
    const { R, world } = this;
    const bases = new Map();
    this.parts = parts.map((p) => p.part);
    parts.forEach(({ part, shapes }) => {
      const base = world.createRigidBody(R.RigidBodyDesc.fixed());
      addShapes(R, world, base, shapes, { member: STATIC, filter: WORLD | ROBOT });
      bases.set(part.key, { base, part });
    });

    bodies.forEach((b) => {
      const { spec } = b;
      const { base, part } = bases.get(b.partKey);
      const center = new THREE.Vector3(...b.center);
      const body = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(center.x * MM, center.y * MM, center.z * MM)
          .setLinearDamping(spec.type === 'free' ? 0.3 : 1.5)
          .setAngularDamping(spec.type === 'free' ? 0.6 : 2),
      );
      // ignoreStatic — деталь, которая по чертежу касается соседней модели (трость и дерево M12)
      const filter = FLOOR | WORLD | ROBOT | (spec.ignoreStatic ? 0 : STATIC);
      addShapes(R, world, body, b.shapes, { density: spec.density ?? DENSITY, member: WORLD, filter });

      const entry = { name: b.name, tag: b.tag, part, spec, body, joint: null, t0: center, axis: null, latched: false };
      if (b.anchor) {
        const anchor = new THREE.Vector3(...b.anchor);
        const axis = new THREE.Vector3(...b.axis);
        const a1 = toVec(anchor.clone().multiplyScalar(MM));
        const a2 = toVec(anchor.clone().sub(center).multiplyScalar(MM));
        const slide = spec.type === 'prismatic';
        const params = slide ? R.JointData.prismatic(a1, a2, toVec(axis)) : R.JointData.revolute(a1, a2, toVec(axis));
        const unit = slide ? MM : 1;
        const joint = world.createImpulseJoint(params, base, body, true);
        // пределы через JointData Rapier не применяет — только так
        if (spec.limits) joint.setLimits(spec.limits[0] * unit, spec.limits[1] * unit);
        joint.setContactsEnabled(false); // со своей моделью не сталкиваемся — держит шарнир
        // Пружина «по силе», жёсткость = ω² × инерция: деталь держится одинаково, какой бы лёгкой ни была
        const m = body.mass();
        const r = center.distanceTo(anchor) * MM;
        const inertia = slide ? m : m * Math.max(r * r, 1e-4) * 1.33;
        const k = (spec.spring?.k ?? (slide ? 8000 : 400)) * inertia;
        const d = (spec.spring?.d ?? (slide ? 180 : 40)) * inertia;
        joint.configureMotorModel(R.MotorModel.ForceBased);
        if (spec.spring) joint.configureMotorPosition(spec.spring.rest * unit, k, d);
        else if (spec.friction) joint.configureMotorVelocity(0, spec.friction * inertia);
        Object.assign(entry, { joint, axis, unit, spring: { k, d } });
      }
      this.bodies.push(entry);
    });
  }

  buildRobot(data) {
    const { R, world, robot } = this;
    let shapes = data.shapes;
    if (!shapes.length) {
      const h = robot.height / 2;
      shapes = [{ kind: 'cuboid', half: [robot.length / 2, h, robot.width / 2], pos: [-(robot.pivotOffset ?? 0), h, 0], quat: [0, 0, 0, 1] }];
    }
    const chassis = world.createRigidBody(
      R.RigidBodyDesc.dynamic().setLinearDamping(0).setAngularDamping(8).setCanSleep(false).setCcdEnabled(true),
    );
    chassis.setEnabledTranslations(true, false, true, true);
    chassis.setEnabledRotations(false, true, false, true);
    const colliders = addShapes(R, world, chassis, shapes, { density: 1, friction: 0.35, member: ROBOT, filter: WORLD | STATIC });
    const mass = chassis.mass();
    if (mass > 0) colliders.forEach((c) => c.setDensity((robot.mass ?? 1) / mass));
    this.chassis = chassis;
    this.chassisColliders = new Set(colliders.map((c) => c.handle));

    // Насадки: кинематические тела, поза = корпус × точка вращения × угол мотора
    this.attachments = data.attachments.map((a) => {
      const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
      addShapes(R, world, body, a.shapes, { member: ROBOT, filter: WORLD | STATIC });
      return { port: a.port, ratio: a.ratio, axis: new THREE.Vector3(...a.axis), rest: new THREE.Matrix4().fromArray(a.rest), body, angle: 0 };
    });
  }

  /* --------------------------- Робот: поза --------------------------- */

  robotPose() {
    const t = this.chassis.translation();
    const r = this.chassis.rotation();
    return { x: t.x / MM, y: -t.z / MM, heading: (2 * Math.atan2(r.y, r.w)) / DEG };
  }

  placeRobot(pose) {
    const half = (pose.heading * DEG) / 2;
    this.chassis.setTranslation({ x: pose.x * MM, y: 0, z: -pose.y * MM }, true);
    this.chassis.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
    this.chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.headingU = pose.heading;
    this.lastPose = { ...pose };
    this.attachments.forEach((a) => {
      a.angle = 0;
      this.moveAttachment(a, true);
    });
  }

  chassisMatrix(out = new THREE.Matrix4()) {
    const t = this.chassis.translation();
    const r = this.chassis.rotation();
    return out.compose(new THREE.Vector3(t.x / MM, t.y / MM, t.z / MM), new THREE.Quaternion(r.x, r.y, r.z, r.w), new THREE.Vector3(1, 1, 1));
  }

  moveAttachment(a, teleport = false) {
    const m = this.chassisMatrix().multiply(a.rest).multiply(new THREE.Matrix4().makeRotationAxis(a.axis, a.angle * a.ratio * DEG));
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    m.decompose(p, q, new THREE.Vector3());
    const tr = { x: p.x * MM, y: p.y * MM, z: p.z * MM };
    const rot = { x: q.x, y: q.y, z: q.z, w: q.w };
    if (teleport) {
      a.body.setTranslation(tr, true);
      a.body.setRotation(rot, true);
    }
    a.body.setNextKinematicTranslation(tr);
    a.body.setNextKinematicRotation(rot);
  }

  /** Углы моторов насадок по портам — для анимации. */
  motorAngles() {
    const out = {};
    this.attachments.forEach((a) => {
      if (a.port) out[a.port] = a.angle;
    });
    return out;
  }

  /* ------------------------------ Заезды ------------------------------ */

  startRun(index) {
    this.runIndex = index;
    this.cmdIndex = -1;
    this.cmd = null;
    const run = this.runs[index];
    if (!run) {
      this.finished = true;
      return;
    }
    this.runTime = 0;
    this.placeRobot(run.plan.startPose);
    this.gyroOffset = -run.plan.startPose.heading; // курс от старта заезда, как после сброса гироскопа
    this.nextCommand();
  }

  gyro() {
    return this.headingU + this.gyroOffset;
  }

  nextCommand() {
    const plan = this.runs[this.runIndex].plan;
    this.cmdIndex += 1;
    const c = plan.commands[this.cmdIndex];
    if (!c) {
      this.cmd = null;
      if (this.runIndex + 1 < this.runs.length) this.startRun(this.runIndex + 1);
      else this.finished = true;
      return;
    }
    const drivePorts = [this.robot.leftPort, this.robot.rightPort];
    if (c.type === 'motor' && drivePorts.includes(c.action.port)) {
      this.nextCommand(); // программа пропускает мотор на порту привода
      return;
    }
    this.startCommand(c);
  }

  startCommand(c) {
    const r = this.robot;
    const st = { c, t: 0, s: 0, h0: this.headingU };
    if (c.type === 'turn') {
      const error = normalizeAngle(c.relHeading - this.gyro());
      st.dir = Math.sign(error) || 1;
      st.profile = makeProfile(error, r.turnRate, r.turnAcceleration ?? 0);
    } else if (c.type === 'straight') {
      st.dir = Math.sign(c.distance) || 1;
      st.profile = makeProfile(c.distance, c.speed, r.acceleration ?? 0);
    } else if (c.type === 'arc') {
      st.dir = c.direction;
      st.profile = makeProfile(Math.abs(c.distance), c.speed, r.acceleration ?? 0);
      st.rate = c.sweep / Math.max(1, Math.abs(c.distance)); // град на мм пути
    } else if (c.type === 'line') {
      st.dir = c.action.direction;
    } else if (c.type === 'wall') {
      st.dir = c.action.direction;
      st.slowFor = 0;
    } else if (c.type === 'motor') {
      st.att = this.attachments.filter((a) => a.port === c.action.port);
      st.left = Math.abs(c.action.degrees);
    }
    this.cmd = st;
  }

  /** Описание того, что робот делает сейчас. */
  current() {
    const run = this.runs[this.runIndex];
    return { runIndex: this.runIndex, runName: run?.name ?? '', command: this.cmd?.c ?? null, commandIndex: this.cmdIndex };
  }

  stall(text) {
    this.events.push({ t: this.time, run: this.runIndex, kind: 'stall', text });
    this.nextCommand();
  }

  /** Скорость вперёд (мм/с) и поворота (град/с) по текущей команде. */
  control(dt) {
    const st = this.cmd;
    if (!st) return { v: 0, w: 0 };
    const c = st.c;
    st.t += dt;
    const maxV = (DRIVE_LIMITS.maxMotorSpeed / 360) * Math.PI * this.robot.wheelDiameter;

    const track = (target, speed) => {
      const ahead = profileDistance(st.profile, st.t + dt);
      const now = profileDistance(st.profile, st.t);
      const vff = (ahead - now) / dt;
      const v = vff + KP_DIST * (now - st.s * st.dir);
      return Math.max(-speed, Math.min(speed, v));
    };

    switch (c.type) {
      case 'straight': {
        const v = st.dir * track(0, maxV);
        const w = KP_HEAD * (st.h0 - this.headingU);
        if (st.t >= st.profile.T && Math.abs(st.profile.d - st.s * st.dir) < 2) this.nextCommand();
        else if (st.t > st.profile.T + STALL_S) this.stall('не доехал — упёрся');
        return { v, w };
      }
      case 'turn': {
        const turned = (this.headingU - st.h0) * st.dir;
        st.s = turned * st.dir; // для track: пройдено «по профилю»
        const w = st.dir * track(0, this.robot.turnRate * 2);
        if (st.t >= st.profile.T && Math.abs(st.profile.d - turned) < 0.6) this.nextCommand();
        else if (st.t > st.profile.T + STALL_S) this.stall('не довернул — упёрся');
        return { v: 0, w };
      }
      case 'arc': {
        const v = st.dir * track(0, maxV);
        const target = st.h0 + st.rate * st.s * st.dir;
        const wff = st.rate * Math.abs(v);
        const w = wff + KP_HEAD * (target - this.headingU);
        if (st.t >= st.profile.T && Math.abs(st.profile.d - st.s * st.dir) < 2) {
          // как в программе: после дуги довернуть к курсу по гироскопу
          if (Math.abs(normalizeAngle(c.relHeading - this.gyro())) > 0.5) this.startCommand({ type: 'turn', relHeading: c.relHeading });
          else this.nextCommand();
        } else if (st.t > st.profile.T + STALL_S) this.stall('дуга не закончена — упёрся');
        return { v, w };
      }
      case 'line': {
        const pose = this.robotPose();
        const sp = sensorPoint(pose, this.robot);
        const onLine = this.lines.some((l) => pointPolylineDistance(sp.x, sp.y, l.points) <= l.width / 2);
        const travelled = Math.abs(st.s);
        if (onLine || travelled >= c.action.max) {
          this.nextCommand();
          return { v: 0, w: 0 };
        }
        if (st.t > travelled / Math.max(1, c.action.speed) + 2 + STALL_S && st.t > 3) {
          this.stall('до линии не доехал — упёрся');
          return { v: 0, w: 0 };
        }
        return { v: st.dir * c.action.speed, w: KP_HEAD * (st.h0 - this.headingU) };
      }
      case 'wall': {
        // Колёса толкают, курс не держим: о борт робот выравнивается сам
        const speed = this.lastSpeed ?? 0;
        if (st.t > WALL_MIN_S && Math.abs(speed) < c.speed * 0.15) st.slowFor += dt;
        else st.slowFor = 0;
        if (st.slowFor > WALL_SETTLE_S) {
          this.gyroOffset = c.relHeading - this.headingU; // set_heading(target)
          this.nextCommand();
          return { v: 0, w: 0 };
        }
        const limit = ((Math.abs(c.distance) + 150) / c.speed) * 1.5 + 2;
        if (st.t > limit) {
          this.stall('борт не найден');
          return { v: 0, w: 0 };
        }
        return { v: st.dir * c.speed, w: null };
      }
      case 'motor': {
        const step = Math.min(st.left, Math.abs(c.action.speed) * dt);
        st.left -= step;
        st.att.forEach((a) => {
          a.angle += Math.sign(c.action.degrees) * step;
        });
        if (st.left <= 1e-6) this.nextCommand();
        return { v: 0, w: 0 };
      }
      case 'wait': {
        if (st.t >= c.action.ms / 1000) this.nextCommand();
        return { v: 0, w: 0 };
      }
      default:
        this.nextCommand();
        return { v: 0, w: 0 };
    }
  }

  /* ------------------------------- Шаг ------------------------------- */

  step(dt = STEP) {
    if (this.done) return;
    if (this.finished) {
      // робот стоит, детали досыпаются
      this.chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.attachments.forEach((a) => this.moveAttachment(a));
      this.world.step();
      this.time += dt;
      this.updateLatches();
      this.settle += dt;
      if (this.settle >= SETTLE_S) this.done = true;
      return;
    }
    const { v, w } = this.controller ? this.controller(dt) : this.control(dt);
    if (this.finished) return;

    const h = this.headingU * DEG;
    const lin = this.chassis.linvel();
    this.chassis.setLinvel({ x: Math.cos(h) * v * MM, y: lin.y, z: -Math.sin(h) * v * MM }, true);
    if (w !== null) this.chassis.setAngvel({ x: 0, y: Math.max(-12, Math.min(12, w * DEG)), z: 0 }, true);
    this.attachments.forEach((a) => this.moveAttachment(a));

    this.world.step();
    this.time += dt;
    this.runTime += dt;

    // Одометрия: путь вдоль курса и непрерывный курс (гироскоп)
    const pose = this.robotPose();
    const prev = this.lastPose;
    const ds = (pose.x - prev.x) * Math.cos(h) + (pose.y - prev.y) * Math.sin(h);
    const dh = normalizeAngle(pose.heading - prev.heading);
    this.headingU += dh;
    this.lastPose = pose;
    this.lastSpeed = ds / dt;
    this.lastDs = ds; // для энкодеров колёс
    this.lastDh = dh;
    if (this.cmd) this.cmd.s += ds;

    this.updateLatches();
  }

  /* --------------------------- Подвижные части --------------------------- */

  /** Координата шарнира (рад) или ползуна (мм) от исходного положения. */
  coord(entry) {
    if (entry.spec.type === 'revolute') {
      const r = entry.body.rotation();
      const ax = entry.axis;
      return 2 * Math.atan2(r.x * ax.x + r.y * ax.y + r.z * ax.z, r.w);
    }
    if (entry.spec.type === 'prismatic') {
      const t = entry.body.translation();
      const ax = entry.axis;
      return ((t.x / MM - entry.t0.x) * ax.x + (t.y / MM - entry.t0.y) * ax.y + (t.z / MM - entry.t0.z) * ax.z);
    }
    return 0;
  }

  /** Защёлки: деталь дошла до latch.at (или рычаг latch.by своей модели) — пружина переходит в latch.rest. */
  updateLatches() {
    this.bodies.forEach((e) => {
      const latch = e.spec.latch;
      if (!latch || e.latched || !e.joint) return;
      const source = latch.by ? this.bodies.find((b) => b.part === e.part && b.name === latch.by) : e;
      if (source && this.coord(source) >= latch.at) {
        e.latched = true;
        e.joint.configureMotorPosition(latch.rest * e.unit, e.spring.k, e.spring.d);
        e.body.wakeUp(); // уснувшее тело само новую цель пружины не заметит
      }
    });
  }

  /** Состояние тела для правил подсчёта очков. */
  bodyState(entry) {
    const t = entry.body.translation();
    const r = entry.body.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const p = new THREE.Vector3(t.x / MM, t.y / MM, t.z / MM);
    return {
      coord: this.coord(entry),
      disp: p.distanceTo(entry.t0),
      tilt: Math.acos(Math.max(-1, Math.min(1, up.y))) / DEG,
      up: up.y,
      x: p.x,
      y: -p.z,
      h: p.y,
    };
  }

  /** Позы подвижных тел: 7 чисел на тело (x, y, z мм; кватернион). */
  snapshot() {
    const out = new Float32Array(this.bodies.length * 7);
    this.bodies.forEach((e, i) => {
      const t = e.body.translation();
      const r = e.body.rotation();
      out.set([t.x / MM, t.y / MM, t.z / MM, r.x, r.y, r.z, r.w], i * 7);
    });
    return out;
  }

  /**
   * Луч датчика расстояния из точки робота (мм, в осях робота: x вперёд, y вверх, z вправо…)
   * вдоль курса. Возвращает мм до препятствия или null, если ничего ближе maxMm.
   */
  raycast(local, maxMm = 2000) {
    const h = this.headingU * DEG;
    const pose = this.robotPose();
    const ox = pose.x + Math.cos(h) * local[0] + Math.sin(h) * local[2];
    const oy = pose.y + Math.sin(h) * local[0] - Math.cos(h) * local[2];
    const ray = new this.R.Ray({ x: ox * MM, y: local[1] * MM, z: -oy * MM }, { x: Math.cos(h), y: 0, z: -Math.sin(h) });
    if (!this.queriesReady) {
      // до первого шага физики индекс для лучей ещё пуст
      this.world.propagateModifiedBodyPositionsToColliders();
      this.world.updateSceneQueries();
      this.queriesReady = true;
    }
    const own = new Set([this.chassis.handle, ...this.attachments.map((a) => a.body.handle)]);
    const hit = this.world.castRay(ray, maxMm * MM, true, undefined, undefined, undefined, undefined, (c) => !own.has(c.parent()?.handle));
    return hit ? hit.timeOfImpact / MM : null;
  }

  dispose() {
    this.world?.free();
    this.world = null;
  }
}
