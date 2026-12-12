/**
 * Состояние проекта: заезды (маршруты) с историей отмены и автосохранение в localStorage.
 * Остальные настройки App хранит сам и передаёт сюда только для сохранения.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { MAPS } from '../config/fieldConfig.js';
import { defaultScoreState } from '../lib/scoring.js';
import { createRun, sanitizeJournal, sanitizeRobot, sanitizeRuns, sanitizeSettings, sanitizeWaypoints } from '../lib/sanitize.js';

const STORAGE_KEY = 'fll-route-studio:v2';
const LEGACY_KEY = 'fll-route-studio:v1';

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export const PROJECT_FORMAT = 'fll-route-studio-project';

/**
 * Проект из сохранённых данных (localStorage или файл проекта).
 * legacy — данные первой версии: один маршрут превращается в «Заезд 1».
 */
export function projectFromData(src = {}, { legacy = false } = {}) {
  let runs;
  try {
    runs = legacy
      ? [createRun(src.routeName || 'Заезд 1', sanitizeWaypoints(src.waypoints ?? []))]
      : sanitizeRuns(src.runs);
  } catch {
    runs = sanitizeRuns(null);
  }
  const savedIndex = Number.isInteger(src.activeRunIndex) ? src.activeRunIndex : 0;
  const score = { ...defaultScoreState() };
  if (src.score && typeof src.score === 'object') {
    Object.keys(score).forEach((k) => {
      if (k in src.score && typeof src.score[k] === typeof score[k]) score[k] = src.score[k];
    });
  }
  return {
    // При переносе из первой версии сразу открываем карту сезона
    mapId: !legacy && MAPS.some((m) => m.id === src.mapId) ? src.mapId : MAPS[0].id,
    robot: sanitizeRobot(src.robot),
    libraryPath: typeof src.libraryPath === 'string' ? src.libraryPath : undefined,
    codeTarget: src.codeTarget === 'spike' ? 'spike' : 'pybricks',
    codeScope: ['master', 'custom'].includes(src.codeScope) ? src.codeScope : 'run',
    settings: sanitizeSettings(src.settings),
    score,
    journal: sanitizeJournal(src.journal),
    runs,
    activeRunId: runs[Math.min(Math.max(savedIndex, 0), runs.length - 1)]?.id ?? runs[0].id,
  };
}

/** Загружает проект из localStorage. */
export function loadProject() {
  const data = read(STORAGE_KEY);
  if (data) return projectFromData(data);
  const legacy = read(LEGACY_KEY);
  return legacy ? projectFromData(legacy, { legacy: true }) : projectFromData();
}

export function saveProject(project) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 3, ...project }));
  } catch {
    /* приватный режим или переполнение — просто не сохраняем */
  }
}

/**
 * Заезды с историей. commit(updater, { record, coalesce }):
 *   record: false — промежуточное изменение (перетаскивание), в историю не пишется;
 *   coalesce — ключ: правки одного поля подряд склеиваются в один шаг отмены.
 */
export function useRunsHistory(initialRuns) {
  const [runs, setRuns] = useState(initialRuns);
  const current = useRef(initialRuns);
  const history = useRef({ past: [], future: [], lastKey: null, lastTime: 0 });
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  const apply = (next) => {
    current.current = next;
    setRuns(next);
    bump();
  };

  const commit = useCallback((updater, { record = true, coalesce = null } = {}) => {
    const prev = current.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    if (next === prev) return;
    if (record) {
      const h = history.current;
      const now = Date.now();
      const merge = coalesce && h.lastKey === coalesce && now - h.lastTime < 1500;
      if (!merge) {
        h.past.push(prev);
        if (h.past.length > 200) h.past.shift();
      }
      h.future = [];
      h.lastKey = coalesce;
      h.lastTime = now;
    }
    apply(next);
  }, []);

  /** Запомнить текущее состояние перед серией промежуточных изменений. */
  const snapshot = useCallback(() => {
    const h = history.current;
    h.past.push(current.current);
    h.future = [];
    h.lastKey = null;
    bump();
  }, []);

  const undo = useCallback(() => {
    const h = history.current;
    if (!h.past.length) return false;
    h.future.push(current.current);
    h.lastKey = null;
    apply(h.past.pop());
    return true;
  }, []);

  const redo = useCallback(() => {
    const h = history.current;
    if (!h.future.length) return false;
    h.past.push(current.current);
    h.lastKey = null;
    apply(h.future.pop());
    return true;
  }, []);

  return {
    runs,
    commit,
    snapshot,
    undo,
    redo,
    canUndo: history.current.past.length > 0,
    canRedo: history.current.future.length > 0,
  };
}

export function usePersist(project) {
  useEffect(() => {
    const id = setTimeout(() => saveProject(project), 300);
    return () => clearTimeout(id);
  }, [project]);
}
