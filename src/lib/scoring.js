/**
 * Подсчёт очков по протоколу судьи сезона.
 * Состояние — плоский объект { 'M01.drone': true, 'M02.seeds': 2, ... }.
 * Gracious Professionalism оценивается отдельно и в сумму не входит.
 */
import { DOCKS, SCORING } from '../config/seasons/bioglow.js';

const keyOf = (section, item) => `${section.id}.${item.key}`;

export function defaultScoreState() {
  const state = {};
  SCORING.forEach((section) =>
    section.items.forEach((item) => {
      let value = item.default;
      if (value === undefined) value = item.type === 'bool' ? false : item.type === 'count' ? 0 : item.options[0].value;
      state[keyOf(section, item)] = value;
    }),
  );
  return state;
}

function itemPoints(section, item, state) {
  const value = state[keyOf(section, item)];
  if (item.requires && !state[`${section.id}.${item.requires}`]) return 0;
  if (item.type === 'bool') return value ? item.points : 0;
  if (item.type === 'count') {
    let n = Math.max(0, Math.min(item.max, Number(value) || 0));
    if (item.capBy) n = Math.min(n, Number(state[`${section.id}.${item.capBy}`]) || 0);
    return n * item.points;
  }
  if (item.type === 'choice') return Number(value) || 0;
  return 0;
}

/** Бонус M15: выполнена главная потребность того дока, где стоит модель. */
function dockBonus(section, state, docks) {
  if (!section.dockBonus) return 0;
  const dock = DOCKS.find((d) => docks?.[d.id] === section.id);
  return dock && state[`${section.id}.${dock.need}`] ? section.dockBonus : 0;
}

export function computeScore(state, docks) {
  const bySection = {};
  let total = 0;
  SCORING.forEach((section) => {
    const voided = section.items.some((item) => item.voids && state[keyOf(section, item)]);
    let points = voided ? 0 : section.items.reduce((sum, item) => sum + itemPoints(section, item, state), 0);
    if (!voided) points += dockBonus(section, state, docks);
    bySection[section.id] = points;
    total += points;
  });
  return { total, bySection };
}

/** Максимум за раздел протокола. */
export function sectionMax(section) {
  const items = section.items.reduce((sum, item) => {
    if (item.type === 'bool') return sum + item.points;
    if (item.type === 'count') return sum + item.max * item.points;
    if (item.type === 'choice') return sum + Math.max(...item.options.map((o) => o.value));
    return sum;
  }, 0);
  return items + (section.dockBonus ?? 0);
}

export const MAX_SCORE = SCORING.reduce((sum, section) => sum + sectionMax(section), 0);

/**
 * Переносит результат автосчёта в состояние протокола: достигнутые пункты засчитываются
 * по максимуму, задетые модели («не трогать») — снимаются.
 */
export function applyTriggers(state, triggers) {
  const next = { ...state };
  triggers.forEach((tr) => {
    const section = SCORING.find((s) => s.id === tr.mission);
    const item = section?.items.find((i) => i.key === tr.item);
    if (!item) return;
    const key = keyOf(section, item);
    // value — точное число из физической симуляции (сколько семян, частично или полностью)
    if (tr.avoid) next[key] = item.type === 'bool' ? false : 0;
    else if (item.type === 'bool') next[key] = true;
    else if (item.type === 'count') next[key] = tr.value != null ? Math.min(item.max, tr.value) : item.max;
    else if (item.type === 'choice') next[key] = tr.value ?? Math.max(...item.options.map((o) => o.value));
  });
  return next;
}
