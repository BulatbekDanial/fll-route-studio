/**
 * Главное меню в духе современных игр: заставка «нажмите любую клавишу», робот на
 * подиуме во весь экран с облётом камеры, верхняя панель с профилем команды и рекордом,
 * большая карточка «Играть» и карточки режимов с картинками, карточка сезона с советами,
 * подсказки клавиш внизу, настройки поверх.
 * Клавиши: Enter или 1 — Робогейм, 2 — Гараж, 3 — Тренировка, S — настройки.
 */
import { useEffect, useMemo, useState } from 'react';
import FullscreenButton from '../FullscreenButton.jsx';
import { BRAND } from '../../config/brand.js';
import PhotoBackdrop from '../PhotoBackdrop.jsx';
import CoreValues from '../CoreValues.jsx';
import { ChevronRight, Cpu, Play, Settings, Trophy, Wrench } from 'lucide-react';
import AlphaRobot from '../AlphaRobot.jsx';
import LDrawLoaderComponent from '../LDrawLoaderComponent.jsx';
import Logo from '../Logo.jsx';
import Showroom from '../Showroom.jsx';
import SettingsPanel from './SettingsPanel.jsx';
import { sfx } from '../../lib/sfx.js';
import { LANGS, useT } from '../../lib/i18n.js';
import { updateSettings, useSettings } from '../../state/settingsStore.js';

export const VERSION = '0.11.0';
const IMG = (name) => `${import.meta.env.BASE_URL}menu/${name}`;


function readBest() {
  try {
    return Number(localStorage.getItem('fll-route-studio:best') || 0);
  } catch {
    return 0;
  }
}

/** Заставка: логотип и «нажмите любую клавишу» — один раз за запуск. */
function Splash({ onDone }) {
  const { t } = useT();
  useEffect(() => {
    const go = () => {
      sfx.go();
      onDone();
    };
    window.addEventListener('keydown', go, { once: true });
    window.addEventListener('pointerdown', go, { once: true });
    return () => {
      window.removeEventListener('keydown', go);
      window.removeEventListener('pointerdown', go);
    };
  }, [onDone]);
  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-[#030605]">
      <div className="game-grid pointer-events-none absolute inset-0" aria-hidden />
      <div className="splash-in flex flex-col items-center gap-10">
        <Logo size={120} />
        <p className="animate-pulse font-display text-sm uppercase tracking-[0.5em] text-white/70">{t('menu.pressKey')}</p>
      </div>
      <p className="absolute bottom-6 text-xs text-white/35">EightTeens · {t('menu.season')}</p>
    </div>
  );
}

function ModeCard({ title, subtitle, image, icon: Icon, hotkey, onClick, className = '' }) {
  return (
    <button type="button" onMouseEnter={sfx.hover} onClick={onClick} className={`mode-card group ${className}`}>
      <span className="mode-card-img" style={{ backgroundImage: `url(${image})` }} aria-hidden />
      <span className="mode-card-shade" aria-hidden />
      <span className="relative flex h-full flex-col justify-end p-4 text-left">
        <span className="flex items-center gap-2 text-[#c6de94]">
          <Icon size={18} aria-hidden />
          <kbd className="rounded border border-white/25 px-1.5 text-[11px] text-white/70">{hotkey}</kbd>
        </span>
        <span className="mt-1 font-display text-2xl uppercase tracking-wide">{title}</span>
        <span className="text-sm text-white/70">{subtitle}</span>
      </span>
    </button>
  );
}

export default function MainMenu({ activeRobot, activeFile, libraryPath, team, onTeam, onOpen, robotsCount = 0 }) {
  const [splash, setSplash] = useState(() => {
    try {
      return !sessionStorage.getItem('fll-route-studio:splash');
    } catch {
      return false;
    }
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [tip, setTip] = useState(0);
  const { banners } = useSettings();
  const [foxOk, setFoxOk] = useState(true);
  const { t, lang } = useT();
  const tips = t('tips');
  const best = useMemo(readBest, []);

  useEffect(() => setModelReady(false), [activeFile]);
  useEffect(() => {
    const id = setInterval(() => setTip((n) => (n + 1) % 6), 6000);
    return () => clearInterval(id);
  }, []);

  const open = (id) => {
    sfx.click();
    onOpen(id);
  };

  useEffect(() => {
    if (splash) return undefined;
    const onKey = (e) => {
      if (e.target.closest?.('input,textarea,select')) return;
      if (settingsOpen) {
        if (e.key === 'Escape') setSettingsOpen(false);
        return;
      }
      const map = { Enter: 'robogame', 1: 'robogame', 2: 'garage', 3: 'training' };
      if (map[e.key]) open(map[e.key]);
      if (e.key === 's' || e.key === 'S' || e.key === 'ы' || e.key === 'Ы') {
        sfx.click();
        setSettingsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const initials = (team || 'T')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="relative h-full overflow-hidden bg-[#050807] text-white">
      <PhotoBackdrop photo="hall" dim={0.42} blur={3} position="center 35%" />
      {/* робот на подиуме во весь экран */}
      <Showroom className="absolute inset-0" floor={false} controls={false} orbit shift={150} camera={[620, 270, 620]} target={[0, 70, 0]}>
        {activeFile && <LDrawLoaderComponent file={activeFile} libraryPath={libraryPath} onStatus={(s) => setModelReady(s.state === 'ready')} />}
        {(!activeFile || !modelReady) && <AlphaRobot idle />}
      </Showroom>
      <div className="menu-shade pointer-events-none absolute inset-0" aria-hidden />

      {/* верхняя панель */}
      <header className="relative z-10 flex items-center gap-4 px-6 py-4">
        <Logo size={46} subtitle={false} />
        <div className="ml-auto flex items-center gap-3">
          <div className="flex rounded-full border border-white/10 bg-black/40 p-1 backdrop-blur" role="group" aria-label="Language">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                title={l.label}
                onClick={() => {
                  sfx.click();
                  updateSettings({ lang: l.id });
                }}
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${lang === l.id ? 'bg-[#22d8c2] text-black' : 'text-white/70 hover:text-white'}`}
              >
                {l.short}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 rounded-full border border-white/10 bg-black/40 py-1.5 pl-1.5 pr-4 backdrop-blur">
            {banners.team ? (
              <img src={banners.team} alt="" className="h-9 w-9 rounded-full bg-white object-contain p-0.5" />
            ) : foxOk ? (
              <img src={BRAND.teamLogo} alt="" onError={() => setFoxOk(false)} className="h-9 w-9 rounded-full bg-[#1f5fbf] object-contain p-1" />
            ) : (
              <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#22d8c2] to-[#70a334] font-display text-sm text-black">{initials}</span>
            )}
            <div className="leading-tight">
              <p className="font-semibold">{team || t('menu.team')}</p>
              <p className="flex items-center gap-1 text-xs text-white/60">
                <Trophy size={12} className="text-[#f0e973]" aria-hidden /> {t('menu.record', { n: best })}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={t('menu.settings')}
            title={`${t('menu.settings')} (S)`}
            className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-black/40 backdrop-blur hover:border-[#22d8c2]"
            onClick={() => {
              sfx.click();
              setSettingsOpen(true);
            }}
          >
            <Settings size={20} aria-hidden />
          </button>
          <FullscreenButton className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-black/40 backdrop-blur hover:border-[#22d8c2]" />
        </div>
      </header>

      <CoreValues className="relative z-10 px-6 lg:pl-10" />

      {/* карточки режимов */}
      <main className="relative z-10 flex h-[calc(100%-140px)] flex-col justify-center gap-3 px-6 lg:w-[560px] lg:pl-10">
        <button type="button" onMouseEnter={sfx.hover} onClick={() => open('robogame')} className="mode-card mode-card-hero group h-56">
          <span className="mode-card-img" style={{ backgroundImage: `url(${IMG('arena.jpg')})` }} aria-hidden />
          <span className="mode-card-shade" aria-hidden />
          <span className="relative flex h-full flex-col justify-end p-5 text-left">
            <span className="text-xs font-bold uppercase tracking-[0.35em] text-[#22d8c2]">{t('menu.robogame.kicker')}</span>
            <span className="font-display text-4xl uppercase leading-none tracking-wide">{t('menu.robogame')}</span>
            <span className="mt-1 text-sm text-white/75">{t('menu.robogame.sub')}</span>
            <span className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#c6de94]">{t('menu.facts')}</span>
            <span className="play-pill mt-4">
              <Play size={18} fill="currentColor" aria-hidden /> {t('menu.play')} <kbd>Enter</kbd>
            </span>
          </span>
        </button>
        <div className="grid grid-cols-2 gap-3">
          <ModeCard
            title={t('menu.garage')}
            subtitle={robotsCount ? t('menu.garage.count', { n: robotsCount + 1 }) : t('menu.garage.sub')}
            image={IMG('garage.jpg')}
            icon={Wrench}
            hotkey="2"
            onClick={() => open('garage')}
            className="h-40"
          />
          <ModeCard title={t('menu.training')} subtitle={t('menu.training.sub')} image={IMG('training.jpg')} icon={Cpu} hotkey="3" onClick={() => open('training')} className="h-40" />
        </div>
      </main>

      {/* имя робота и карточка сезона справа внизу */}
      <aside className="absolute bottom-16 right-6 z-10 hidden w-72 space-y-3 lg:block">
        <div className="pointer-events-none text-right">
          <p className="text-xs uppercase tracking-[0.4em] text-[#22d8c2]">{t('menu.robot')}</p>
          <p className="font-display text-3xl uppercase tracking-wide drop-shadow-lg">{activeRobot?.name || t('robot.alpha')}</p>
          <p className="text-sm text-white/60">{activeRobot ? t('menu.robot.garage') : t('menu.robot.default')}</p>
        </div>
        <div className="season-card hidden rounded-2xl p-4 2xl:block">
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-black/60">{t('menu.season')}</p>
          <p className="font-display text-3xl uppercase italic leading-none text-black">Bioglow</p>
          <div className="mt-3 rounded-xl bg-black/70 p-3 text-sm text-white/85">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-widest text-[#c6de94]">{t('menu.tip')}</p>
            <p key={tip} className="fade-up min-h-[40px]">
              {tips[tip % tips.length]}
            </p>
          </div>
        </div>
      </aside>

      {/* подсказки клавиш */}
      <footer className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-white/10 bg-black/55 px-6 py-2.5 text-xs text-white/60 backdrop-blur">
        <span className="flex items-center gap-1.5">
          <kbd className="key">Enter</kbd> {t('menu.play')}
        </span>
        <span className="flex items-center gap-1.5">
          <kbd className="key">2</kbd> {t('menu.garage')}
        </span>
        <span className="flex items-center gap-1.5">
          <kbd className="key">3</kbd> {t('menu.training')}
        </span>
        <span className="flex items-center gap-1.5">
          <kbd className="key">S</kbd> {t('menu.settings')}
        </span>
        <span className="ml-auto flex items-center gap-2">
          <span className="flag-kz" aria-hidden /> {t('menu.championship')}
          <ChevronRight size={12} aria-hidden /> v{VERSION}
        </span>
      </footer>

      {settingsOpen && <SettingsPanel team={team} onTeam={onTeam} onClose={() => setSettingsOpen(false)} />}
      {splash && (
        <Splash
          onDone={() => {
            try {
              sessionStorage.setItem('fll-route-studio:splash', '1');
            } catch {
              /* без хранилища заставка покажется ещё раз */
            }
            setSplash(false);
          }}
        />
      )}
    </div>
  );
}
