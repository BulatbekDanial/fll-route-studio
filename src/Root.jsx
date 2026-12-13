/**
 * Корень программы: главное меню, гараж, Робогейм и тренировка. Робот, выбранный в гараже,
 * передаётся в тренировку и Робогейм.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Garage from './components/screens/Garage.jsx';
import MainMenu from './components/screens/MainMenu.jsx';
import { LDRAW_LIBRARY_PATH } from './config/fieldConfig.js';
import { DEFAULT_ROBOT_NAME, loadDefaultRobotFile } from './config/defaultRobot.js';
import { toggleFullscreen } from './lib/fullscreen.js';
import { useSettings } from './state/settingsStore.js';
import { onStudioChanged } from './lib/studio.js';
import { getActiveId, listRobots, robotFile, saveRobot, setActiveId } from './state/garageStore.js';

const TEAM_KEY = 'fll-route-studio:team';

export default function Root() {
  const [screen, setScreen] = useState('menu');
  const [robots, setRobots] = useState([]);
  const [activeId, setActive] = useState(getActiveId);
  const [team, setTeam] = useState(() => {
    try {
      return localStorage.getItem(TEAM_KEY) ?? 'EightTeens';
    } catch {
      return 'EightTeens';
    }
  });
  const changeTeam = (name) => {
    setTeam(name);
    try {
      localStorage.setItem(TEAM_KEY, name);
    } catch {
      /* без хранилища имя живёт до закрытия */
    }
  };

  // робот по умолчанию — файл .io рядом с программой
  const [defaultFile, setDefaultFile] = useState(null);
  useEffect(() => {
    loadDefaultRobotFile()
      .then(setDefaultFile)
      .catch(() => setDefaultFile(null));
  }, []);

  // размытие под панелями — только на высоком и ультра
  const { quality } = useSettings();
  useEffect(() => {
    document.documentElement.classList.toggle('no-blur', quality === 'low' || quality === 'medium');
  }, [quality]);

  // F11 в браузере — свой полноэкранный режим (в программе для компьютера его ловит окно)
  useEffect(() => {
    if (window.fllDesktop) return undefined;
    const onKey = (e) => {
      if (e.key !== 'F11') return;
      e.preventDefault();
      toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // BrickLink Studio сохранил робота — новая версия файла сразу в гараже и в игре
  useEffect(
    () =>
      onStudioChanged(({ id, bytes }) => {
        setRobots((list) =>
          list.map((r) => {
            if (r.id !== id) return r;
            const next = { ...r, file: new Blob([bytes]), analysis: null, ai: null, updatedAt: Date.now() };
            saveRobot(next).catch(() => {});
            return next;
          }),
        );
      }),
    [],
  );

  useEffect(() => {
    listRobots()
      .then(setRobots)
      .catch(() => setRobots([]));
  }, []);

  /** Изменения робота в гараже: сохранить, добавить (fresh) или убрать (removed) из списка. */
  const changeRobot = useCallback((robot, fresh = false, removed = false) => {
    setRobots((list) => (removed ? list.filter((r) => r.id !== robot.id) : fresh ? [robot, ...list] : list.map((r) => (r.id === robot.id ? robot : r))));
    if (!fresh && !removed) saveRobot(robot).catch(() => {});
    if (removed) setActive((id) => (id === robot.id ? (setActiveId(null), null) : id));
  }, []);

  const activate = useCallback((id) => {
    setActiveId(id);
    setActive(id);
  }, []);

  const active = robots.find((r) => r.id === activeId) ?? null;
  const garageFile = useMemo(() => robotFile(active), [active?.id, active?.file]);
  const activeFile = garageFile ?? defaultFile;
  const toMenu = () => setScreen('menu');

  const guard = (node) => (
    <ErrorBoundary key={screen} onMenu={screen === 'menu' ? null : toMenu}>
      {node}
    </ErrorBoundary>
  );

  if (screen === 'garage') {
    return guard(
      <Garage
        robots={robots}
        activeId={activeId}
        libraryPath={LDRAW_LIBRARY_PATH}
        defaultFile={defaultFile}
        onChange={changeRobot}
        onActivate={activate}
        onPlay={(id, target) => {
          activate(id);
          setScreen(target);
        }}
        onMenu={toMenu}
      />,
    );
  }
  if (screen === 'training' || screen === 'robogame') {
    return guard(<App key={screen} screen={screen} garageFile={activeFile} garageName={active?.name || DEFAULT_ROBOT_NAME} team={team || 'Команда'} onMenu={toMenu} />);
  }
  return guard(<MainMenu activeRobot={active} activeFile={activeFile} libraryPath={LDRAW_LIBRARY_PATH} team={team} onTeam={changeTeam} onOpen={setScreen} robotsCount={robots.length} />);
}
