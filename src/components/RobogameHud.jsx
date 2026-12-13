/**
 * Интерфейс Робогейма поверх арены, как в спортивной трансляции:
 * табло (команда, время, очки), панель перед матчем, отсчёт 3-2-1 на весь экран,
 * итоги матча с разбором очков по миссиям, камеры. Звуки — из lib/sfx.
 */
import { useEffect, useRef, useState } from 'react';
import FullscreenButton from './FullscreenButton.jsx';
import CoreValues from './CoreValues.jsx';
import { ArrowLeft, Bot, Code2, Crosshair, Eye, LayoutGrid, Play, RotateCcw, Route, Square, Trophy, Video } from 'lucide-react';
import { LogoMark } from './Logo.jsx';
import { sfx } from '../lib/sfx.js';
import { useT } from '../lib/i18n.js';

const PROGRAMS = [
  { id: 'match', label: 'hud.program.match', icon: Route },
  { id: 'code', label: 'hud.program.code', icon: Code2 },
];

const CAMERAS = [
  { id: 'arena', label: 'hud.cam.arena', icon: Video },
  { id: 'perspective', label: 'hud.cam.table', icon: Eye },
  { id: 'top', label: 'hud.cam.top', icon: LayoutGrid },
];

const pad = (n) => String(n).padStart(2, '0');
export const clock = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;

function Scoreboard({ team, remaining, score, total, phase }) {
  const { t } = useT();
  const left = Math.max(0, remaining);
  const hot = phase === 'run' && left <= 30;
  return (
    <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 fade-up">
      <div className="flex items-stretch overflow-hidden rounded-xl shadow-2xl">
        <div className="flex items-center gap-2 bg-gradient-to-r from-[#0e3b45] to-[#145564] px-4">
          <LogoMark size={26} />
          <span className="max-w-[160px] truncate font-display text-lg uppercase tracking-wide">{team}</span>
        </div>
        <div className={`flex min-w-[150px] flex-col items-center justify-center px-5 py-1 ${hot ? 'bg-[#5a1216]' : 'bg-[#0b0f13]'}`}>
          <span className={`font-mono text-4xl font-extrabold tabular-nums ${hot ? 'text-[#ff6b6b]' : 'text-white'}`}>{clock(Math.ceil(left))}</span>
          <span className="h-1 w-full overflow-hidden rounded bg-white/10">
            <span className={`block h-full ${hot ? 'bg-[#ff6b6b]' : 'bg-[#4cd97b]'}`} style={{ width: `${(left / total) * 100}%` }} />
          </span>
        </div>
        <div className="flex flex-col items-center justify-center bg-gradient-to-r from-[#2c8a4a] to-[#3fbf6a] px-5 text-[#06140b]">
          <span className="text-[10px] font-bold uppercase tracking-widest">{t('hud.score')}</span>
          <span className="font-display text-3xl leading-none">{score}</span>
        </div>
      </div>
      <p className="mt-1 text-center text-[11px] font-semibold uppercase tracking-[0.3em] text-white/70 drop-shadow">
        {phase === 'end' ? t('hud.over') : t('hud.subtitle')}
      </p>
    </div>
  );
}

function Countdown({ value }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/25">
      <span key={value} className={`countdown-num ${typeof value === 'string' ? 'go' : ''}`}>
        {value}
      </span>
    </div>
  );
}

function Results({ score, breakdown, endTime, onAgain, onReplay, onMenu }) {
  const { t, lang } = useT();
  const best = useRef(null);
  if (best.current == null) {
    try {
      const prev = Number(localStorage.getItem('fll-route-studio:best') || 0);
      best.current = prev;
      if (score > prev) localStorage.setItem('fll-route-studio:best', String(score));
    } catch {
      best.current = 0;
    }
  }
  const record = score > 0 && score > best.current;
  return (
    <div className="absolute inset-0 grid place-items-center bg-black/55 p-4 backdrop-blur-[2px]">
      <div className="game-panel fade-up w-full max-w-lg rounded-2xl p-6">
        <div className="flex items-center gap-3">
          <Trophy size={34} className="text-hubyellow" aria-hidden />
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-azure">{t('res.kicker')}</p>
            <p className="font-display text-2xl uppercase">{record ? t('res.record') : t('res.over')}</p>
          </div>
          <div className="ml-auto text-right">
            <p className="font-display text-5xl leading-none text-[#7cf0a8]">{score}</p>
            <p className="text-xs text-mute">{t('res.points', { t: clock(endTime) })}</p>
          </div>
        </div>
        <div className="mt-5 max-h-[40vh] space-y-1.5 overflow-y-auto pr-1">
          {breakdown.length === 0 && <p className="text-sm text-mute">{t('res.none')}</p>}
          {breakdown.map((m) => (
            <div key={m.id} className="flex items-center gap-3 rounded-lg bg-white/5 px-3 py-2">
              <span className="w-10 font-mono text-xs font-bold text-azure">{m.id}</span>
              <span className="flex-1 truncate text-sm">{lang === 'en' ? m.en ?? m.name : m.name}</span>
              <span className="font-display text-lg text-[#7cf0a8]">+{m.points}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-mute">{t('res.best', { n: Math.max(best.current, score) })}</p>
        <p className="mt-2 rounded-lg border border-[#9be15d]/25 bg-[#9be15d]/10 px-3 py-2 text-xs text-[#d7f5b5]">{t('end.gp')}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="game-cta flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-lg" onClick={onAgain}>
            <Play size={20} aria-hidden /> {t('hud.again')}
          </button>
          <button type="button" className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 hover:bg-white/10" onClick={onReplay}>
            <RotateCcw size={18} aria-hidden /> {t('hud.replay')}
          </button>
          <button type="button" className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 hover:bg-white/10" onClick={onMenu}>
            <ArrowLeft size={18} aria-hidden /> {t('hud.menu')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function RobogameHud({
  robotName,
  robotHeight,
  team,
  program,
  onProgramChange,
  phase,
  countdown,
  remaining,
  total,
  score,
  breakdown,
  endTime,
  onStart,
  onStop,
  onReplay,
  onMenu,
  view,
  onView,
  follow,
  onFollow,
}) {
  const { t } = useT();
  const [go, setGo] = useState(false);
  const [showResults, setShowResults] = useState(true);
  const prev = useRef({ countdown: null, phase, warned: false });

  // Звуки и «СТАРТ!» по смене состояния
  useEffect(() => {
    const p = prev.current;
    if (countdown && countdown !== p.countdown) sfx.tick();
    if (!countdown && p.countdown && phase !== 'ready') {
      sfx.go();
      setGo(true);
      setTimeout(() => setGo(false), 900);
    }
    if (phase === 'run' && remaining <= 30 && !p.warned) {
      p.warned = true;
      sfx.warn();
    }
    if (phase === 'end' && p.phase !== 'end') {
      sfx.end();
      setShowResults(true);
    }
    if (phase === 'ready' || phase === 'countdown') p.warned = false;
    p.countdown = countdown;
    p.phase = phase;
  }, [countdown, phase, remaining]);

  // Enter / пробел — старт матча
  useEffect(() => {
    const onKey = (e) => {
      if (phase !== 'ready' || e.target.closest?.('input,select,textarea,button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, onStart]);

  return (
    <>
      {phase !== 'ready' && <Scoreboard team={team} remaining={remaining} total={total} score={score} phase={phase} />}
      {countdown ? <Countdown value={countdown} /> : go && <Countdown value={t('hud.go')} />}

      {/* меню и камеры */}
      <div className="absolute left-3 top-3 flex gap-2">
        <button type="button" className="game-panel flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:border-azure" onClick={onMenu}>
          <ArrowLeft size={18} aria-hidden /> {t('hud.menu')}
        </button>
        <FullscreenButton className="game-panel grid place-items-center rounded-xl px-2.5 py-2 hover:border-azure" />
      </div>
      <div className="game-panel absolute right-3 top-16 flex flex-col gap-1 rounded-xl p-1.5 md:top-3">
        {CAMERAS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onView(id)}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${view === id && !follow ? 'bg-azure/25 text-white' : 'text-mute hover:text-white'}`}
          >
            <Icon size={16} aria-hidden />
            <span className="hidden sm:inline">{t(label)}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={onFollow}
          className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${follow ? 'bg-azure/25 text-white' : 'text-mute hover:text-white'}`}
        >
          <Crosshair size={16} aria-hidden />
          <span className="hidden sm:inline">{t('hud.cam.follow')}</span>
        </button>
      </div>

      {/* перед матчем: проверка как на инспекции у судьи */}
      {phase === 'ready' && (
        <div className="game-panel fade-up absolute left-3 top-16 hidden w-72 space-y-2 rounded-2xl p-3 md:block">
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-azure">{t('check.title')}</p>
          {[
            [t('check.launch'), true],
            [t('check.height', { h: Math.round(robotHeight ?? 0) }), !robotHeight || robotHeight <= 305],
            [t('check.models'), true],
            [t('check.hands'), true],
          ].map(([text, ok]) => (
            <p key={text} className="flex items-start gap-2 text-sm">
              <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full text-[10px] font-bold ${ok ? 'bg-[#9be15d] text-black' : 'bg-magenta text-white'}`}>{ok ? '✓' : '!'}</span>
              <span className="text-white/85">{text}</span>
            </p>
          ))}
          <CoreValues compact className="pt-1" />
        </div>
      )}
      {phase === 'ready' && (
        <div className="absolute inset-x-3 bottom-4 flex justify-center">
          <div className="game-panel fade-up flex w-full max-w-3xl flex-wrap items-center gap-4 rounded-2xl p-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-azure/20 text-azure">
                <Bot size={26} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="truncate font-display text-lg uppercase leading-tight">{team}</p>
                <p className="truncate text-sm text-mute">{t('hud.robot', { name: robotName === 'Альфа' ? t('robot.alpha') : robotName })}</p>
              </div>
            </div>
            <div className="flex gap-1.5 rounded-xl bg-black/30 p-1">
              {PROGRAMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onProgramChange(id)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${program === id ? 'bg-white/15 text-white' : 'text-mute hover:text-white'}`}
                >
                  <Icon size={16} aria-hidden />
                  {t(label)}
                </button>
              ))}
            </div>
            <button type="button" className="game-cta ml-auto flex items-center gap-2 rounded-xl px-6 py-3 text-xl" onClick={onStart}>
              <Play size={22} aria-hidden /> {t('hud.start')}
            </button>
          </div>
        </div>
      )}

      {phase === 'run' && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
          <button type="button" className="game-cta stop flex items-center gap-2 rounded-xl px-5 py-2.5" onClick={onStop}>
            <Square size={18} aria-hidden /> {t('hud.stop')}
          </button>
        </div>
      )}

      {phase === 'end' &&
        (showResults ? (
          <Results
            score={score}
            breakdown={breakdown}
            endTime={endTime}
            onAgain={onStart}
            onReplay={() => {
              setShowResults(false);
              onReplay();
            }}
            onMenu={onMenu}
          />
        ) : (
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
            <button type="button" className="game-panel rounded-xl px-4 py-2.5 text-sm hover:border-azure" onClick={() => setShowResults(true)}>
              {t('hud.results')}
            </button>
            <button type="button" className="game-cta flex items-center gap-2 rounded-xl px-5 py-2.5" onClick={onStart}>
              <Play size={18} aria-hidden /> {t('hud.again')}
            </button>
          </div>
        ))}
    </>
  );
}
