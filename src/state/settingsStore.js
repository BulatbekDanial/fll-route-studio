/**
 * Настройки игры: качество графики, громкость и свои картинки для арены
 * (логотип команды, логотипы турнира и спонсоров). Картинки уменьшаются до 1024 px
 * и хранятся в localStorage как data URL. useSettings() — общий хук с подпиской.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'fll-route-studio:settings';

export const QUALITY = [
  { id: 'low', label: 'Низкая', hint: 'без эффектов — для слабых ноутбуков' },
  { id: 'medium', label: 'Средняя', hint: 'освещение HDRI, тени, сглаживание' },
  { id: 'high', label: 'Высокая', hint: 'отражения, затенение в углах, микрорельеф' },
  { id: 'ultra', label: 'Ультра', hint: 'мягкие тени, глубина резкости, зерно плёнки' },
];

/** Места на арене, куда встают картинки пользователя. */
export const BANNER_SLOTS = [
  { id: 'team', label: 'Логотип команды', hint: 'табло, трибуны, пит команды' },
  { id: 'event', label: 'Логотип турнира / сезона', hint: 'над экраном и на подвесных баннерах' },
  { id: 'sponsor1', label: 'Спонсор 1', hint: 'юбки столов и борта' },
  { id: 'sponsor2', label: 'Спонсор 2', hint: 'юбки столов и борта' },
];

const DEFAULTS = { quality: 'medium', qualityAuto: true, volume: 0.8, banners: {}, lang: 'ru' };
const QUALITY_VERSION = 2;

/**
 * Стартовое качество по видеокарте: встроенная Intel — низкое, встроенная AMD/Iris/Apple —
 * среднее, дискретная — высокое. Дальше FpsGuard сам понижает качество, если кадров мало.
 */
function detectQuality() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).toLowerCase();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render|microsoft/.test(r)) return 'low';
    if (/rtx|gtx|radeon rx|radeon pro|arc a|quadro|apple m\d (pro|max|ultra)/.test(r)) return 'high';
    if (/iris|radeon|vega|apple/.test(r)) return 'medium';
    if (/intel|uhd|hd graphics|mali|adreno|powervr/.test(r)) return 'low';
    return 'medium';
  } catch {
    return 'medium';
  }
}

let state = load();
const listeners = new Set();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    // первый запуск или старые настройки (раньше по умолчанию было «высокое») — подбираем заново
    if (saved.qv !== QUALITY_VERSION) Object.assign(saved, { quality: detectQuality(), qualityAuto: true, qv: QUALITY_VERSION });
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false; // переполнено хранилище — настройки живут до закрытия
  }
}

export function getSettings() {
  return state;
}

export function updateSettings(patch) {
  state = { ...state, ...patch };
  const ok = save();
  listeners.forEach((l) => l());
  return ok;
}

export function setBanner(slot, dataUrl) {
  const banners = { ...state.banners };
  if (dataUrl) banners[slot] = dataUrl;
  else delete banners[slot];
  return updateSettings({ banners });
}

export function useSettings() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Файл картинки → data URL PNG не больше 1024 px по длинной стороне. */
export async function imageFileToDataUrl(file, max = 1024) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Не удалось открыть картинку'));
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
