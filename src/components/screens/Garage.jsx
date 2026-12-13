/**
 * Гараж: роботы команды. Загрузка модели (.ldr, .io, CAD), 3D-превью, состав деталей без
 * интернета и разбор от ИИ по ключу Claude API. Выбранный робот едет в тренировку и Робогейм.
 */
import { useEffect, useMemo, useState } from 'react';
import FullscreenButton from '../FullscreenButton.jsx';
import { ArrowLeft, Bot, Check, Cpu, FolderOpen, Gamepad2, KeyRound, Lock, Plus, Sparkles, Trash2, Wrench } from 'lucide-react';
import { DEFAULT_ROBOT_CREDIT, DEFAULT_ROBOT_NAME } from '../../config/defaultRobot.js';
import LDrawLoaderComponent from '../LDrawLoaderComponent.jsx';
import { LogoMark } from '../Logo.jsx';
import Showroom from '../Showroom.jsx';
import { Button, FileButton } from '../ui.jsx';
import { KIND_NAMES, analyzeRobot, askClaude, countOf } from '../../lib/robotAnalysis.js';
import { deleteRobot, newRobot, robotFile, saveRobot } from '../../state/garageStore.js';

const ACCEPT = '.ldr,.mpd,.io,.glb,.gltf,.stl,.obj,.3mf';
const KEY_STORE = 'fll-route-studio:claude-key';
const MODEL_STORE = 'fll-route-studio:claude-model';
const DEFAULT_MODEL = 'claude-sonnet-5-5';
const ORDER = ['hub', 'motor', 'colorSensor', 'distanceSensor', 'forceSensor', 'wheel', 'gear', 'beam', 'axle', 'pin', 'other'];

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

const BUILTIN = 'builtin';

// Встроенный робот: база с площадкой под насадки (файл Studio, 163 детали)
const BUILTIN_SPECS = [
  ['Хаб', '1', 'SPIKE Prime с аккумулятором'],
  ['Моторы', '4', 'A, B — большие, колёса; C, D — средние, выходы насадок'],
  ['Колёса', '2', 'шины 62.4 × 20 мм'],
  ['Опоры', '2', 'колёсики 30.4 мм сзади'],
  ['Выходы насадок', '2', 'шестерни 12 зубьев на передней рамке'],
  ['Деталей', '163', 'балки Technic, штифты, оси'],
];

function Preview({ children }) {
  return (
    <div className="h-80 overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_center,#173440,#0a0f13_70%)]">
      <Showroom className="h-full" spin={false}>
        {children}
      </Showroom>
    </div>
  );
}

function BuiltinPanel({ active, file, libraryPath, onActivate, onPlay }) {
  const [status, setStatus] = useState(null);
  const d = status?.dimensions;
  return (
    <main className="min-w-0 flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex-1 font-display text-3xl uppercase tracking-wide">{DEFAULT_ROBOT_NAME}</h2>
          <Button variant={active ? 'ghost' : 'primary'} icon={Check} onClick={() => onActivate(null)}>
            {active ? 'Выбран' : 'Выбрать'}
          </Button>
          <Button icon={Cpu} onClick={() => onPlay(null, 'training')}>
            Тренировка
          </Button>
          <Button icon={Gamepad2} onClick={() => onPlay(null, 'robogame')}>
            Робогейм
          </Button>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-2">
            <Preview>{file && <LDrawLoaderComponent file={file} libraryPath={libraryPath} onStatus={setStatus} />}</Preview>
            <p className="text-xs text-mute">
              Встроенная модель · {d ? `${Math.round(d.length)} × ${Math.round(d.width)} × ${Math.round(d.height)} мм · ` : ''}
              {DEFAULT_ROBOT_CREDIT}
            </p>
          </div>
          <section className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-mute">Состав</h3>
            <div className="grid grid-cols-2 gap-2">
              {BUILTIN_SPECS.map(([name, value, hint]) => (
                <div key={name} className="rounded-xl border border-white/5 bg-white/5 px-3 py-2">
                  <p className="text-xs text-mute">{name}</p>
                  <p className="font-display text-xl text-white">{value}</p>
                  <p className="truncate text-xs text-mute" title={hint}>
                    {hint}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-sm leading-relaxed text-mute">
              Робот по умолчанию: работает в тренировке и Робогейме, пока в гараже не выбран другой. Детали лежат внутри файла,
              поэтому библиотека LDraw для него не нужна. Свой робот из Studio (.io) тоже загружается без библиотеки, если Studio
              сохранила детали в файл.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

function Analysis({ analysis }) {
  if (!analysis) return <p className="text-sm text-mute">Разбираю модель…</p>;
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

export default function Garage({ robots, activeId, libraryPath, defaultFile, onChange, onActivate, onPlay, onMenu }) {
  const [selectedId, setSelectedId] = useState(activeId ?? BUILTIN);
  const selected = selectedId === BUILTIN ? null : robots.find((r) => r.id === selectedId) ?? null;
  const file = useMemo(() => robotFile(selected), [selected]);
  const [status, setStatus] = useState(null);
  const [apiKey, setApiKey] = useState(() => readLocal(KEY_STORE, ''));
  const [model, setModel] = useState(() => readLocal(MODEL_STORE, DEFAULT_MODEL));
  const [asking, setAsking] = useState(false);
  const [aiError, setAiError] = useState(null);
  const desktop = typeof window !== 'undefined' ? window.fllDesktop : null;

  useEffect(() => setStatus(null), [selected?.id]);

  // Без интернета: разбор состава, один раз на модель
  useEffect(() => {
    if (!selected || selected.analysis || !file) return;
    let cancelled = false;
    analyzeRobot(file, libraryPath)
      .then((analysis) => !cancelled && onChange({ ...selected, analysis }))
      .catch((e) => !cancelled && onChange({ ...selected, analysis: { kind: 'error', error: e.message, groups: {}, submodels: [] } }));
    return () => {
      cancelled = true;
    };
  }, [selected, file, libraryPath, onChange]);

  const add = async (f) => {
    const r = newRobot(f);
    await saveRobot(r);
    onChange(r, true);
    setSelectedId(r.id);
  };

  const ask = async () => {
    setAsking(true);
    setAiError(null);
    writeLocal(KEY_STORE, apiKey);
    writeLocal(MODEL_STORE, model);
    try {
      const text = await askClaude({ apiKey, model, robot: selected, analysis: selected.analysis, dimensions: status?.dimensions });
      onChange({ ...selected, ai: { text, at: Date.now(), model } });
    } catch (e) {
      setAiError(e.message);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="game-bg flex h-full flex-col text-white">
      <header className="flex items-center gap-3 border-b border-white/10 bg-black/30 px-4 py-3 backdrop-blur">
        <Button icon={ArrowLeft} onClick={onMenu}>
          Меню
        </Button>
        <LogoMark size={30} />
        <Wrench size={20} className="text-azure" aria-hidden />
        <h1 className="font-display text-xl uppercase tracking-wide">Гараж</h1>
        <span className="hidden text-sm text-mute sm:inline">роботы команды и их разбор</span>
        <div className="ml-auto flex items-center gap-2">
          <FullscreenButton className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-mute hover:border-azure hover:text-white" />
          {desktop && (
            <Button icon={FolderOpen} onClick={() => desktop.chooseLDraw()} title="Папка с LDConfig.ldr, parts/ и p/">
              Библиотека LDraw
            </Button>
          )}
          <FileButton accept={ACCEPT} icon={Plus} variant="primary" onFile={add}>
            Добавить робота
          </FileButton>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="w-72 shrink-0 space-y-1 overflow-y-auto border-r border-white/10 bg-black/25 p-2">
          <button
            type="button"
            onClick={() => setSelectedId(BUILTIN)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${selectedId === BUILTIN ? 'bg-azure/20 ring-1 ring-azure/50' : 'hover:bg-white/5'}`}
          >
            <Bot size={22} className={!activeId ? 'text-hubgreen' : 'text-mute'} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{DEFAULT_ROBOT_NAME}</span>
              <span className="flex items-center gap-1 truncate text-xs text-mute">
                <Lock size={10} aria-hidden /> встроенный · база под насадки
              </span>
            </span>
            {!activeId && <Check size={16} className="text-hubgreen" aria-label="Выбран" />}
          </button>
          <p className="px-3 pb-1 pt-3 text-[11px] uppercase tracking-widest text-mute">Ваши роботы</p>
          {robots.length === 0 && (
            <p className="p-3 text-sm text-mute">
              Пока пусто. Добавьте модель робота: .ldr из Studio (File → Export As → LDraw), .io или CAD (.stl, .glb).
            </p>
          )}
          {robots.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${r.id === selected?.id ? 'bg-azure/20 ring-1 ring-azure/50' : 'hover:bg-white/5'}`}
            >
              <Bot size={22} className={r.id === activeId ? 'text-hubgreen' : 'text-mute'} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{r.name}</span>
                <span className="block truncate text-xs text-mute">
                  {r.analysis?.total ? `${r.analysis.total} дет. · моторов ${countOf(r.analysis, 'motor')}` : r.fileName}
                </span>
              </span>
              {r.id === activeId && <Check size={16} className="text-hubgreen" aria-label="Выбран" />}
            </button>
          ))}
        </aside>

        {selected ? (
          <main className="min-w-0 flex-1 overflow-y-auto p-5">
            <div className="mx-auto max-w-4xl space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  aria-label="Имя робота"
                  className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-display text-2xl uppercase tracking-wide text-white"
                  value={selected.name}
                  onChange={(e) => onChange({ ...selected, name: e.target.value })}
                />
                <Button variant={selected.id === activeId ? 'ghost' : 'primary'} icon={Check} onClick={() => onActivate(selected.id)}>
                  {selected.id === activeId ? 'Выбран' : 'Выбрать'}
                </Button>
                <Button icon={Cpu} onClick={() => onPlay(selected.id, 'training')}>
                  Тренировка
                </Button>
                <Button icon={Gamepad2} onClick={() => onPlay(selected.id, 'robogame')}>
                  Робогейм
                </Button>
                <Button
                  icon={Trash2}
                  onClick={async () => {
                    await deleteRobot(selected.id);
                    onChange(selected, false, true);
                    setSelectedId(BUILTIN);
                  }}
                  aria-label="Удалить робота"
                />
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="space-y-2">
                  <Preview>
                    <LDrawLoaderComponent file={file} libraryPath={libraryPath} onStatus={setStatus} />
                  </Preview>
                  <p className="text-xs text-mute">
                    {selected.fileName}
                    {status?.dimensions && ` · ${status.dimensions.length} × ${status.dimensions.width} × ${status.dimensions.height} мм`}
                    {status?.dimensions?.height > 305 && <span className="text-magenta"> · выше 305 мм — не пройдёт инспекцию</span>}
                    {status?.state === 'error' && <span className="text-magenta"> · {status.message}</span>}
                  </p>
                </div>
                <section className="space-y-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-mute">Состав</h2>
                  {selected.analysis?.kind === 'error' ? <p className="text-sm text-magenta">{selected.analysis.error}</p> : <Analysis analysis={selected.analysis} />}
                </section>
              </div>

              <section className="game-panel space-y-3 rounded-2xl p-4">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Sparkles size={16} className="text-hubyellow" aria-hidden />
                  Разбор от ИИ (Claude)
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex min-w-[260px] flex-1 items-center gap-2 rounded-md bg-ink px-2">
                    <KeyRound size={14} className="text-mute" aria-hidden />
                    <input
                      type="password"
                      placeholder="Ключ Claude API (sk-ant-…)"
                      className="w-full bg-transparent py-1.5 text-sm text-white outline-none"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value.trim())}
                    />
                  </label>
                  <input
                    aria-label="Модель"
                    className="w-44 rounded-md bg-ink px-2 py-1.5 text-sm text-white"
                    value={model}
                    onChange={(e) => setModel(e.target.value.trim())}
                  />
                  <Button variant="primary" icon={Sparkles} disabled={!apiKey || asking || !selected.analysis} onClick={ask}>
                    {asking ? 'Думаю…' : selected.ai ? 'Разобрать заново' : 'Разобрать робота'}
                  </Button>
                </div>
                <p className="text-xs text-mute">
                  Ключ хранится только на этом компьютере. ИИ получает список деталей и габариты, а не сам файл модели. Без ключа
                  работает разбор выше.
                </p>
                {aiError && <p className="text-sm text-magenta">{aiError}</p>}
                {selected.ai?.text && <div className="whitespace-pre-wrap text-sm leading-relaxed text-white">{selected.ai.text}</div>}
              </section>
            </div>
          </main>
        ) : (
          <BuiltinPanel active={!activeId} file={defaultFile} libraryPath={libraryPath} onActivate={onActivate} onPlay={onPlay} />
        )}
      </div>
    </div>
  );
}
