/**
 * Звуки игры, синтезированные WebAudio (без файлов): клики меню, отсчёт 3-2-1,
 * старт матча, «осталось 30 секунд», финальная сирена. Звук выключается в меню.
 */
import { getSettings } from '../state/settingsStore.js';

const KEY = 'fll-route-studio:sound';
let ctx = null;
let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
})();

export const soundOn = () => enabled;
export function setSound(on) {
  enabled = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* нет хранилища — просто не запоминаем */
  }
}

function audio() {
  if (!enabled) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Один тон с огибающей. */
function tone(a, { freq, type = 'sine', start = 0, dur = 0.15, gain = 0.2, slide = 0 }) {
  const t0 = a.currentTime + start;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * (getSettings().volume ?? 0.8)), t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

const play = (fn) => {
  const a = audio();
  if (a) fn(a);
};

export const sfx = {
  hover: () => play((a) => tone(a, { freq: 880, type: 'triangle', dur: 0.05, gain: 0.04 })),
  click: () => play((a) => tone(a, { freq: 520, type: 'triangle', dur: 0.09, gain: 0.12, slide: 1.6 })),
  tick: () => play((a) => tone(a, { freq: 660, type: 'square', dur: 0.18, gain: 0.08 })),
  go: () =>
    play((a) => {
      [523, 659, 784, 1047].forEach((f, i) => tone(a, { freq: f, type: 'sawtooth', start: i * 0.07, dur: 0.5, gain: 0.07 }));
    }),
  warn: () =>
    play((a) => {
      tone(a, { freq: 988, type: 'square', dur: 0.12, gain: 0.07 });
      tone(a, { freq: 988, type: 'square', start: 0.18, dur: 0.12, gain: 0.07 });
    }),
  end: () =>
    play((a) => {
      tone(a, { freq: 220, type: 'sawtooth', dur: 1.2, gain: 0.12, slide: 0.8 });
      tone(a, { freq: 233, type: 'square', dur: 1.2, gain: 0.05, slide: 0.8 });
    }),
};
