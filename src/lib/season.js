/**
 * Сборка поля сезона: какие модели где стоят (с учётом выбранных доков),
 * их основания для проверки столкновений и точки начисления очков.
 */
import { DOCKS, MISSIONS, missionById } from '../config/seasons/bioglow.js';
import { localToField, partFootprint } from './geometry.js';

/** Все модели на поле. docks — { mine: 'M13', city: 'M14', farm: 'M15' }. */
export function placedParts(docks) {
  const parts = [];
  MISSIONS.forEach((m) => {
    (m.parts ?? []).forEach((p, index) => parts.push({ ...p, mission: m.id, key: `${m.id}-${index}`, index }));
  });
  DOCKS.forEach((dock) => {
    const m = missionById[docks?.[dock.id]];
    if (!m?.dockModel) return;
    parts.push({
      model: m.dockModel,
      x: dock.x,
      y: dock.y,
      rot: dock.rot,
      w: dock.w,
      d: dock.d,
      mission: m.id,
      key: `${m.id}-dock`,
      dock: dock.id,
      label: true,
      spots: m.spots ?? [],
    });
  });

  // Миссии без своей модели (M07, M09) показывают очки на модели соседней миссии
  MISSIONS.filter((m) => m.spotsOn).forEach((m) => {
    const host = parts.find((p) => p.mission === m.spotsOn.part.mission && p.index === m.spotsOn.part.index);
    if (!host) return;
    host.extraMissions = [...(host.extraMissions ?? []), m.id];
    host.extraSpots = [...(host.extraSpots ?? []), ...m.spotsOn.spots.map((s) => ({ ...s, mission: m.id }))];
  });
  return parts;
}

/** Препятствия для проверки столкновений: [{ mission, key, poly }]. */
export function obstaclesFor(parts) {
  return parts.map((p) => ({ mission: p.mission, key: p.key, poly: partFootprint(p) }));
}

/** Точки начисления очков в координатах поля. */
export function scoreSpots(parts) {
  const spots = [];
  parts.forEach((p) => {
    const all = [...(p.spots ?? []).map((s) => ({ ...s, mission: p.mission })), ...(p.extraSpots ?? [])];
    all.forEach((s, i) => {
      const at = localToField(p, s.x ?? 0, s.z ?? 0);
      spots.push({
        key: `${p.key}-${i}-${s.mission}`,
        partKey: p.key,
        mission: s.mission,
        item: s.item ?? null,
        avoid: Boolean(s.avoid),
        x: at.x,
        y: at.y,
        h: s.h ?? 60,
        pts: s.pts,
        text: s.text,
      });
    });
  });
  return spots;
}

export function dockOf(missionId, docks) {
  return DOCKS.find((d) => docks?.[d.id] === missionId) ?? null;
}
