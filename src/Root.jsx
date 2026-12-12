/**
 * Корень программы: главное меню, гараж, Робогейм и тренировка. Робот, выбранный в гараже,
 * передаётся в тренировку и Робогейм.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import App from './App.jsx';
import Garage from './components/screens/Garage.jsx';
import MainMenu from './components/screens/MainMenu.jsx';
import { LDRAW_LIBRARY_PATH } from './config/fieldConfig.js';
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
  const activeFile = useMemo(() => robotFile(active), [active?.id, active?.file]);
  const toMenu = () => setScreen('menu');

  if (screen === 'garage') {
    return (
      <Garage
        robots={robots}
        activeId={activeId}
        libraryPath={LDRAW_LIBRARY_PATH}
        onChange={changeRobot}
        onActivate={activate}
        onPlay={(id, target) => {
          activate(id);
          setScreen(target);
        }}
        onMenu={toMenu}
      />
    );
  }
  if (screen === 'training' || screen === 'robogame') {
    return <App key={screen} screen={screen} garageFile={activeFile} garageName={active?.name || 'Альфа'} team={team || 'Команда'} onMenu={toMenu} />;
  }
  return <MainMenu activeRobot={active} activeFile={activeFile} libraryPath={LDRAW_LIBRARY_PATH} team={team} onTeam={changeTeam} onOpen={setScreen} robotsCount={robots.length} />;
}
