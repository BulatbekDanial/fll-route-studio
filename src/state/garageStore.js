/**
 * Гараж: роботы команды с файлами моделей. Файлы бывают большими, поэтому IndexedDB, а не localStorage.
 * Запись: { id, name, fileName, file (Blob), analysis, ai, createdAt, updatedAt }.
 */
const DB = 'fll-route-studio';
const STORE = 'garage';
const ACTIVE_KEY = 'fll-route-studio:active-robot';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
  });
}

export const listRobots = async () => (await tx('readonly', (s) => s.getAll())).sort((a, b) => b.updatedAt - a.updatedAt);
export const getRobot = (id) => tx('readonly', (s) => s.get(id));
export const saveRobot = (robot) => tx('readwrite', (s) => s.put({ ...robot, updatedAt: Date.now() }));
export const deleteRobot = (id) => tx('readwrite', (s) => s.delete(id));

export function newRobot(file) {
  const now = Date.now();
  return {
    id: `r${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: file.name.replace(/\.[^.]+$/, ''),
    fileName: file.name,
    file,
    analysis: null,
    ai: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Blob из базы → File с прежним именем: так его понимает загрузчик модели. */
// lastModified — время сохранения записи: по нему кэш разобранных моделей узнаёт ту же версию
export const robotFile = (r) => (r?.file ? new File([r.file], r.fileName, { type: r.file.type, lastModified: r.updatedAt ?? 0 }) : null);

export function getActiveId() {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveId(id) {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* хранилище недоступно */
  }
}
