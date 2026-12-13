/**
 * FIRST ROUTE (раньше FLL Route Studio) — главный экран.
 *
 * Слева панель с вкладками (Поле, Робот, Маршрут, Матч, Счёт, Код), справа 3D-сцена стола.
 * Здесь живёт всё состояние: заезды с историей отмены, параметры робота, настройки,
 * счёт, журнал тренировок. План движения (buildPlan) считается один раз и идёт в анимацию,
 * проверку маршрута, разброс, автосчёт и генератор кода.
 */
import PhotoBackdrop from './components/PhotoBackdrop.jsx';
import FullscreenButton from './components/FullscreenButton.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Atom,
  Bot,
  Box,
  Code,
  Crosshair,
  Download,
  FolderOpen,
  LayoutGrid,
  ListOrdered,
  Map as MapIcon,
  MousePointer2,
  Pause,
  Play,
  Plus,
  Redo2,
  Route,
  Ruler,
  Square,
  Trophy,
  Undo2,
} from 'lucide-react';

import FllMapScene from './components/FllMapScene.jsx';
import PhysicsBar from './components/PhysicsBar.jsx';
import RobogameHud from './components/RobogameHud.jsx';
import LDrawLoaderComponent from './components/LDrawLoaderComponent.jsx';
import MissionCard from './components/MissionCard.jsx';
import AlphaRobot from './components/AlphaRobot.jsx';
import { LogoMark } from './components/Logo.jsx';
import MissionLayer from './components/missions/MissionLayer.jsx';
import CodePanel from './components/panels/CodePanel.jsx';
import FieldPanel from './components/panels/FieldPanel.jsx';
import MatchPanel from './components/panels/MatchPanel.jsx';
import RobotPanel from './components/panels/RobotPanel.jsx';
import RoutePanel from './components/panels/RoutePanel.jsx';
import ScorePanel from './components/panels/ScorePanel.jsx';
import { Button, FileButton } from './components/ui.jsx';
import { DEFAULT_START, FLL_LIMITS, LDRAW_LIBRARY_PATH, MAPS, MAT, TABLE } from './config/fieldConfig.js';
import { MAT_LINES, SCORING, missionById } from './config/seasons/bioglow.js';
import { analyzePlan, computeTriggers } from './lib/analysis.js';
import { generateCode } from './lib/CodeGenerator.js';
import { downloadBlob, downloadText, safeFileName } from './lib/download.js';
import { plural, pluralPoints } from './lib/format.js';
import { snapToWalls } from './lib/geometry.js';
import { buildLlsp3 } from './lib/llsp3.js';
import { buildPlan, createWaypoint, describeCommand, normalizeAngle, samplePath } from './lib/pathPlanner.js';
import { createJournalEntry, createRun, sanitizeWaypoints } from './lib/sanitize.js';
import { applyTriggers, computeScore, defaultScoreState } from './lib/scoring.js';
import { obstaclesFor, placedParts, scoreSpots } from './lib/season.js';
import { simulateSpread } from './lib/spread.js';
import { loadProject, PROJECT_FORMAT, projectFromData, usePersist, useRunsHistory } from './state/useProject.js';
import { usePybricksHub } from './state/usePybricksHub.js';

const TABS = [
  { id: 'field', label: 'Поле', icon: MapIcon },
  { id: 'robot', label: 'Робот', icon: Bot },
  { id: 'route', label: 'Маршрут', icon: Route },
  { id: 'match', label: 'Матч', icon: ListOrdered },
  { id: 'score', label: 'Счёт', icon: Trophy },
  { id: 'code', label: 'Код', icon: Code },
];

const RATES = [0.5, 1, 2, 4];
const VIEWS = [
  { id: 'perspective', label: '3D' },
  { id: 'top', label: 'Сверху' },
  { id: 'front', label: 'Спереди' },
  { id: 'side', label: 'Сбоку' },
];
const EMPTY = [];
const NO_KEYS = new Set();

/* -------------------------------- Мелочи UI -------------------------------- */

/** Кнопка панели инструментов. compact — только значок, подпись во всплывающей подсказке. */
function ToolButton({ active, icon: Icon, label, compact = false, ...rest }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm transition-colors disabled:pointer-events-none disabled:opacity-35 ${
        active ? 'bg-raised text-white' : 'text-mute hover:bg-raised/60 hover:text-white'
      }`}
      {...rest}
    >
      <Icon size={17} aria-hidden />
      {!compact && <span className="hidden lg:inline">{label}</span>}
    </button>
  );
}

const Divider = () => <span className="mx-1 h-6 w-px shrink-0 bg-line" aria-hidden />;

const isTyping = (t) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.closest('.monaco-editor'));

const formatTime = (t) => `${t.toFixed(1)} с`;

const NO_POINTS = [];
const CUSTOM_CODE_KEY = 'fll-route-studio:custom-code';
const CUSTOM_CODE_EXAMPLE = `# Своя программа для Pybricks — запускается в симуляторе с физикой.
# Старт — точка старта выбранного заезда. print() появляется в консоли под столом.
from pybricks.hubs import PrimeHub
from pybricks.pupdevices import Motor, ColorSensor
from pybricks.parameters import Port, Direction
from pybricks.robotics import DriveBase
from pybricks.tools import wait

hub = PrimeHub()
left = Motor(Port.A, Direction.COUNTERCLOCKWISE)
right = Motor(Port.B)
robot = DriveBase(left, right, 62.4, 112)
robot.use_gyro(True)

# насадка робота Альфа: стрела на порту C, боковой рычаг на порту D
arm = Motor(Port.C)
sweeper = Motor(Port.D)

robot.straight(300)
robot.turn(90)
print("курс", hub.imu.heading())
arm.run_angle(400, 70)
robot.straight(200)
sweeper.run_angle(500, 90)
arm.run_angle(400, -70)
`;

/* ---------------------------------- App ---------------------------------- */

/**
 * screen: 'training' — планировщик, код, физика; 'robogame' — арена с трибунами и экраном,
 * матч целиком. garageFile / garageName — робот, выбранный в гараже; onMenu — в главное меню.
 */
export default function App({ screen = 'training', garageFile = null, garageName = '', team = 'Команда', onMenu }) {
  const initial = useMemo(loadProject, []);
  const robogame = screen === 'robogame';

  const [tab, setTab] = useState('route');
  const [mapId, setMapId] = useState(initial.mapId);
  const [customMap, setCustomMap] = useState(null); // { name, url }
  const [mapError, setMapError] = useState(null);

  const [robot, setRobot] = useState(initial.robot);
  const [robotFile, setRobotFile] = useState(garageFile);
  // робот, выбранный в гараже, становится моделью и здесь
  useEffect(() => {
    if (garageFile) setRobotFile(garageFile);
  }, [garageFile]);
  const [libraryPath, setLibraryPath] = useState(initial.libraryPath ?? LDRAW_LIBRARY_PATH);
  const [modelStatus, setModelStatus] = useState({ state: 'idle' });

  const [settings, setSettings] = useState(initial.settings);
  const [score, setScore] = useState(initial.score);
  const [journal, setJournal] = useState(initial.journal);

  const { runs, commit, undo, redo, canUndo, canRedo } = useRunsHistory(initial.runs);
  const [activeRunId, setActiveRunId] = useState(initial.activeRunId);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedMission, setSelectedMission] = useState(null);

  const [mode, setMode] = useState('add');
  const [view, setView] = useState({ type: robogame ? 'arena' : 'perspective', nonce: 0 });
  const [follow, setFollow] = useState(false);
  // mode: 'static' — робот в выбранной точке; 'timeline' — момент времени прогона (идёт или на паузе)
  const [playback, setPlayback] = useState({ playing: false, rate: 1, nonce: 0, mode: 'static' });
  const [stepIndex, setStepIndex] = useState(-1);
  const [clockIdx, setClockIdx] = useState(0);

  // Физика: session — собранный мир (новый nonce — собрать заново), info — что происходит в нём
  const [physicsOn, setPhysicsOn] = useState(true); // физика — режим по умолчанию
  const [physicsScope, setPhysicsScope] = useState('run'); // 'run' — активный заезд, 'match' — все по порядку
  const [physicsSession, setPhysicsSession] = useState(null);
  const [physicsPlaying, setPhysicsPlaying] = useState(false);
  const [physicsInfo, setPhysicsInfo] = useState(null);
  const [physicsSeek, setPhysicsSeek] = useState(null);
  const playerRef = useRef(null);
  const physicsNonce = useRef(0);

  const [codeTarget, setCodeTarget] = useState(initial.codeTarget);
  const [codeScope, setCodeScope] = useState(initial.codeScope);
  const [codeView, setCodeView] = useState('python');
  const [notice, setNotice] = useState(null); // { text, tone }

  const cursorRef = useRef(null);
  const customMapUrl = useRef(null);
  const dragPending = useRef(false);
  const playTime = useRef(0);
  const sliderRef = useRef(null);
  const timeLabelRef = useRef(null);
  const timeUi = useMemo(() => ({ slider: sliderRef, label: timeLabelRef }), []);
  const attachmentRegistry = useRef([]);
  const debouncedLibraryPath = useDebouncedValue(libraryPath, 600);
  const hub = usePybricksHub();

  /* ---------- Производные данные ---------- */

  const activeRun = runs.find((r) => r.id === activeRunId) ?? runs[0];
  const waypoints = activeRun.waypoints;
  const map = MAPS.find((m) => m.id === mapId);
  const hasSeason = Boolean(map?.season);
  const lines = hasSeason ? MAT_LINES : EMPTY;

  const modelReady = modelStatus.state === 'ready' && Boolean(modelStatus.dimensions);
  const dimensions = modelReady ? modelStatus.dimensions : { length: robot.length, width: robot.width, height: robot.height };
  const footprint = useMemo(
    () => ({ length: dimensions.length, width: dimensions.width, offset: -robot.pivotOffset }),
    [dimensions.length, dimensions.width, robot.pivotOffset],
  );

  const plans = useMemo(() => {
    const env = { autoReverse: settings.autoReverse, footprint, lines };
    return Object.fromEntries(runs.map((r) => [r.id, buildPlan(r.waypoints, robot, env)]));
  }, [runs, robot, settings.autoReverse, footprint, lines]);
  const plan = plans[activeRun.id];
  const segments = useMemo(() => samplePath(plan), [plan]);
  const otherSegments = useMemo(
    () => (settings.showOtherRuns ? runs.filter((r) => r.id !== activeRun.id).flatMap((r) => samplePath(plans[r.id])) : EMPTY),
    [settings.showOtherRuns, runs, activeRun.id, plans],
  );
  // Время матча: все заезды и смены насадок между ними
  const matchTime = runs.reduce((sum, r, i) => sum + plans[r.id].totalTime + (i > 0 ? r.changeover : 0), 0);

  const spread = useMemo(
    () =>
      settings.spread
        ? simulateSpread(plan, robot, { footprint, lines, gyroSigma: settings.gyroSigma, distSigma: settings.distSigma })
        : EMPTY,
    [settings.spread, settings.gyroSigma, settings.distSigma, plan, robot, footprint, lines],
  );

  const parts = useMemo(() => (hasSeason ? placedParts(settings.docks) : EMPTY), [hasSeason, settings.docks]);
  const obstacles = useMemo(() => obstaclesFor(parts), [parts]);
  const spots = useMemo(() => scoreSpots(parts), [parts]);
  const issues = useMemo(
    () => analyzePlan(plan, footprint, robot, obstacles, { collisions: settings.collisions, slip: settings.slip }),
    [plan, footprint, robot, obstacles, settings.collisions, settings.slip],
  );

  // Автосчёт: когда каждый заезд дотягивается до меток очков
  const triggersByRun = useMemo(
    () => (settings.autoScore && hasSeason ? Object.fromEntries(runs.map((r) => [r.id, computeTriggers(plans[r.id], footprint, parts, spots)])) : {}),
    [settings.autoScore, hasSeason, runs, plans, footprint, parts, spots],
  );
  const activeTriggers = triggersByRun[activeRun.id] ?? EMPTY;
  const triggerTimes = useMemo(() => activeTriggers.map((t) => t.t), [activeTriggers]);
  const physicsTriggerList = physicsOn ? physicsInfo?.triggers ?? null : null;
  const simTriggers = useMemo(
    () =>
      physicsTriggerList
        ? physicsTriggerList.map((t) => ({ ...t, runId: 'physics', runName: 'физика' }))
        : runs.flatMap((r, i) => (triggersByRun[r.id] ?? EMPTY).map((t) => ({ ...t, runId: r.id, runName: `${i + 1}. ${r.name}` }))),
    [physicsTriggerList, runs, triggersByRun],
  );

  const codeRuns = useMemo(
    () => (codeScope === 'master' ? runs : [activeRun]).map((r) => ({ name: r.name, plan: plans[r.id], waypoints: r.waypoints })),
    [codeScope, runs, activeRun, plans],
  );
  // Свой код хранится в этом браузере — его можно править, открывать из файла и гонять в симуляторе
  const [customCode, setCustomCode] = useState(() => {
    try {
      return localStorage.getItem(CUSTOM_CODE_KEY) ?? CUSTOM_CODE_EXAMPLE;
    } catch {
      return CUSTOM_CODE_EXAMPLE;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_CODE_KEY, customCode);
    } catch {
      /* хранилище недоступно — код живёт до перезагрузки */
    }
  }, [customCode]);
  const [simStartRun, setSimStartRun] = useState(null);
  const code = useMemo(
    () =>
      codeScope === 'custom'
        ? customCode
        : generateCode(codeTarget, codeRuns, robot, { master: codeScope === 'master', title: codeScope === 'master' ? 'Мастер-программа' : activeRun.name }),
    [codeTarget, codeRuns, robot, codeScope, activeRun.name, customCode],
  );

  // Какие заезды нацелены на какую миссию (по меткам точек)
  const targets = useMemo(() => {
    const t = {};
    runs.forEach((r, i) =>
      r.waypoints.forEach((w) => {
        if (!w.mission) return;
        t[w.mission] = t[w.mission] ?? [];
        const label = `${i + 1}. ${r.name}`;
        if (!t[w.mission].includes(label)) t[w.mission].push(label);
      }),
    );
    return t;
  }, [runs]);

  const selectedIndex = waypoints.findIndex((w) => w.id === selectedId);
  const robotPose = plan.poses[selectedIndex] ?? plan.startPose ?? DEFAULT_START;
  const staticTime = selectedIndex >= 0 ? plan.waypointEnd[selectedIndex] ?? 0 : 0;
  const mapImageUrl = mapId === 'custom' ? customMap?.url ?? null : map?.textureUrl ?? null;

  // Что из автосчёта уже случилось к показанному моменту
  const shownTriggers = playback.mode === 'timeline' ? clockIdx : triggerTimes.filter((t) => t <= staticTime + 1e-9).length;
  const { doneKeys, lostKeys } = useMemo(() => {
    if (physicsTriggerList) {
      const done = new Set();
      const lost = new Set();
      physicsTriggerList.forEach((t) => (t.avoid ? lost : done).add(t.key));
      return { doneKeys: done, lostKeys: lost };
    }
    if (physicsOn || !activeTriggers.length) return { doneKeys: NO_KEYS, lostKeys: NO_KEYS };
    const done = new Set();
    const lost = new Set();
    activeTriggers.slice(0, shownTriggers).forEach((t) => (t.avoid ? lost : done).add(t.key));
    return { doneKeys: done, lostKeys: lost };
  }, [physicsTriggerList, physicsOn, activeTriggers, shownTriggers]);

  // В физике модели нужны всегда: из них строятся хитбоксы
  // на арене стол как на турнире: без подписей и точек начисления
  const display = useMemo(
    () => ({ showModels: settings.showModels || physicsOn, showLabels: settings.showLabels && !robogame, showPoints: settings.showPoints && !robogame }),
    [settings.showModels, physicsOn, settings.showLabels, settings.showPoints, robogame],
  );

  /* ---------- Автосохранение ---------- */

  const project = useMemo(
    () => ({
      mapId: mapId === 'custom' ? MAPS[0].id : mapId,
      robot,
      libraryPath,
      codeTarget,
      codeScope,
      settings,
      score,
      journal,
      activeRunIndex: runs.indexOf(activeRun),
      runs: runs.map((r) => ({ name: r.name, changeover: r.changeover, waypoints: r.waypoints.map(({ id, ...rest }) => rest) })),
    }),
    [mapId, robot, libraryPath, codeTarget, codeScope, settings, score, journal, runs, activeRun],
  );
  usePersist(project);

  useEffect(() => () => customMapUrl.current && URL.revokeObjectURL(customMapUrl.current), []);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(id);
  }, [notice]);

  const notify = useCallback((text, tone = 'info') => setNotice({ text, tone }), []);

  /* ---------- Прогон и ползунок времени ---------- */

  const showTime = (t) => {
    if (sliderRef.current) sliderRef.current.value = String(t);
    if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(t);
  };

  const stopPlayback = useCallback(() => {
    playTime.current = 0;
    if (sliderRef.current) sliderRef.current.value = '0';
    if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(0);
    setPlayback((p) => (p.playing || p.mode !== 'static' ? { ...p, playing: false, mode: 'static' } : p));
    setStepIndex(-1);
  }, []);

  const startPlayback = () => {
    if (plan.commands.length === 0) {
      notify('Поставьте хотя бы две точки, чтобы запустить прогон.');
      return;
    }
    const resume = playback.mode === 'timeline' && playTime.current < plan.totalTime - 1e-3;
    if (!resume) {
      playTime.current = 0;
      showTime(0);
      setStepIndex(-1);
    }
    setPlayback((p) => ({ ...p, playing: true, mode: 'timeline', nonce: resume ? p.nonce : p.nonce + 1 }));
  };

  const pausePlayback = () => setPlayback((p) => ({ ...p, playing: false }));

  /* ---------- Физика ---------- */

  const stopPhysics = useCallback(() => {
    setPhysicsSession(null);
    setPhysicsPlaying(false);
    setPhysicsInfo(null);
  }, []);

  /** Новый физический прогон: mode 'route' — заезды планировщика, 'code' — программа на Python. */
  const launchPhysics = (extra) => {
    stopPlayback();
    physicsNonce.current += 1;
    setPhysicsInfo(null);
    setPhysicsSeek(null);
    setPhysicsSession({
      nonce: physicsNonce.current,
      robot: { ...robot, ...dimensions },
      lines,
      parts: parts.map(({ key, model, x, y, rot, w, d, mission }) => ({ key, model, x, y, rot, w, d, mission })),
      spots: spots.map(({ key, partKey, mission, item, avoid }) => ({ key, partKey, mission, item, avoid })),
      runs: [],
      ...extra,
    });
    setPhysicsPlaying(true);
    setPhysicsOn(true);
  };

  const startPhysics = () => {
    if (physicsSession && physicsInfo) {
      // запись уже есть: досмотреть или посмотреть заново
      if (physicsInfo.finished) setPhysicsSeek({ t: 0 });
      setPhysicsPlaying(true);
      return;
    }
    const list = (physicsScope === 'match' ? runs : [activeRun])
      .map((r) => ({ id: r.id, name: r.name, plan: plans[r.id] }))
      .filter((r) => r.plan.commands.length > 0);
    if (!list.length) {
      notify('Поставьте хотя бы две точки, чтобы запустить прогон.');
      return;
    }
    launchPhysics({ mode: 'route', runs: list });
  };

  /** Код с вкладки «Код» (сгенерированный или свой) — в симулятор. Старт — точка старта заезда. */
  const runCodeInSim = (source, runIndex) => {
    const run = runs[runIndex] ?? activeRun;
    const startPose = plans[run.id]?.startPose ?? { x: run.waypoints[0]?.x ?? 200, y: run.waypoints[0]?.y ?? 150, heading: run.waypoints[0]?.angle ?? 90 };
    // мастер-программа ждёт кнопок: «нажимаем» стрелку до нужного заезда и старт
    const steps = runs.indexOf(run);
    // SPIKE 3: левая — следующий, правая — старт; Pybricks: → следующий, центр — старт
    const spike = /^\s*(import (runloop|motor_pair|motor)\b|from hub import)/m.test(source);
    const pressNext = spike ? 'left' : 'right';
    const pressStart = spike ? 'right' : 'center';
    const buttons = [
      ...Array.from({ length: Math.max(0, steps) }, (_, i) => ({ t: 400 + i * 400, name: pressNext, ms: 150 })),
      { t: 400 + Math.max(0, steps) * 400, name: pressStart, ms: 150 },
    ];
    launchPhysics({ mode: 'code', code: source, startPose, limitS: FLL_LIMITS.matchSeconds, buttons, mapImageUrl, matSize: MAT });
  };

  /* ---------- Робогейм: матч на арене ---------- */

  const [rgProgram, setRgProgram] = useState('match');
  const [countdown, setCountdown] = useState(null);
  const tvRef = useRef({});

  const startMatch = () => {
    if (rgProgram === 'code') {
      runCodeInSim(customCode, 0);
    } else {
      const list = runs.map((r) => ({ id: r.id, name: r.name, plan: plans[r.id] })).filter((r) => r.plan.commands.length > 0);
      if (list.length) launchPhysics({ mode: 'route', runs: list });
      else {
        // маршрутов ещё нет — играем своим кодом (по умолчанию пример для Альфы)
        notify('В планировщике нет заездов — запускаю программу с вкладки «Код».');
        setRgProgram('code');
        runCodeInSim(customCode, 0);
      }
    }
    // как на настоящем турнире: 3, 2, 1 — и пошёл таймер; физика тем временем уже считается
    setPhysicsPlaying(false);
    setCountdown(3);
  };

  useEffect(() => {
    if (!countdown) return undefined;
    const id = setTimeout(() => {
      if (countdown > 1) setCountdown(countdown - 1);
      else {
        setCountdown(null);
        setPhysicsPlaying(true);
      }
    }, 1000);
    return () => clearTimeout(id);
  }, [countdown]);

  const togglePhysics = () => {
    stopPlayback();
    stopPhysics();
    setPhysicsOn((on) => !on);
  };

  // Маршрут или робот изменились — собранный мир устарел
  const sessionRef = useRef(null);
  sessionRef.current = physicsSession;
  useEffect(() => {
    if (sessionRef.current) stopPhysics();
  }, [plans, robot, parts, robotFile, stopPhysics]);

  const physicsProps = useMemo(
    () =>
      physicsOn
        ? {
            session: physicsSession,
            playing: physicsPlaying,
            seek: physicsSeek,
            playerRef,
            onUpdate: setPhysicsInfo,
            onError: (text) => {
              setNotice({ text, tone: 'error' });
              setPhysicsSession(null);
              setPhysicsPlaying(false);
            },
          }
        : null,
    [physicsOn, physicsSession, physicsPlaying, physicsSeek],
  );

  const scrub = (t) => {
    playTime.current = t;
    showTime(t);
    setPlayback((p) => (p.playing || p.mode !== 'timeline' ? { ...p, playing: false, mode: 'timeline' } : p));
  };

  const handlePlaybackEnd = () => {
    setPlayback((p) => ({ ...p, playing: false, mode: 'static' }));
    setStepIndex(-1);
    showTime(plan.totalTime);
    setSelectedId(waypoints[waypoints.length - 1]?.id ?? null); // робот остаётся в конце маршрута
  };

  /* ---------- Точки маршрута ---------- */

  const runId = activeRun.id;
  const editWaypoints = useCallback(
    (updater, options) => {
      stopPlayback();
      commit(
        (prev) =>
          prev.map((r) => (r.id === runId ? { ...r, waypoints: typeof updater === 'function' ? updater(r.waypoints) : updater } : r)),
        options,
      );
    },
    [commit, runId, stopPlayback],
  );

  const place = useCallback((p) => (settings.wallSnap ? snapToWalls(p, footprint) : p), [settings.wallSnap, footprint]);

  const addWaypoint = (p) => {
    const { x, y } = place(p);
    const wp = createWaypoint(x, y, { speed: robot.defaultSpeed, angle: waypoints.length === 0 ? 90 : null });
    editWaypoints((list) => {
      const at = list.findIndex((w) => w.id === selectedId);
      if (at < 0) return [...list, wp]; // новая точка встаёт после выбранной, иначе в конец
      return [...list.slice(0, at + 1), wp, ...list.slice(at + 1)];
    });
    setSelectedId(wp.id);
  };

  const updateWaypoint = useCallback(
    (id, patch) =>
      editWaypoints((list) => list.map((w) => (w.id === id ? { ...w, ...patch } : w)), { coalesce: `${id}:${Object.keys(patch).join()}` }),
    [editWaypoints],
  );

  // Перетаскивание: первое смещение пишется в историю, остальные — нет
  const moveWaypointTo = useCallback(
    (id, p) => {
      const { x, y } = place(p);
      const record = dragPending.current;
      dragPending.current = false;
      editWaypoints((list) => list.map((w) => (w.id === id ? { ...w, x, y } : w)), { record });
    },
    [editWaypoints, place],
  );

  const removeWaypoint = useCallback(
    (id) => {
      editWaypoints((list) => {
        const index = list.findIndex((w) => w.id === id);
        if (index < 0) return list;
        const next = list.filter((w) => w.id !== id);
        // Новая стартовая точка получает курс, с которым робот в неё приезжал
        if (index === 0 && next[0] && next[0].angle == null) next[0] = { ...next[0], angle: Math.round(plan.poses[1]?.heading ?? 90) };
        return next;
      });
      setSelectedId((sel) => (sel === id ? null : sel));
    },
    [editWaypoints, plan],
  );

  const reorderWaypoint = (id, dir) =>
    editWaypoints((list) => {
      const i = list.findIndex((w) => w.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const clearRoute = () => {
    if (!window.confirm(`Удалить все точки заезда «${activeRun.name}»?`)) return;
    editWaypoints([]);
    setSelectedId(null);
  };

  /* ---------- Заезды ---------- */

  const selectRun = (id) => {
    stopPlayback();
    setActiveRunId(id);
    setSelectedId(null);
  };

  const addRunAndSelect = (run) => {
    commit((prev) => [...prev, run]);
    selectRun(run.id);
  };

  const addRun = () => addRunAndSelect(createRun(`Заезд ${runs.length + 1}`));

  const duplicateRun = () => addRunAndSelect(createRun(`${activeRun.name} (копия)`, sanitizeWaypoints(waypoints), activeRun.changeover));

  // Зеркально относительно середины мата: из левой зоны запуска в правую и обратно
  const mirrorRun = () => {
    const mirrored = waypoints.map((w) => ({
      ...w,
      x: Math.round(MAT.width - w.x),
      angle: w.angle == null ? null : Math.round(normalizeAngle(180 - w.angle)),
    }));
    addRunAndSelect(createRun(`${activeRun.name} (зеркально)`, sanitizeWaypoints(mirrored), activeRun.changeover));
    notify('Создана зеркальная копия заезда. Действия насадок перенесены без изменений — проверьте направления.');
  };

  const deleteRun = () => {
    if (runs.length < 2 || !window.confirm(`Удалить заезд «${activeRun.name}»?`)) return;
    const index = runs.indexOf(activeRun);
    const next = runs.filter((r) => r.id !== activeRun.id);
    commit(next);
    selectRun(next[Math.max(0, index - 1)].id);
  };

  const renameRun = (name) => commit((prev) => prev.map((r) => (r.id === runId ? { ...r, name } : r)), { coalesce: `name:${runId}` });

  const moveRun = (id, dir) =>
    commit((prev) => {
      const i = prev.findIndex((r) => r.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const setChangeover = (id, changeover) =>
    commit((prev) => prev.map((r) => (r.id === id ? { ...r, changeover } : r)), { coalesce: `changeover:${id}` });

  /* ---------- Журнал тренировок ---------- */

  const addAttempt = (runName, results) => {
    setJournal((j) => [...j, createJournalEntry(runName, results)]);
    notify('Попытка записана');
  };
  const removeAttempt = (id) => setJournal((j) => j.filter((e) => e.id !== id));
  const clearJournal = () => {
    if (window.confirm('Очистить журнал тренировок?')) setJournal([]);
  };

  /* ---------- Файлы ---------- */

  const exportRun = () => {
    const data = {
      format: 'fll-route-studio',
      version: 3,
      routeName: activeRun.name,
      changeover: activeRun.changeover,
      field: { mat: MAT, table: TABLE, origin: 'левый ближний угол мата' },
      robot,
      waypoints: waypoints.map(({ id, ...rest }) => rest),
    };
    downloadText(`${safeFileName(activeRun.name)}.json`, JSON.stringify(data, null, 2), 'application/json');
  };

  const importRunData = (data, fallbackName) => {
    const list = sanitizeWaypoints(data.waypoints);
    addRunAndSelect(createRun(typeof data.routeName === 'string' ? data.routeName : fallbackName, list, data.changeover));
    notify(`Загружено: ${list.length} ${pluralPoints(list.length)}`);
  };

  const importRun = async (file) => {
    try {
      importRunData(JSON.parse(await file.text()), file.name.replace(/\.json$/i, ''));
    } catch (error) {
      notify(`Не удалось открыть файл: ${error.message}`, 'error');
    }
  };

  const exportProject = () => {
    const date = new Date().toISOString().slice(0, 10);
    downloadText(`fll-project-${date}.json`, JSON.stringify({ format: PROJECT_FORMAT, ...project }, null, 2), 'application/json');
  };

  // Файл проекта заменяет всё; файл заезда добавляется новым заездом
  const openFile = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      if (Array.isArray(data.runs)) {
        if (!window.confirm('Открыть проект? Текущие заезды, настройки, счёт и журнал будут заменены.')) return;
        const p = projectFromData(data);
        stopPlayback();
        setMapId(p.mapId);
        setRobot(p.robot);
        if (p.libraryPath) setLibraryPath(p.libraryPath);
        setCodeTarget(p.codeTarget);
        setCodeScope(p.codeScope);
        setSettings(p.settings);
        setScore(p.score);
        setJournal(p.journal);
        commit(p.runs);
        setActiveRunId(p.activeRunId);
        setSelectedId(null);
        notify(`Проект открыт: ${p.runs.length} ${plural(p.runs.length, 'заезд', 'заезда', 'заездов')}`);
      } else if (Array.isArray(data.waypoints)) {
        importRunData(data, file.name.replace(/\.json$/i, ''));
      } else {
        throw new Error('это не проект и не заезд FIRST ROUTE');
      }
    } catch (error) {
      notify(`Не удалось открыть файл: ${error.message}`, 'error');
    }
  };

  /* ---------- Карта, модель, настройки ---------- */

  const changeMap = (id) => {
    setMapId(id);
    setMapError(null);
  };

  const loadCustomMap = (file) => {
    if (customMapUrl.current) URL.revokeObjectURL(customMapUrl.current);
    const url = URL.createObjectURL(file);
    customMapUrl.current = url;
    setCustomMap({ name: file.name, url });
    changeMap('custom');
  };

  const clearCustomMap = () => {
    if (customMapUrl.current) URL.revokeObjectURL(customMapUrl.current);
    customMapUrl.current = null;
    setCustomMap(null);
    if (mapId === 'custom') changeMap(MAPS[0].id);
  };

  const changeRobot = (patch) => {
    stopPlayback();
    setRobot((r) => ({ ...r, ...patch }));
  };

  const changeSettings = (patch) => setSettings((s) => ({ ...s, ...patch }));

  const loadRobotFile = (file) => {
    setRobotFile(file);
    setModelStatus({ state: 'loading', message: `Читаю ${file.name}…` });
  };

  const clearRobotFile = () => {
    setRobotFile(null);
    setModelStatus({ state: 'idle' });
  };

  /* ---------- Код ---------- */

  const codeName = codeScope === 'master' ? 'master' : safeFileName(activeRun.name);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notify('Код скопирован');
    } catch {
      notify('Не удалось скопировать — выделите текст в редакторе вручную.', 'error');
    }
  };

  const downloadCode = () => downloadText(`${codeName}_${codeTarget}.py`, code, 'text/x-python');

  const downloadLlsp3 = async () => {
    try {
      downloadBlob(`${codeName}.llsp3`, await buildLlsp3(code, codeScope === 'master' ? 'Мастер-программа' : activeRun.name));
    } catch (error) {
      notify(`Не удалось собрать .llsp3: ${error.message}`, 'error');
    }
  };

  /* ---------- Клавиатура ---------- */

  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        stopPlayback();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        stopPlayback();
        redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        removeWaypoint(selectedId);
      } else if (e.key === 'Escape') {
        setSelectedId(null);
        setSelectedMission(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, removeWaypoint, undo, redo, stopPlayback]);

  /* ---------- Разметка ---------- */

  const n = waypoints.length;
  const live = playback.mode === 'timeline';
  const currentCommand = live ? describeCommand(plan.commands[stepIndex]) : '';
  const warnCount = issues.filter((i) => i.level === 'warn').length;

  const robotNode = (
    <>
      <LDrawLoaderComponent
        file={robotFile}
        libraryPath={debouncedLibraryPath}
        yawOffsetDeg={robot.modelYaw}
        pivotOffset={robot.pivotOffset}
        attachments={robot.attachments}
        attachmentRegistry={attachmentRegistry}
        onStatus={setModelStatus}
      />
      {!modelReady && <AlphaRobot robot={robot} attachmentRegistry={attachmentRegistry} />}
    </>
  );

  const extras = hasSeason ? (
    <MissionLayer
      parts={parts}
      docks={settings.docks}
      settings={display}
      interactive={mode === 'select'}
      selectedMission={selectedMission}
      onSelectMission={setSelectedMission}
      doneKeys={doneKeys}
      lostKeys={lostKeys}
      physics={physicsOn}
    />
  ) : null;

  const physicsLive = physicsOn && Boolean(physicsSession);
  const physicsScore = physicsTriggerList ? computeScore(applyTriggers(defaultScoreState(), physicsTriggerList), settings.docks) : null;
  const physicsPoints = physicsScore?.total ?? null;
  const matchPhase = countdown ? 'countdown' : !physicsLive ? 'ready' : physicsInfo?.finished ? 'end' : 'run';
  const breakdown = robogame
    ? SCORING.filter((sec) => physicsScore?.bySection[sec.id] > 0).map((sec) => ({
        id: sec.id,
        name: missionById[sec.id]?.ru ?? sec.title ?? sec.id,
        en: missionById[sec.id]?.name ?? sec.title ?? sec.id,
        points: physicsScore.bySection[sec.id],
      }))
    : NO_POINTS;
  tvRef.current = {
    team,
    robot: garageName,
    countdown,
    remaining: FLL_LIMITS.matchSeconds - (physicsInfo?.time ?? 0),
    total: FLL_LIMITS.matchSeconds,
    score: physicsPoints ?? 0,
    status: matchPhase,
    missions: breakdown,
  };

  return (
    <div className="flex h-full flex-col-reverse overflow-hidden md:flex-row">
      {/* ------------------------- Боковая панель ------------------------- */}
      {!robogame && (
      <aside
        className={`flex h-[55%] w-full shrink-0 flex-col border-t border-line bg-panel md:h-full md:border-r md:border-t-0 ${
          tab === 'code' ? 'md:w-[560px]' : 'md:w-[400px]'
        }`}
      >
        <header className="flex items-center gap-2.5 px-4 pb-3 pt-4">
          {onMenu && <Button variant="icon" icon={ArrowLeft} aria-label="Главное меню" title="Главное меню" onClick={onMenu} />}
          <LogoMark size={32} />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-base uppercase leading-tight tracking-wide text-white">FIRST ROUTE · тренировка</h1>
            <p className="truncate text-xs text-mute">
              {map?.name ?? 'Своё изображение'} · {activeRun.name || 'Без названия'}
            </p>
          </div>
          <FullscreenButton className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-mute hover:bg-white/10 hover:text-white" />
          <Button variant="icon" icon={Download} aria-label="Сохранить проект" title="Сохранить проект целиком" onClick={exportProject} />
          <FileButton
            variant="icon"
            icon={FolderOpen}
            accept=".json,application/json"
            onFile={openFile}
            aria-label="Открыть проект или заезд"
            title="Открыть проект или заезд (.json)"
          />
        </header>

        <nav className="grid grid-cols-6 border-b border-line px-1" role="tablist">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-1 border-b-2 px-0.5 pb-2 pt-1.5 text-xs font-medium transition-colors ${
                tab === id ? 'border-azure text-white' : 'border-transparent text-mute hover:text-white'
              }`}
            >
              <Icon size={18} aria-hidden />
              {label}
            </button>
          ))}
        </nav>

        {tab === 'code' ? (
          <div className="min-h-0 flex-1">
            <CodePanel
              target={codeTarget}
              onTargetChange={setCodeTarget}
              scope={codeScope}
              onScopeChange={setCodeScope}
              runsCount={runs.length}
              view={codeView}
              onViewChange={setCodeView}
              code={code}
              runs={codeRuns}
              onCopy={copyCode}
              onDownload={downloadCode}
              onDownloadLlsp3={downloadLlsp3}
              hub={hub}
              onCodeChange={setCustomCode}
              onOpenFile={(file) => file.text().then(setCustomCode)}
              onRunInSim={() => runCodeInSim(code, simStartRun ?? runs.indexOf(activeRun))}
              runNames={runs.map((r) => r.name)}
              startRun={simStartRun ?? runs.indexOf(activeRun)}
              onStartRunChange={setSimStartRun}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === 'field' && (
              <FieldPanel
                mapId={mapId}
                onMapChange={changeMap}
                customMap={customMap}
                onCustomMap={loadCustomMap}
                onClearCustomMap={clearCustomMap}
                mapError={mapError}
                settings={settings}
                onSettingsChange={changeSettings}
                hasSeason={hasSeason}
              />
            )}
            {tab === 'robot' && (
              <RobotPanel
                robot={robot}
                onRobotChange={changeRobot}
                robotFile={robotFile}
                onRobotFile={loadRobotFile}
                onClearRobotFile={clearRobotFile}
                modelStatus={modelStatus}
                dimensions={dimensions}
                libraryPath={libraryPath}
                onLibraryPathChange={setLibraryPath}
                codeTarget={codeTarget}
                onCodeTargetChange={setCodeTarget}
              />
            )}
            {tab === 'route' && (
              <RoutePanel
                runs={runs}
                activeRunId={activeRun.id}
                onSelectRun={selectRun}
                onAddRun={addRun}
                onDuplicateRun={duplicateRun}
                onMirrorRun={mirrorRun}
                onDeleteRun={deleteRun}
                onRenameRun={renameRun}
                waypoints={waypoints}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onUpdate={updateWaypoint}
                onRemove={removeWaypoint}
                onMove={reorderWaypoint}
                plan={plan}
                spread={spread}
                robot={robot}
                issues={issues}
                settings={settings}
                onSettingsChange={changeSettings}
                hasSeason={hasSeason}
                onExport={exportRun}
                onImport={importRun}
                onClear={clearRoute}
              />
            )}
            {tab === 'match' && (
              <MatchPanel
                runs={runs}
                plans={plans}
                activeRunId={activeRun.id}
                onSelectRun={selectRun}
                onMoveRun={moveRun}
                onChangeover={setChangeover}
                footprint={footprint}
                journal={journal}
                onAddAttempt={addAttempt}
                onRemoveAttempt={removeAttempt}
                onClearJournal={clearJournal}
              />
            )}
            {tab === 'score' && (
              <ScorePanel
                state={score}
                onChange={(key, value) => setScore((s) => ({ ...s, [key]: value }))}
                onReset={() => setScore(defaultScoreState())}
                docks={settings.docks}
                targets={targets}
                selectedMission={selectedMission}
                onSelectMission={setSelectedMission}
                simTriggers={simTriggers}
                physics={physicsOn}
                autoScore={settings.autoScore}
                onAutoScoreChange={(autoScore) => changeSettings({ autoScore })}
                onApplySim={() => {
                  setScore((s) => applyTriggers(s, simTriggers));
                  notify('Результат симуляции перенесён в счёт');
                }}
              />
            )}
          </div>
        )}
      </aside>
      )}

      {/* ---------------------------- 3D-сцена ---------------------------- */}
      <main className="relative min-h-0 flex-1 bg-[#0b0f12]">
        {!robogame && <PhotoBackdrop photo="banner" dim={0.32} blur={7} position="center 30%" />}
        <FllMapScene
          extras={extras}
          mapImageUrl={mapImageUrl}
          onMapError={setMapError}
          waypoints={robogame ? NO_POINTS : waypoints}
          plan={plan}
          segments={robogame ? NO_POINTS : segments}
          otherSegments={robogame ? NO_POINTS : otherSegments}
          issues={robogame ? NO_POINTS : issues}
          spread={robogame ? NO_POINTS : spread}
          selectedId={selectedId}
          mode={mode}
          onAddWaypoint={addWaypoint}
          onSelectWaypoint={setSelectedId}
          onMoveWaypoint={moveWaypointTo}
          onDragStart={() => {
            dragPending.current = true;
          }}
          robotPose={robotPose}
          robotFootprint={footprint}
          playback={playback}
          timeRef={playTime}
          timeUi={timeUi}
          staticTime={staticTime}
          triggerTimes={triggerTimes}
          onTriggerIndex={setClockIdx}
          attachmentRegistry={attachmentRegistry}
          onPlaybackStep={setStepIndex}
          onPlaybackEnd={handlePlaybackEnd}
          view={view}
          follow={follow}
          cursorRef={cursorRef}
          physics={physicsProps}
          arena={robogame}
          tvRef={tvRef}
        >
          {robotNode}
        </FllMapScene>

        {robogame && (
          <RobogameHud
            robotName={garageName || robotFile?.name}
            robotHeight={robot.height}
            team={team}
            program={rgProgram}
            onProgramChange={setRgProgram}
            phase={matchPhase}
            countdown={countdown}
            remaining={tvRef.current.remaining}
            total={FLL_LIMITS.matchSeconds}
            score={physicsPoints ?? 0}
            breakdown={breakdown}
            endTime={physicsInfo?.time ?? 0}
            onStart={startMatch}
            onStop={() => {
              setCountdown(null);
              stopPhysics();
            }}
            onReplay={() => {
              setPhysicsSeek({ t: 0 });
              setPhysicsPlaying(true);
            }}
            onMenu={onMenu}
            view={view.type}
            onView={(type) => setView((v) => ({ type, nonce: v.nonce + 1 }))}
            follow={follow}
            onFollow={() => setFollow((f) => !f)}
          />
        )}

        {/* Панель инструментов */}
        {!robogame && (
        <div className="absolute left-1/2 top-3 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center rounded-lg border border-line bg-panel/95 p-1 shadow-lg backdrop-blur">
          <ToolButton active={mode === 'add'} icon={Plus} label="Точки" onClick={() => setMode('add')} />
          <ToolButton active={mode === 'select'} icon={MousePointer2} label="Выбор" onClick={() => setMode('select')} />
          <ToolButton active={mode === 'measure'} icon={Ruler} label="Линейка" onClick={() => setMode('measure')} />
          <Divider />
          <ToolButton compact icon={Undo2} label="Отменить (Ctrl+Z)" disabled={!canUndo} onClick={() => (stopPlayback(), undo())} />
          <ToolButton compact icon={Redo2} label="Повторить (Ctrl+Y)" disabled={!canRedo} onClick={() => (stopPlayback(), redo())} />
          <Divider />
          <ToolButton
            compact
            icon={view.type === 'top' ? LayoutGrid : Box}
            label="Вернуть камеру"
            onClick={() => setView((v) => ({ ...v, nonce: v.nonce + 1 }))}
          />
          <select
            aria-label="Вид камеры"
            title="Вид камеры"
            className="h-9 rounded-md bg-transparent px-1.5 text-sm text-mute hover:text-white focus:outline-none"
            value={view.type}
            onChange={(e) => setView((v) => ({ type: e.target.value, nonce: v.nonce + 1 }))}
          >
            {VIEWS.map((v) => (
              <option key={v.id} value={v.id} className="bg-panel">
                {v.label}
              </option>
            ))}
          </select>
          <ToolButton compact active={follow} icon={Crosshair} label="Следить за роботом" onClick={() => setFollow((f) => !f)} />
          <Divider />
          <ToolButton active={physicsOn} icon={Atom} label="Физика" onClick={togglePhysics} />
          {physicsOn && (
            <select
              aria-label="Что прогонять в физике"
              title="Активный заезд или весь матч: заезды по порядку, модели не сбрасываются между ними"
              className="h-9 rounded-md bg-transparent px-1.5 text-sm text-mute hover:text-white focus:outline-none"
              value={physicsScope}
              onChange={(e) => {
                stopPhysics();
                setPhysicsScope(e.target.value);
              }}
            >
              <option value="run" className="bg-panel">
                Заезд
              </option>
              <option value="match" className="bg-panel">
                Матч
              </option>
            </select>
          )}
          {physicsOn ? (
            physicsPlaying && physicsInfo && !physicsInfo.finished ? (
              <ToolButton active icon={Pause} label="Пауза" onClick={() => setPhysicsPlaying(false)} />
            ) : (
              <ToolButton active={false} icon={Play} label={physicsLive && physicsInfo && !physicsInfo.finished ? 'Дальше' : 'Прогон'} onClick={startPhysics} />
            )
          ) : playback.playing ? (
            <ToolButton active icon={Pause} label="Пауза" onClick={pausePlayback} />
          ) : (
            <ToolButton active={false} icon={Play} label={live ? 'Дальше' : 'Прогон'} onClick={startPlayback} />
          )}
          <ToolButton
            compact
            icon={Square}
            label={physicsOn ? 'Стоп: вернуть модели и робота' : 'Стоп'}
            disabled={physicsOn ? !physicsLive : !live}
            onClick={physicsOn ? stopPhysics : stopPlayback}
          />
          <select
            aria-label="Скорость прогона"
            title="Скорость прогона"
            className="h-9 rounded-md bg-transparent px-1.5 text-sm text-mute hover:text-white focus:outline-none"
            value={playback.rate}
            onChange={(e) => setPlayback((p) => ({ ...p, rate: Number(e.target.value) }))}
          >
            {RATES.map((r) => (
              <option key={r} value={r} className="bg-panel">
                {r}×
              </option>
            ))}
          </select>
        </div>
        )}

        {selectedMission && !robogame && (
          <MissionCard
            missionId={selectedMission}
            docks={settings.docks}
            runs={targets[selectedMission] ?? []}
            onClose={() => setSelectedMission(null)}
            onOpenScore={() => setTab('score')}
          />
        )}

        <div className="pointer-events-none absolute inset-x-3 bottom-3 space-y-2">
          {/* Физика: что делает робот, перемотка записи, консоль программы */}
          {physicsOn && !robogame && (
            <PhysicsBar
              session={physicsLive ? physicsSession : null}
              info={physicsInfo}
              playing={physicsPlaying}
              points={physicsPoints}
              onPlayToggle={() => (physicsPlaying && !physicsInfo?.finished ? setPhysicsPlaying(false) : startPhysics())}
              onSeek={(t) => setPhysicsSeek({ t })}
            />
          )}

          {/* Ползунок времени прогона */}
          {!physicsOn && plan.commands.length > 0 && (
            <div className="pointer-events-auto mx-auto flex max-w-xl items-center gap-2 rounded-lg border border-line bg-panel/95 px-2 py-1.5 shadow-lg backdrop-blur">
              <Button
                variant="icon"
                icon={playback.playing ? Pause : Play}
                aria-label={playback.playing ? 'Пауза' : 'Прогон'}
                onClick={playback.playing ? pausePlayback : startPlayback}
              />
              <input
                ref={sliderRef}
                type="range"
                min={0}
                max={plan.totalTime}
                step={0.01}
                defaultValue={0}
                aria-label="Время прогона"
                className="h-1.5 flex-1 cursor-pointer accent-azure"
                onChange={(e) => scrub(Number(e.target.value))}
              />
              <span className="w-28 shrink-0 text-right text-xs tabular-nums text-mute">
                <span ref={timeLabelRef} className="text-white">
                  {formatTime(0)}
                </span>{' '}
                / {formatTime(plan.totalTime)}
              </span>
            </div>
          )}

          {/* Строка состояния */}
          <div className={`${robogame ? 'hidden' : 'flex'} flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-mute`}>
            <span ref={cursorRef} className="min-w-[150px] text-white" />
            <span>
              {n} {pluralPoints(n)}
            </span>
            <span>{(plan.totalDistance / 1000).toFixed(2)} м</span>
            <span>≈ {plan.totalTime.toFixed(1)} с</span>
            <span className={matchTime > FLL_LIMITS.matchSeconds ? 'text-magenta' : ''}>
              матч ≈ {Math.round(matchTime)} из {FLL_LIMITS.matchSeconds} с
            </span>
            {warnCount > 0 && <span className="text-magenta">замечаний: {warnCount}</span>}
            {mode === 'measure' && <span className="text-hubyellow">линейка: два клика по столу, Esc — сброс</span>}
            {currentCommand && <span className="font-semibold text-azure">{currentCommand}</span>}
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className={`absolute left-3 top-16 max-w-sm rounded-md px-3 py-2 text-sm shadow-lg ${
              notice.tone === 'error' ? 'bg-magenta text-white' : 'bg-raised text-white'
            }`}
          >
            {notice.text}
          </div>
        )}
      </main>
    </div>
  );
}

/** Значение, которое обновляется только после паузы во вводе. */
function useDebouncedValue(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
