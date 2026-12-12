/**
 * Виртуальный хаб — то, что на настоящем роботе делают моторы, датчики и прошивка.
 *
 * Программа на Python (модули pybricks / SPIKE 3 из ./python) вызывает эти функции через
 * JS-модуль _hub. Время идёт только в симуляции: wait() и ожидание команд шагают физику,
 * каждый вызов API добавляет немного времени (CALL_MS) — так циклы опроса датчиков
 * двигают время, как на хабе.
 *
 * Всё движение — через колёса. Программа задаёт скорость моторов (град/с) по своим
 * параметрам колёс (DriveBase(…, wheel_diameter, axle_track)), а робот едет по
 * физическим параметрам с вкладки «Робот». Энкодеры и гироскоп считаются из того, как
 * робот проехал на самом деле: упёрся — колёса встали, неверный диаметр в коде — промах.
 *
 * Знаки, как у LEGO: «сырой» угол мотора растёт по часовой стрелке, если смотреть на вал.
 * На стандартном роботе левый мотор при езде вперёд крутится против часовой (сырой угол
 * убывает), правый — по часовой. Курс гироскопа Pybricks растёт по часовой (направо),
 * рыскание SPIKE 3 — против часовой.
 */
import { DRIVE_LIMITS } from '../config/fieldConfig.js';
import { makeProfile, normalizeAngle, profileDistance, sensorPoint } from '../lib/pathPlanner.js';
import { STEP } from './PhysicsSim.js';

const STEP_MS = STEP * 1000;
const CALL_MS = 0.25; // «стоимость» одного вызова API: опрос датчика в цикле двигает время
const MAX_SPEED = DRIVE_LIMITS.maxMotorSpeed; // град/с
const MOTOR_ACCEL = 4000; // град/с² — разгон моторов насадок по умолчанию
const KP_DIST = 10; // 1/с
const KP_HEAD = 6; // 1/с
const STALL_SPEED = 0.1; // доля от заданной скорости
const STALL_S = 0.25;
const ATTACHMENT_STALL_S = 0.6; // насадки кинематические: «упор» run_until_stalled имитируем по времени
const DEG = Math.PI / 180;

export class TimeUp extends Error {}
/** Программа ждёт кнопку, а нажатий больше не будет (мастер-программа после заезда). */
export class Idle extends Error {}

export class VirtualHub {
  /**
   * @param sim       PhysicsSim без заездов (роботом управляет хаб)
   * @param o.robot   физические параметры робота
   * @param o.mat     { width, height, pixels } — картинка мата для датчика цвета
   * @param o.matSize { width, height } мм
   * @param o.limitS  сколько секунд даёт программе (матч 150 с)
   * @param o.onStep  вызывается после каждого шага физики (запись прогона)
   * @param o.onEvent ({ kind, text }) — заметные события: упёрся, время вышло
   */
  constructor(sim, { robot, mat, matSize, limitS = 150, buttons = [], onStep, onEvent }) {
    this.sim = sim;
    this.robot = robot;
    this.mat = mat;
    this.matSize = matSize;
    this.limitMs = limitS * 1000;
    this.onStep = onStep;
    this.onEvent = onEvent;
    this.ms = 0;
    this.debt = 0;
    this.motors = new Map();
    this.ops = new Map();
    this.nextOp = 1;
    this.db = null;
    this.gyroZero = sim.headingU; // ноль гироскопа = курс на старте
    this.yawZero = sim.headingU;
    this.buttonScript = buttons; // [{ t мс, name, ms }] — «нажатия» кнопок хаба (мастер-программа)
    this.displayText = '';
    this.kPhys = (Math.PI * robot.wheelDiameter) / 360; // мм пути на градус колеса
    this.warned = new Set();
    sim.controller = (dt) => this.control(dt);
  }

  /* ------------------------------ Время ------------------------------ */

  now() {
    return this.ms;
  }

  /** Один шаг физики. */
  step() {
    if (this.ms >= this.limitMs) throw new TimeUp('Время матча вышло');
    this.sim.step(STEP);
    this.ms += STEP_MS;
    this.updateEncoders();
    this.onStep?.();
  }

  /** Вызов API: немного времени — циклы опроса датчиков не стоят на месте. */
  tick() {
    this.debt += CALL_MS;
    while (this.debt >= STEP_MS) {
      this.debt -= STEP_MS;
      this.step();
    }
  }

  wait(ms) {
    const end = this.ms + Math.max(0, ms);
    while (this.ms + STEP_MS / 2 < end) this.step();
  }

  /* ------------------------------ Команды ------------------------------ */

  op(check) {
    const id = this.nextOp++;
    this.ops.set(id, check);
    return id;
  }

  done(id) {
    const check = this.ops.get(id);
    if (!check || check()) {
      this.ops.delete(id);
      return true;
    }
    return false;
  }

  /** Синхронное ожидание команды (wait=True): шагаем физику, пока не закончится. */
  waitDone(id) {
    while (!this.done(id)) this.step();
  }

  /* ------------------------------ Моторы ------------------------------ */

  motor(port) {
    let m = this.motors.get(port);
    if (!m) {
      const drive = port === this.robot.leftPort ? 'left' : port === this.robot.rightPort ? 'right' : null;
      m = { port, drive, raw: 0, speed: 0, mode: 'coast', target: 0, cmdSpeed: 0, duty: 0, accel: MOTOR_ACCEL, seq: 0, slowFor: 0, runFor: 0 };
      this.motors.set(port, m);
    }
    return m;
  }

  /** Любая команда мотору привода снимает текущую команду DriveBase. */
  claim(m) {
    m.seq += 1;
    m.slowFor = 0;
    m.runFor = 0;
    if (m.drive && this.db) this.db.cmd = null;
  }

  motorRun(port, speed) {
    const m = this.motor(port);
    this.claim(m);
    Object.assign(m, { mode: 'speed', cmdSpeed: clampSpeed(speed) });
  }

  motorDc(port, duty) {
    const m = this.motor(port);
    this.claim(m);
    Object.assign(m, { mode: 'dc', duty: Math.max(-100, Math.min(100, duty)) });
  }

  motorStop(port, mode = 'coast') {
    const m = this.motor(port);
    this.claim(m);
    Object.assign(m, { mode: mode === 'hold' ? 'hold' : 'stop', target: m.raw });
  }

  /** Повернуть на угол / к углу с заданной скоростью; then — что делать после. */
  motorRunTarget(port, speed, target, then = 'hold') {
    const m = this.motor(port);
    this.claim(m);
    Object.assign(m, { mode: 'angle', target, cmdSpeed: Math.abs(clampSpeed(speed)), then });
    const seq = m.seq;
    return this.op(() => m.seq !== seq || m.mode !== 'angle');
  }

  motorRunAngle(port, speed, angle, then) {
    const m = this.motor(port);
    return this.motorRunTarget(port, speed, m.raw + Math.sign(speed || 1) * angle, then);
  }

  motorRunTime(port, speed, ms, then = 'hold') {
    this.motorRun(port, speed);
    const m = this.motor(port);
    const seq = m.seq;
    const end = this.ms + ms;
    return this.op(() => {
      if (m.seq !== seq) return true;
      if (this.ms < end) return false;
      this.motorStop(port, then);
      return true;
    });
  }

  motorRunUntilStalled(port, speed, then = 'coast', duty = 100) {
    this.motorRun(port, speed * Math.min(1, duty / 100 + 0.2));
    const m = this.motor(port);
    const seq = m.seq;
    return this.op(() => {
      if (m.seq !== seq) return true;
      if (!this.isStalled(m)) return false;
      this.motorStop(port, then);
      return true;
    });
  }

  motorReset(port, angle = 0) {
    const m = this.motor(port);
    m.raw = angle;
    m.target = angle;
  }

  motorDone(port) {
    return this.motor(port).mode !== 'angle';
  }

  /** Пара моторов SPIKE на градусы: оба мотора к своим целям, готово — когда оба доехали. */
  pairDegrees(leftPort, rightPort, dl, dr, sl, sr, then) {
    const a = this.motorRunTarget(leftPort, sl, this.motor(leftPort).raw + dl, then);
    const b = this.motorRunTarget(rightPort, sr, this.motor(rightPort).raw + dr, then);
    return this.op(() => this.done(a) && this.done(b));
  }

  isStalled(m) {
    return m.drive ? m.slowFor > STALL_S : m.runFor > ATTACHMENT_STALL_S && m.mode === 'speed';
  }

  /** Скорость, которую мотор хочет крутить на этом шаге (сырая, град/с). */
  motorCommand(m, dt) {
    switch (m.mode) {
      case 'speed':
        return m.cmdSpeed;
      case 'dc':
        return (m.duty / 100) * MAX_SPEED;
      case 'angle': {
        const rem = m.target - m.raw;
        if (Math.abs(rem) < (m.drive ? 2 : 0.5)) {
          if (!m.drive) m.raw = m.target;
          m.mode = m.then === 'coast' || m.then === 'none' ? 'stop' : 'hold';
          return 0;
        }
        return Math.sign(rem) * Math.min(m.cmdSpeed, Math.sqrt(2 * m.accel * Math.abs(rem)), Math.abs(rem) / dt);
      }
      case 'hold':
        return m.drive ? 0 : Math.max(-MAX_SPEED, Math.min(MAX_SPEED, (m.target - m.raw) / dt));
      default:
        return 0;
    }
  }

  /* ------------------------------ DriveBase ------------------------------ */

  dbNew(leftPort, leftDir, rightPort, rightDir, wheelDiameter, axleTrack) {
    const kCode = (Math.PI * wheelDiameter) / 360;
    const maxV = MAX_SPEED * kCode;
    const maxW = (maxV / (axleTrack / 2)) / DEG;
    this.db = {
      left: this.motor(leftPort),
      right: this.motor(rightPort),
      leftDir,
      rightDir,
      kCode,
      track: axleTrack,
      settings: { speed: 0.4 * maxV, accel: 0.8 * maxV, turnRate: 0.4 * maxW, turnAccel: 0.8 * maxW },
      useGyro: false,
      cmd: null,
      d0: 0,
      a0: 0,
      seq: 0,
    };
    this.db.d0 = this.dbDistanceRaw();
    this.db.a0 = this.dbAngleRaw();
  }

  /** Пройдено по энкодерам (мм, по параметрам из кода). */
  dbDistanceRaw() {
    const { left, right, leftDir, rightDir, kCode } = this.db;
    return ((left.raw * leftDir + right.raw * rightDir) / 2) * kCode;
  }

  /** Повёрнуто, град, + = по часовой: по гироскопу или по энкодерам. */
  dbAngleRaw() {
    const { left, right, leftDir, rightDir, kCode, track, useGyro } = this.db;
    if (useGyro) return -(this.sim.headingU - this.gyroZero);
    return ((((left.raw * leftDir - right.raw * rightDir) / 2) * kCode) / (track / 2)) / DEG;
  }

  dbDistance() {
    return this.dbDistanceRaw() - this.db.d0;
  }

  dbAngle() {
    return this.dbAngleRaw() - this.db.a0;
  }

  dbReset(distance = 0, angle = 0) {
    this.db.d0 = this.dbDistanceRaw() - distance;
    this.db.a0 = this.dbAngleRaw() - angle;
  }

  dbUseGyro(on) {
    const a = this.dbAngle();
    this.db.useGyro = Boolean(on);
    this.db.a0 = this.dbAngleRaw() - a;
  }

  dbSettings(speed, accel, turnRate, turnAccel) {
    const s = this.db.settings;
    if (speed != null) s.speed = Math.abs(speed);
    if (accel != null) s.accel = Math.abs(Array.isArray(accel) ? accel[0] : accel);
    if (turnRate != null) s.turnRate = Math.abs(turnRate);
    if (turnAccel != null) s.turnAccel = Math.abs(Array.isArray(turnAccel) ? turnAccel[0] : turnAccel);
    return [s.speed, s.accel, s.turnRate, s.turnAccel];
  }

  /** Новая команда DriveBase: моторы привода переходят под её управление. */
  dbCommand(cmd, then = 'hold') {
    const db = this.db;
    [db.left, db.right].forEach((m) => {
      m.seq += 1;
      m.mode = 'db';
      m.slowFor = 0;
    });
    db.seq += 1;
    db.cmd = { ...cmd, t: 0, then, s0: this.dbDistanceRaw(), h0: this.dbAngleRaw() };
    const seq = db.seq;
    return this.op(() => db.seq !== seq || db.cmd === null || db.cmd.finished);
  }

  dbStraight(distance, then) {
    const s = this.db.settings;
    return this.dbCommand({ kind: 'straight', profile: makeProfile(distance, s.speed, s.accel), dir: Math.sign(distance) || 1 }, then);
  }

  dbTurn(angle, then) {
    const s = this.db.settings;
    return this.dbCommand({ kind: 'turn', profile: makeProfile(angle, s.turnRate, s.turnAccel), dir: Math.sign(angle) || 1 }, then);
  }

  /** Дуга: radius > 0 — центр справа; angle — градусы по дуге (< 0 — назад). */
  dbCurve(radius, angle, then) {
    const s = this.db.settings;
    const length = Math.abs(radius) * angle * DEG;
    return this.dbCommand(
      { kind: 'curve', profile: makeProfile(length, s.speed, s.accel), dir: Math.sign(length) || 1, rate: 1 / (radius * DEG) },
      then,
    );
  }

  dbArcDistance(radius, distance, then) {
    return this.dbCurve(radius, distance / (Math.abs(radius) * DEG), then);
  }

  dbDrive(speed, turnRate) {
    if (!this.db.cmd || this.db.cmd.kind !== 'drive') this.dbCommand({ kind: 'drive', speed, turnRate });
    else Object.assign(this.db.cmd, { speed, turnRate });
  }

  dbStop(mode = 'coast') {
    const db = this.db;
    db.cmd = null;
    db.seq += 1;
    [db.left, db.right].forEach((m) => Object.assign(m, { mode: mode === 'hold' ? 'hold' : 'stop', seq: m.seq + 1 }));
  }

  dbDone() {
    return !this.db.cmd || this.db.cmd.finished || this.db.cmd.kind === 'drive';
  }

  dbStalled() {
    return this.db.left.slowFor > STALL_S && this.db.right.slowFor > STALL_S;
  }

  dbState() {
    const { left, right, leftDir, rightDir, kCode, track } = this.db;
    const vl = left.speed * leftDir * kCode;
    const vr = right.speed * rightDir * kCode;
    return [this.dbDistance(), (vl + vr) / 2, this.dbAngle(), ((vl - vr) / track) / DEG];
  }

  /** Скорости колёс от команды DriveBase (пользовательские град/с: + = вперёд). */
  dbControl(dt) {
    const db = this.db;
    const c = db.cmd;
    const { kCode, track } = db;
    let v = 0; // мм/с
    let w = 0; // град/с, + = по часовой
    c.t += dt;
    const s = this.dbDistanceRaw() - c.s0;
    const a = this.dbAngleRaw() - c.h0;
    const track1 = (p, pos) => {
      const now = profileDistance(p, c.t);
      return (profileDistance(p, c.t + dt) - now) / dt + KP_DIST * (now - pos);
    };
    if (c.kind === 'drive') {
      v = c.speed;
      w = c.turnRate;
    } else if (!c.finished) {
      const p = c.profile;
      if (c.kind === 'straight') {
        v = c.dir * track1(p, s * c.dir);
        w = KP_HEAD * (0 - a);
        if (c.t >= p.T && Math.abs(p.d - s * c.dir) < 1) c.finished = true;
      } else if (c.kind === 'turn') {
        w = c.dir * track1(p, a * c.dir);
        if (c.t >= p.T && Math.abs(p.d - a * c.dir) < 0.5) c.finished = true;
      } else if (c.kind === 'curve') {
        v = c.dir * track1(p, s * c.dir);
        w = v * c.rate + KP_HEAD * (s * c.rate - a);
        if (c.t >= p.T && Math.abs(p.d - s * c.dir) < 1) c.finished = true;
      }
      if (!c.finished && c.t > p.T + 2 && !this.warned.has(db.seq)) {
        this.warned.add(db.seq);
        this.onEvent?.({ kind: 'stall', text: `${c.kind}: робот упёрся и не может закончить команду` });
      }
      if (c.finished) {
        v = 0;
        w = 0;
        [db.left, db.right].forEach((m) => Object.assign(m, { mode: c.then === 'coast' ? 'stop' : 'hold', target: m.raw }));
      }
    }
    const half = ((w * DEG) * track) / 2;
    return { left: (v + half) / kCode, right: (v - half) / kCode };
  }

  /* --------------------------- Шаг управления --------------------------- */

  /** Вызывается физикой на каждом шаге: { v мм/с, w град/с против часовой или null }. */
  control(dt) {
    const { robot } = this;
    // моторы насадок
    this.sim.attachments.forEach((a) => {
      if (!a.port) return;
      const m = this.motor(a.port);
      a.angle = m.raw;
    });
    this.motors.forEach((m) => {
      if (m.drive) return;
      const target = this.motorCommand(m, dt);
      m.speed = moveToward(m.speed, target, (m.mode === 'speed' ? m.accel : 1e9) * dt);
      m.raw += m.speed * dt;
      if (m.mode === 'speed' && Math.abs(m.speed) > 1) m.runFor += dt;
    });

    // моторы привода → скорость колёс (сырые град/с)
    const L = this.motor(robot.leftPort);
    const R = this.motor(robot.rightPort);
    let rawL;
    let rawR;
    if (this.db && L.mode === 'db' && this.db.cmd) {
      const u = this.dbControl(dt);
      rawL = clampSpeed(u.left * this.db.leftDir);
      rawR = clampSpeed(u.right * this.db.rightDir);
    } else {
      rawL = this.motorCommand(L, dt);
      rawR = this.motorCommand(R, dt);
    }
    L.cmd = rawL;
    R.cmd = rawR;
    // физика: левое колесо едет вперёд, когда сырой угол убывает
    const vl = -rawL * this.kPhys;
    const vr = rawR * this.kPhys;
    const v = (vl + vr) / 2;
    const w = ((vr - vl) / robot.axleTrack) / DEG;
    // оба мотора одинаково толкают «силой» (dc) — курс не держим: о борт робот выравнивается сам
    const pushing = L.mode === 'dc' && R.mode === 'dc' && Math.abs(rawL + rawR) < 1e-6;
    return { v, w: pushing ? null : w };
  }

  /** После шага: энкодеры колёс из того, как робот проехал на самом деле. */
  updateEncoders() {
    const { sim, robot } = this;
    const half = ((sim.lastDh ?? 0) * DEG * robot.axleTrack) / 2;
    const dl = (sim.lastDs ?? 0) - half;
    const dr = (sim.lastDs ?? 0) + half;
    const dt = STEP;
    [
      [this.motor(robot.leftPort), -dl / this.kPhys],
      [this.motor(robot.rightPort), dr / this.kPhys],
    ].forEach(([m, d]) => {
      m.raw += d;
      m.speed = d / dt;
      const wanted = Math.abs(m.cmd ?? 0);
      if (wanted > 20 && Math.abs(m.speed) < wanted * STALL_SPEED) m.slowFor += dt;
      else m.slowFor = 0;
    });
  }

  /* ------------------------------ Датчики ------------------------------ */

  /** Курс Pybricks: градусы, + = по часовой. */
  imuHeading() {
    return -(this.sim.headingU - this.gyroZero);
  }

  imuReset(angle = 0) {
    this.gyroZero = this.sim.headingU + angle;
  }

  /** Рыскание SPIKE 3: десятые доли градуса, + = против часовой. */
  yaw10() {
    return normalizeAngle(this.sim.headingU - this.yawZero) * 10;
  }

  yawReset(angle10 = 0) {
    this.yawZero = this.sim.headingU - angle10 / 10;
  }

  buttons() {
    const last = this.buttonScript.reduce((m, b) => Math.max(m, b.t + b.ms), 0);
    if (this.ms > last + 1500) {
      this.idleFor ??= this.ms;
      if (this.ms - this.idleFor > 1500) throw new Idle('Программа ждёт кнопку');
    }
    return this.buttonScript.filter((b) => this.ms >= b.t && this.ms < b.t + b.ms).map((b) => b.name);
  }

  setDisplay(text) {
    if (text !== this.displayText) {
      this.displayText = text;
      if (text) this.onEvent?.({ kind: 'display', text: `экран хаба: ${text}` });
    }
  }

  imuRate() {
    return -((this.sim.lastDh ?? 0) / STEP);
  }

  /** Цвет мата под датчиком: [r, g, b] 0…255. */
  colorRgb() {
    const pose = this.sim.robotPose();
    const p = sensorPoint(pose, this.robot);
    const mat = this.mat;
    if (!mat || p.x < 0 || p.y < 0 || p.x > this.matSize.width || p.y > this.matSize.height) return [205, 205, 205];
    const px = Math.min(mat.width - 1, Math.max(0, Math.floor((p.x / this.matSize.width) * mat.width)));
    const py = Math.min(mat.height - 1, Math.max(0, Math.floor((1 - p.y / this.matSize.height) * mat.height)));
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = Math.min(mat.width - 1, Math.max(0, px + dx));
        const y = Math.min(mat.height - 1, Math.max(0, py + dy));
        const i = (y * mat.width + x) * 4;
        r += mat.pixels[i];
        g += mat.pixels[i + 1];
        b += mat.pixels[i + 2];
        n += 1;
      }
    }
    return [r / n, g / n, b / n];
  }

  /** Отражение, %: белое ≈ 95, чёрная линия ≈ 8. */
  colorReflection() {
    const [r, g, b] = this.colorRgb();
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return Math.round(Math.max(0, Math.min(100, 5 + lum * 92)));
  }

  /** Расстояние датчиком спереди робота, мм; null — ничего в пределах 2 м. */
  distance() {
    // луч ультразвука — конус: проверяем три высоты, ближайшее препятствие и есть ответ
    const front = this.robot.length / 2 - (this.robot.pivotOffset ?? 0) + 2;
    const hits = [15, 40, 70].map((h) => this.sim.raycast([front, h, 0], 2000)).filter((d) => d != null);
    return hits.length ? Math.round(Math.min(...hits)) : null;
  }

  finish() {
    this.sim.finished = true;
  }
}

function clampSpeed(s) {
  return Math.max(-MAX_SPEED, Math.min(MAX_SPEED, Number(s) || 0));
}

function moveToward(value, target, maxDelta) {
  if (Math.abs(target - value) <= maxDelta) return target;
  return value + Math.sign(target - value) * maxDelta;
}
