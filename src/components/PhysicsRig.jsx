/**
 * PhysicsRig — проигрыватель физического прогона.
 *
 * session (из App): { nonce, mode: 'route' | 'code', runs, robot, lines, parts, spots,
 * code, startPose, limitS, buttons, mapImageUrl, matSize }. Новый nonce — собрать сцену
 * (extractScene), отдать её фоновому потоку physics/worker.js и принимать кадры.
 * Поток считает быстрее реального времени; здесь запись показывается со скоростью rate,
 * её можно перематывать (seek). Позу робота и углы насадок RobotRig берёт из playerRef.
 */
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { applyBodyPoses, extractScene, matPixels, restoreVisuals } from '../physics/sceneData.js';

const REPORT_EVERY_S = 0.15;
const SILENCE_MS = 6000; // поток молчит дольше — программа зависла в цикле без вызовов хаба

/** Последний кадр с t ≤ time (двоичный поиск). */
function frameIndex(frames, time) {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].t <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const lerpAngle = (a, b, k) => a + (((b - a + 540) % 360) - 180) * k;

export default function PhysicsRig({ session, playing, rate, seek, missionRootRef, robotRootRef, robotContentRef, attachmentRegistry, playerRef, onUpdate, onError }) {
  const live = useRef({});
  live.current = { playing, rate, session, onUpdate, onError };
  const store = useRef(null);

  const nonce = session?.nonce ?? null;
  useEffect(() => {
    if (nonce == null) return undefined;
    const s = live.current.session;
    const { data, visuals } = extractScene({
      missionRoot: missionRootRef.current,
      robotRoot: robotRootRef.current,
      robotContent: robotContentRef.current,
      attachments: attachmentRegistry?.current ?? [],
    });
    const st = { frames: [], logs: [], triggers: [], end: null, visuals, time: 0, lastMessage: performance.now(), reportedAt: -1, worker: null };
    store.current = st;
    if (import.meta.env.DEV) window.__fllRun = st; // для отладки из консоли

    const worker = new Worker(new URL('../physics/worker.js', import.meta.url), { type: 'module' });
    st.worker = worker;
    worker.onmessage = ({ data: msg }) => {
      st.lastMessage = performance.now();
      if (msg.type === 'frames') {
        msg.frames.forEach((f) => {
          if (f.triggers) st.triggers.push({ t: f.t, list: f.triggers });
          st.frames.push(f);
        });
      } else if (msg.type === 'log') {
        st.logs.push(...msg.lines);
      } else if (msg.type === 'end') {
        st.end = msg;
        worker.terminate();
      }
      st.reportedAt = -1;
    };
    worker.onerror = (e) => {
      st.end = { reason: 'error', error: e.message };
      live.current.onError?.(`Физика не запустилась: ${e.message}`);
    };

    let cancelled = false;
    (async () => {
      const mat = s.mode === 'code' ? await matPixels(s.mapImageUrl, s.matSize) : null;
      if (cancelled) return;
      const { mapImageUrl, ...job } = s;
      worker.postMessage({ type: 'start', ...job, data, mat });
    })();

    // зависшая программа: время не идёт, кадров нет
    const watchdog = setInterval(() => {
      if (st.end || performance.now() - st.lastMessage < SILENCE_MS) return;
      worker.terminate();
      st.end = {
        reason: 'error',
        error: 'Программа зависла: цикл без wait() и без обращений к хабу не двигает время. Добавьте wait(10) в цикл.',
      };
      st.logs.push({ t: st.frames.at(-1)?.t ?? 0, text: st.end.error, kind: 'err' });
      st.reportedAt = -1;
    }, 1000);

    return () => {
      cancelled = true;
      clearInterval(watchdog);
      worker.terminate();
      restoreVisuals(visuals);
      if (store.current === st) store.current = null;
      if (playerRef) playerRef.current = null;
    };
  }, [nonce, missionRootRef, robotRootRef, robotContentRef, attachmentRegistry, playerRef]);

  // перемотка с ползунка
  useEffect(() => {
    if (seek && store.current) {
      store.current.time = seek.t;
      store.current.reportedAt = -1;
    }
  }, [seek]);

  useFrame((_, dt) => {
    const st = store.current;
    if (!st || !st.frames.length) return;
    const { playing: on, rate: speed } = live.current;
    const last = st.frames[st.frames.length - 1];
    if (on) st.time = Math.min(last.t, st.time + Math.min(dt, 0.1) * speed);

    const i = frameIndex(st.frames, st.time);
    const a = st.frames[i];
    const b = st.frames[Math.min(i + 1, st.frames.length - 1)];
    const k = b.t > a.t ? Math.min(1, (st.time - a.t) / (b.t - a.t)) : 0;
    if (playerRef) {
      playerRef.current = {
        pose: { x: a.pose[0] + (b.pose[0] - a.pose[0]) * k, y: a.pose[1] + (b.pose[1] - a.pose[1]) * k, heading: lerpAngle(a.pose[2], b.pose[2], k) },
        motors: a.motors,
      };
    }
    applyBodyPoses(st.visuals, a.bodies);

    if (st.reportedAt < 0 || Math.abs(st.time - st.reportedAt) >= REPORT_EVERY_S || (st.end && st.time >= last.t && st.reportedAt !== st.time)) {
      st.reportedAt = st.time;
      const ti = st.triggers.length ? st.triggers.findLastIndex((x) => x.t <= st.time + 1e-6) : -1;
      live.current.onUpdate?.({
        time: st.time,
        computed: last.t,
        computing: !st.end,
        finished: Boolean(st.end) && st.time >= last.t - 1e-6,
        end: st.end,
        runIndex: a.run,
        commandIndex: a.cmd,
        logs: st.logs,
        triggers: ti >= 0 ? st.triggers[ti].list : [],
      });
    }
  });

  return null;
}
