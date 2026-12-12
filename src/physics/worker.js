/**
 * Фоновый поток физики. Главный поток присылает сцену (extractScene) и что запускать:
 *   mode 'route' — заезды из планировщика (исполнитель PhysicsSim),
 *   mode 'code'  — программу на Python (MicroPython + эмуляция pybricks / SPIKE 3).
 * Прогон считается быстрее реального времени и записывается кадрами (FRAME_S); главный
 * поток показывает запись с перемоткой. Программа, которая крутит цикл без вызовов хаба,
 * время не двигает и кадров не шлёт — такой поток главный поток останавливает сам.
 *
 * Сообщения отсюда: frames, log, end.
 */
import { loadMicroPython } from '@micropython/micropython-webassembly-pyscript/micropython.mjs';
import micropythonWasm from '@micropython/micropython-webassembly-pyscript/micropython.wasm?url';
import { physicsTriggers } from './bioglowRules.js';
import { Idle, TimeUp, VirtualHub } from './hub.js';
import { PhysicsSim } from './PhysicsSim.js';
import { loadRapier } from './rapier.js';

const PY_FILES = import.meta.glob('./python/**/*.py', { query: '?raw', import: 'default', eager: true });
const FRAME_S = 1 / 30;
const TRIGGERS_S = 0.2;
const BATCH = 15;
const ROUTE_LIMIT_S = 600;

let frames = [];
let nextFrame = 0;
let nextTriggers = 0;
let lastTriggers = [];

function flush() {
  if (frames.length) {
    self.postMessage({ type: 'frames', frames }, frames.map((f) => f.bodies.buffer));
    frames = [];
  }
}

function log(t, text, kind = 'out') {
  // строку отдаём сразу: если программа потом зависнет, напечатанное не потеряется
  self.postMessage({ type: 'log', lines: [{ t, text, kind }] });
}

function record(sim, job, force = false) {
  if (!force && sim.time + 1e-9 < nextFrame) return;
  nextFrame = sim.time + FRAME_S;
  const pose = sim.robotPose();
  const frame = {
    t: sim.time,
    pose: [pose.x, pose.y, pose.heading],
    motors: sim.attachments.map((a) => a.angle),
    bodies: sim.snapshot(),
    run: sim.runIndex ?? 0,
    cmd: sim.cmdIndex ?? -1,
  };
  if (force || sim.time >= nextTriggers) {
    nextTriggers = sim.time + TRIGGERS_S;
    lastTriggers = physicsTriggers(sim, job.parts, job.spots, sim.time);
    frame.triggers = lastTriggers;
  }
  frames.push(frame);
  if (frames.length >= BATCH) flush();
}

function settle(sim, job) {
  sim.finished = true;
  while (!sim.done) {
    sim.step();
    record(sim, job);
  }
}

async function runRoute(R, job) {
  const sim = new PhysicsSim(R, job.data, { robot: job.robot, runs: job.runs, lines: job.lines });
  let reported = 0;
  record(sim, job, true);
  while (!sim.done && sim.time < ROUTE_LIMIT_S) {
    sim.step();
    record(sim, job);
    while (reported < sim.events.length) {
      const e = sim.events[reported++];
      log(e.t, `${job.runs[e.run]?.name ?? ''}: ${e.text}`, 'event');
    }
  }
  record(sim, job, true);
  return { reason: 'done', events: sim.events };
}

/** Python пишет модули в /lib — import pybricks.robotics, import motor_pair и т. п. */
function installModules(mp) {
  Object.entries(PY_FILES).forEach(([path, source]) => {
    const target = `/lib/${path.replace('./python/', '')}`;
    mp.FS.mkdirTree(target.slice(0, target.lastIndexOf('/')));
    mp.FS.writeFile(target, source);
  });
}

/** JS-модуль _hub для Python. Каждый вызов датчика или мотора чуть двигает время (tick). */
function hubApi(hub) {
  const t =
    (fn) =>
    (...args) => {
      hub.tick();
      return fn(...args);
    };
  return {
    tick: () => hub.tick(),
    now: () => hub.now(),
    step: () => hub.step(),
    wait: (ms) => hub.wait(ms),
    done: (id) => hub.done(id),
    wait_done: (id) => hub.waitDone(id),
    motor_new: (p) => void hub.motor(p),
    motor_angle: t((p) => hub.motor(p).raw),
    motor_speed: t((p) => hub.motor(p).speed),
    motor_reset: t((p, a) => hub.motorReset(p, a)),
    motor_run: t((p, s) => hub.motorRun(p, s)),
    motor_dc: t((p, d) => hub.motorDc(p, d)),
    motor_stop: t((p, m) => hub.motorStop(p, m)),
    motor_run_target: t((p, s, target, then) => hub.motorRunTarget(p, s, target, then)),
    motor_run_time: t((p, s, ms, then) => hub.motorRunTime(p, s, ms, then)),
    motor_run_until_stalled: t((p, s, then, duty) => hub.motorRunUntilStalled(p, s, then, duty)),
    motor_done: t((p) => hub.motorDone(p)),
    motor_stalled: t((p) => hub.isStalled(hub.motor(p))),
    pair_degrees: t((l, r, dl, dr, sl, sr, then) => hub.pairDegrees(l, r, dl, dr, sl, sr, then)),
    db_new: t((l, ld, r, rd, wd, track) => hub.dbNew(l, ld, r, rd, wd, track)),
    db_straight: t((d, then) => hub.dbStraight(d, then)),
    db_turn: t((a, then) => hub.dbTurn(a, then)),
    db_curve: t((r, a, then) => hub.dbCurve(r, a, then)),
    db_arc_distance: t((r, d, then) => hub.dbArcDistance(r, d, then)),
    db_drive: t((s, w) => hub.dbDrive(s, w)),
    db_stop: t((m) => hub.dbStop(m)),
    db_distance: t(() => hub.dbDistance()),
    db_angle: t(() => hub.dbAngle()),
    db_reset: t((d, a) => hub.dbReset(d, a)),
    db_settings: t((s, a, tr, ta) => hub.dbSettings(s, a, tr, ta)),
    db_done: t(() => hub.dbDone()),
    db_stalled: t(() => hub.dbStalled()),
    db_state: t(() => hub.dbState()),
    db_use_gyro: t((on) => hub.dbUseGyro(on)),
    imu_heading: t(() => hub.imuHeading()),
    imu_reset: t((a) => hub.imuReset(a)),
    imu_rate: t(() => hub.imuRate()),
    yaw10: t(() => hub.yaw10()),
    yaw_reset: t((a) => hub.yawReset(a)),
    color_reflection: t(() => hub.colorReflection()),
    color_rgb: t(() => hub.colorRgb()),
    distance: t(() => hub.distance()),
    buttons: t(() => hub.buttons()),
    display: t((text) => hub.setDisplay(text)),
  };
}

/** Строка ошибки из трейсбэка MicroPython: последняя строка программы. */
function errorLine(message) {
  const lines = [...message.matchAll(/File "<stdin>", line (\d+)/g)];
  return lines.length ? Number(lines[lines.length - 1][1]) : null;
}

async function runCode(R, job) {
  const sim = new PhysicsSim(R, job.data, { robot: job.robot, lines: job.lines });
  sim.placeRobot(job.startPose);
  const hub = new VirtualHub(sim, {
    robot: job.robot,
    mat: job.mat,
    matSize: job.matSize,
    limitS: job.limitS,
    buttons: job.buttons ?? [],
    onStep: () => record(sim, job),
    onEvent: (e) => log(sim.time, e.text, e.kind === 'stall' ? 'event' : 'out'),
  });
  record(sim, job, true);

  const mp = await loadMicroPython({
    url: micropythonWasm,
    heapsize: 16 * 1024 * 1024,
    linebuffer: true,
    stdout: (line) => log(sim.time, line, 'out'),
    stderr: (line) => log(sim.time, line, 'err'),
  });
  installModules(mp);
  mp.registerJsModule('_hub', hubApi(hub));

  let result = { reason: 'done' };
  try {
    mp.runPython(job.code);
  } catch (error) {
    const message = String(error?.message ?? error);
    if (error instanceof TimeUp || message.includes('Время матча вышло')) {
      result = { reason: 'time' };
      log(sim.time, `Время вышло (${job.limitS} с) — программа остановлена`, 'info');
    } else if (error instanceof Idle || message.includes('Программа ждёт кнопку')) {
      result = { reason: 'done' };
      log(sim.time, 'Программа ждёт кнопку хаба — прогон закончен', 'info');
    } else if (/SystemExit/.test(message)) {
      result = { reason: 'done' };
    } else {
      const line = errorLine(message);
      result = { reason: 'error', error: message.trim(), line };
      message
        .trim()
        .split('\n')
        .forEach((l) => log(sim.time, l, 'err'));
    }
  }
  settle(sim, job);
  record(sim, job, true);
  return result;
}

self.onmessage = async ({ data: job }) => {
  if (job.type !== 'start') return;
  frames = [];
  nextFrame = 0;
  nextTriggers = 0;
  try {
    const R = await loadRapier();
    const result = job.mode === 'code' ? await runCode(R, job) : await runRoute(R, job);
    flush();
    self.postMessage({ type: 'end', ...result });
  } catch (error) {
    flush();
    self.postMessage({ type: 'end', reason: 'error', error: String(error?.stack ?? error?.message ?? error) });
  }
};
