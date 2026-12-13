/**
 * Гараж — выбор робота как выбор машины в гонках: робот крутится на подиуме на фоне фото
 * с соревнований, слева имя и характеристики, внизу лента роботов (← → и Enter).
 * Свой робот открывается в BrickLink Studio; после сохранения в Studio он обновляется здесь сам.
 * Подробно: состав деталей без интернета и разбор от ИИ по ключу Claude API.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  ExternalLink,
  FolderOpen,
  Gamepad2,
  KeyRound,
  ListTree,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import FullscreenButton from '../FullscreenButton.jsx';
import PhotoBackdrop from '../PhotoBackdrop.jsx';
import LDrawLoaderComponent from '../LDrawLoaderComponent.jsx';
import { LogoMark } from '../Logo.jsx';
import Showroom from '../Showroom.jsx';
import { Button, FileButton } from '../ui.jsx';
import { DEFAULT_ROBOT_CREDIT, DEFAULT_ROBOT_NAME } from '../../config/defaultRobot.js';
import { DEFAULT_ROBOT } from '../../config/fieldConfig.js';
import { KIND_NAMES, analyzeRobot, askClaude, countOf } from '../../lib/robotAnalysis.js';
import { robotStats } from '../../lib/robotStats.js';
import { STUDIO_DOWNLOAD, canOpenStudio, openInStudio } from '../../lib/studio.js';
import { deleteRobot, newRobot, robotFile, saveRobot } from '../../state/garageStore.js';

const ACCEPT = '.ldr,.mpd,.io,.glb,.gltf,.stl,.obj,.3mf';
const KEY_STORE = 'fll-route-studio:claude-key';
const MODEL_STORE = 'fll-route-studio:claude-model';
const DEFAULT_MODEL = 'claude-sonnet-5-5';
const ORDER = ['hub', 'motor', 'colorSensor', 'distanceSensor', 'forceSensor', 'wheel', 'gear', 'beam', 'axle', 'pin', 'other'];
const BUILTIN = 'builtin';

const readLocal = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const writeLocal = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* хранилище недоступно */
  }
};

// Встроенный робот: пока модель грузится, характеристики — по заданным размерам
const BUILTIN_DIMS = { length: DEFAULT_ROBOT.length, width: DEFAULT_ROBOT.width, height: DEFAULT_ROBOT.height };
const BUILTIN_WHEELS = { diameter: DEFAULT_ROBOT.wheelDiameter, track: DEFAULT_ROBOT.axleTrack };

let builtinAnalysis = null; // разбор встроенного робота — один раз за запуск

function Analysis({ analysis }) {
  if (!analysis) return <p className="text-sm text-mute">Разбираю модель…</p>;
  if (analysis.kind === 'error') return <p className="text-sm text-magenta">{analysis.error}</p>;
  if (analysis.kind === 'cad') {
    return <p className="text-sm text-mute">Модель из CAD — одна цельная деталь. Состав деталей неизвестен, хитбоксы строятся по форме.</p>;
  }
  return (
    <div className="space-y-2 text-sm">
      <p className="text-white">
        {analysis.total} деталей · ≈ {analysis.massG} г
        {!analysis.libraryFound && <span className="text-hubyellow"> · библиотека LDraw не найдена — детали не распознаны</span>}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {ORDER.filter((k) => analysis.groups[k]).map((kind) => (
          <div key={kind} className="rounded-xl border border-white/5 bg-white/5 px-3 py-2">
            <p className="text-xs text-mute">{KIND_NAMES[kind]}</p>
            <p className="text-lg font-semibold text-white">{countOf(analysis, kind)}</p>
            {['hub', 'motor', 'colorSensor', 'distanceSensor', 'forceSensor', 'wheel'].includes(kind) && (
              <p className="truncate text-xs text-mute" title={analysis.groups[kind].map((g) => `${g.count}× ${g.description}`).join('\n')}>
                {analysis.groups[kind].map((g) => g.description).join(', ')}
              </p>
            )}
          </div>
        ))}
      </div>
      {analysis.submodels.length > 0 && (
        <p className="text-xs text-mute">
          Подмодели (насадки): <span className="text-white">{analysis.submodels.join(', ')}</span>
        </p>
      )}
    </div>
  );
}

function StatBar({ stat, index }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-semibold uppercase tracking-[0.18em] text-white/80">{stat.label}</span>
        <span className="text-mute">{stat.value}</span>
      </div>
      <div className="mt-1 flex gap-[3px]">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={`h-2 flex-1 skew-x-[-20deg] rounded-[1px] transition-colors duration-500 ${i < Math.round(stat.bar * 10) ? 'bg-gradient-to-r from-[#3fe3cf] to-[#9be15d]' : 'bg-white/10'}`}
            style={{ transitionDelay: `${index * 60 + i * 25}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

function AiPanel({ robot, analysis, dimensions, onChange }) {
  const [apiKey, setApiKey] = useState(() => readLocal(KEY_STORE, ''));
  const [model, setModel] = useState(() => readLocal(MODEL_STORE, DEFAULT_MODEL));
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(null);
  const ask = async () => {
    setAsking(true);
    setError(null);
    writeLocal(KEY_STORE, apiKey);
    writeLocal(MODEL_STORE, model);
    try {
      const text = await askClaude({ apiKey, model, robot, analysis, dimensions });
      onChange({ ...robot, ai: { text, at: Date.now(), model } });
    } catch (e) {
      setError(e.message);
    } finally {
      setAsking(false);
    }
  };
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles size={16} className="text-hubyellow" aria-hidden />
        Разбор от ИИ (Claude)
      </h3>
      <label className="flex items-center gap-2 rounded-md bg-ink px-2">
        <KeyRound size={14} className="text-mute" aria-hidden />
        <input
          type="password"
          placeholder="Ключ Claude API (sk-ant-…)"
          className="w-full bg-transparent py-1.5 text-sm text-white outline-none"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value.trim())}
        />
      </label>
      <div className="flex gap-2">
        <input aria-label="Модель" className="min-w-0 flex-1 rounded-md bg-ink px-2 py-1.5 text-sm text-white" value={model} onChange={(e) => setModel(e.target.value.trim())} />
        <Button variant="primary" icon={Sparkles} disabled={!apiKey || asking || !analysis} onClick={ask}>
          {asking ? 'Думаю…' : robot.ai ? 'Заново' : 'Разобрать'}
        </Button>
      </div>
      <p className="text-xs text-mute">Ключ хранится только на этом компьютере. ИИ получает список деталей и габариты, а не сам файл модели.</p>
      {error && <p className="text-sm text-magenta">{error}</p>}
      {robot.ai?.text && <div className="whitespace-pre-wrap text-sm leading-relaxed text-white">{robot.ai.text}</div>}
    </section>
  );
}

export default function Garage({ robots, activeId, libraryPath, defaultFile, onChange, onActivate, onPlay, onMenu }) {
  const roster = useMemo(() => [{ id: BUILTIN, builtin: true, name: DEFAULT_ROBOT_NAME }, ...robots], [robots]);
  const [currentId, setCurrentId] = useState(activeId ?? BUILTIN);
  const index = Math.max(0, roster.findIndex((r) => r.id === currentId));
  const current = roster[index];
  const selected = current.builtin ? null : current;
  const file = useMemo(() => (current.builtin ? defaultFile : robotFile(selected)), [current.builtin, defaultFile, selected]);
  const [status, setStatus] = useState(null);
  const [details, setDetails] = useState(false);
  const [studio, setStudio] = useState(null); // { state: 'open' | 'browser' | 'error', error }
  const [builtin, setBuiltin] = useState(builtinAnalysis);
  const desktop = typeof window !== 'undefined' ? window.fllDesktop : null;

  useEffect(() => {
    setStatus(null);
    setStudio(null);
  }, [current.id]);

  // Состав без интернета: свой робот — один раз на модель, встроенный — один раз за запуск
  useEffect(() => {
    if (current.builtin) {
      if (builtin || !defaultFile) return undefined;
      let cancelled = false;
      analyzeRobot(defaultFile, libraryPath)
        .then((a) => {
          builtinAnalysis = a;
          if (!cancelled) setBuiltin(a);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
    if (selected.analysis || !file) return undefined;
    let cancelled = false;
    analyzeRobot(file, libraryPath)
      .then((analysis) => !cancelled && onChange({ ...selected, analysis }))
      .catch((e) => !cancelled && onChange({ ...selected, analysis: { kind: 'error', error: e.message, groups: {}, submodels: [] } }));
    return () => {
      cancelled = true;
    };
  }, [current.builtin, builtin, defaultFile, selected, file, libraryPath, onChange]);

  const analysis = current.builtin ? builtin : selected.analysis;
  const dimensions = status?.dimensions ?? (current.builtin ? BUILTIN_DIMS : null);
  const wheels = status?.wheels ?? (current.builtin ? BUILTIN_WHEELS : null);
  const stats = robotStats({ dimensions, wheels, motors: analysis?.groups ? countOf(analysis, 'motor') : null, massG: analysis?.massG });
  const isActive = current.builtin ? !activeId : current.id === activeId;
  const select = useCallback(() => onActivate(current.builtin ? null : current.id), [current, onActivate]);
  const go = (target) => onPlay(current.builtin ? null : current.id, target);
  const step = useCallback((d) => setCurrentId(roster[(index + d + roster.length) % roster.length].id), [roster, index]);

  // ← → листают, Enter выбирает (кроме набора текста)
  useEffect(() => {
    const onKey = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
      if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'Enter') select();
      else if (e.key === 'Escape') onMenu();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, select, onMenu]);

  const add = async (f, name) => {
    const r = newRobot(f);
    if (name) r.name = name;
    await saveRobot(r);
    onChange(r, true);
    setCurrentId(r.id);
    return r;
  };

  const studioOpen = async () => {
    // встроенный робот лежит внутри программы — в Studio открываем его копию в гараже
    const robot = current.builtin ? await add(new File([defaultFile], 'navy-sharks.io'), `${DEFAULT_ROBOT_NAME} — моя версия`) : selected;
    const res = await openInStudio(robot);
    setStudio(res.ok ? { state: 'open' } : res.browser ? { state: 'browser' } : { state: 'error', error: res.error });
  };

  const replaceFile = (f) => onChange({ ...selected, file: f, fileName: f.name, analysis: null, ai: null, updatedAt: Date.now() });

  return (
    <div className="relative h-full overflow-hidden bg-[#040706] text-white">
      <PhotoBackdrop photo="table" dim={0.36} blur={5} />
      {/* подиум с роботом на весь экран */}
      <div className="absolute inset-0">
        <Showroom key={current.id} floor={false} spin camera={[560, 230, 560]} target={[-60, 10, 60]} className="h-full w-full">
          {file && <LDrawLoaderComponent file={file} libraryPath={libraryPath} onStatus={setStatus} />}
        </Showroom>
      </div>

      <header className="relative z-10 flex items-center gap-3 bg-gradient-to-b from-black/70 to-transparent px-5 py-4">
        <Button icon={ArrowLeft} onClick={onMenu}>
          Меню
        </Button>
        <LogoMark size={30} />
        <h1 className="font-display text-xl uppercase tracking-[0.2em]">Гараж</h1>
        <span className="hidden text-sm text-white/60 md:inline">выберите робота · ← → и Enter</span>
        <div className="ml-auto flex items-center gap-2">
          <FullscreenButton className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-black/30 text-mute hover:border-azure hover:text-white" />
          {desktop && (
            <Button icon={FolderOpen} onClick={() => desktop.chooseLDraw()} title="Папка с LDConfig.ldr, parts/ и p/">
              Библиотека LDraw
            </Button>
          )}
          <FileButton accept={ACCEPT} icon={Plus} variant="primary" onFile={(f) => add(f)}>
            Добавить робота
          </FileButton>
        </div>
      </header>

      {/* слева: имя, характеристики, действия */}
      <section className="pointer-events-none absolute bottom-40 left-6 top-24 z-10 flex w-[min(380px,40vw)] flex-col justify-center">
        <div className="pointer-events-auto space-y-4">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-[#3fe3cf]">
            {current.builtin ? (
              <>
                <Lock size={12} aria-hidden /> наш робот · база под насадки
              </>
            ) : (
              'ваш робот'
            )}
          </p>
          <h2 className="font-display text-5xl uppercase leading-none tracking-wide drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">{current.name}</h2>
          <p className="text-sm text-white/65">
            {dimensions ? `${Math.round(dimensions.length)} × ${Math.round(dimensions.width)} × ${Math.round(dimensions.height)} мм` : 'Габариты считаются…'}
            {analysis?.total ? ` · ${analysis.total} деталей` : ''}
            {current.builtin && ` · ${DEFAULT_ROBOT_CREDIT}`}
            {dimensions?.height > 305 && <span className="text-magenta"> · выше 305 мм — не пройдёт инспекцию</span>}
          </p>
          <div className="space-y-2.5 rounded-2xl border border-white/10 bg-black/45 p-4">
            {stats.map((s, i) => (
              <StatBar key={`${current.id}-${s.id}`} stat={s} index={i} />
            ))}
            <p className="pt-1 text-[11px] text-white/40">Оценка по размерам и составу модели</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={select}
              className={`flex items-center gap-2 rounded-xl px-6 py-3 font-display text-lg uppercase tracking-wider transition ${isActive ? 'border border-[#9be15d]/60 bg-[#9be15d]/15 text-[#c9f29b]' : 'game-cta'}`}
            >
              <Check size={20} aria-hidden /> {isActive ? 'Выбран' : 'Выбрать'}
            </button>
            <Button icon={Cpu} onClick={() => go('training')} className="bg-black/40">
              Тренировка
            </Button>
            <Button icon={Gamepad2} onClick={() => go('robogame')} className="bg-black/40">
              Робогейм
            </Button>
          </div>
          <div className="space-y-2 rounded-2xl border border-white/10 bg-black/45 p-3">
            <div className="flex flex-wrap gap-2">
              <Button icon={ExternalLink} variant="primary" onClick={studioOpen} disabled={current.builtin && !defaultFile}>
                {current.builtin ? 'Копию — в Studio' : canOpenStudio() ? 'Открыть в Studio' : 'Скачать для Studio'}
              </Button>
              {!current.builtin && (
                <FileButton accept={ACCEPT} icon={RefreshCw} onFile={replaceFile}>
                  Обновить файл
                </FileButton>
              )}
              <Button icon={ListTree} onClick={() => setDetails(true)}>
                Состав
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-white/60">
              {studio?.state === 'open' && 'Studio открыт. Меняйте робота и сохраняйте (Ctrl+S) — здесь он обновится сам.'}
              {studio?.state === 'browser' && 'Файл скачан. Откройте его в Studio, сохраните и загрузите обратно кнопкой «Обновить файл».'}
              {studio?.state === 'error' && (
                <>
                  Studio не открылся ({studio.error}).{' '}
                  <a className="text-[#3fe3cf] underline" href={STUDIO_DOWNLOAD} target="_blank" rel="noreferrer">
                    Скачать BrickLink Studio
                  </a>
                </>
              )}
              {!studio &&
                (canOpenStudio()
                  ? 'Связь с BrickLink Studio: правки после сохранения сразу появляются в игре.'
                  : 'В программе для Windows робот открывается в Studio и обновляется после сохранения.')}
            </p>
          </div>
        </div>
      </section>

      {status?.state === 'loading' && (
        <p className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white/80">{status.message}</p>
      )}
      {status?.state === 'error' && (
        <p className="absolute left-1/2 top-1/2 z-10 max-w-md -translate-x-1/2 rounded-xl bg-black/70 px-4 py-3 text-sm text-magenta">{status.message}</p>
      )}

      {/* лента роботов */}
      <nav className="absolute inset-x-0 bottom-5 z-10 flex items-center justify-center gap-3 px-6" aria-label="Роботы">
        <button type="button" aria-label="Предыдущий" onClick={() => step(-1)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-black/50 hover:border-[#3fe3cf]">
          <ChevronLeft size={24} aria-hidden />
        </button>
        <div className="flex max-w-[70vw] gap-2 overflow-x-auto py-2">
          {roster.map((r) => {
            const on = r.id === current.id;
            const chosen = r.builtin ? !activeId : r.id === activeId;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setCurrentId(r.id)}
                className={`relative flex w-44 shrink-0 flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition ${
                  on ? 'scale-105 border-[#3fe3cf] bg-[#3fe3cf]/15 shadow-[0_0_24px_rgba(63,227,207,0.25)]' : 'border-white/10 bg-black/50 hover:border-white/30'
                }`}
              >
                <Bot size={18} className={chosen ? 'text-[#9be15d]' : 'text-white/50'} aria-hidden />
                <span className="w-full truncate text-sm font-semibold">{r.name}</span>
                <span className="w-full truncate text-[11px] text-white/50">
                  {r.builtin ? 'наш · встроенный' : r.analysis?.total ? `${r.analysis.total} дет. · ${countOf(r.analysis, 'motor')} мот.` : r.fileName}
                </span>
                {chosen && <Check size={14} className="absolute right-2 top-2 text-[#9be15d]" aria-label="Выбран" />}
              </button>
            );
          })}
          <FileButton accept={ACCEPT} onFile={(f) => add(f)} className="w-36 shrink-0 flex-col justify-center rounded-xl border border-dashed border-white/20 bg-black/40 py-3 text-white/60 hover:border-[#3fe3cf]">
            <Plus size={18} aria-hidden /> Новый робот
          </FileButton>
        </div>
        <button type="button" aria-label="Следующий" onClick={() => step(1)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-black/50 hover:border-[#3fe3cf]">
          <ChevronRight size={24} aria-hidden />
        </button>
      </nav>

      {/* справа: состав, имя, удаление, ИИ */}
      {details && (
        <aside className="absolute bottom-0 right-0 top-0 z-20 flex w-[min(440px,92vw)] flex-col border-l border-white/10 bg-[#070b0a]/95 shadow-2xl">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
            <ListTree size={18} className="text-[#3fe3cf]" aria-hidden />
            <h3 className="flex-1 font-display uppercase tracking-wider">Состав робота</h3>
            <Button variant="icon" icon={X} aria-label="Закрыть" onClick={() => setDetails(false)} />
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto p-4">
            {!current.builtin && (
              <label className="block space-y-1 text-xs text-mute">
                Имя робота
                <input
                  className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-display text-lg uppercase tracking-wide text-white"
                  value={selected.name}
                  onChange={(e) => onChange({ ...selected, name: e.target.value })}
                />
              </label>
            )}
            <Analysis analysis={analysis} />
            {current.builtin ? (
              <p className="text-sm leading-relaxed text-mute">
                Робот по умолчанию: работает в тренировке и Робогейме, пока не выбран другой. Детали лежат внутри файла Studio, поэтому
                библиотека LDraw не нужна. Чтобы переделать его, нажмите «Копию — в Studio»: в гараже появится ваша версия.
              </p>
            ) : (
              <>
                <AiPanel robot={selected} analysis={analysis} dimensions={dimensions} onChange={onChange} />
                <Button
                  icon={Trash2}
                  className="text-magenta"
                  onClick={async () => {
                    await deleteRobot(selected.id);
                    window.fllDesktop?.stopStudio?.(selected.id);
                    onChange(selected, false, true);
                    setCurrentId(BUILTIN);
                    setDetails(false);
                  }}
                >
                  Удалить робота
                </Button>
              </>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
