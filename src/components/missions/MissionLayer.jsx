/**
 * Слой миссий в 3D-сцене: модели, подписи с максимумом очков, метки «+N» в местах,
 * где начисляются очки, зоны на мате и доки M13–M15.
 * В режиме «Выбор» модели кликабельны и открывают карточку миссии.
 * doneKeys / lostKeys — точки, которые робот уже выполнил или задел (автосчёт):
 * метка становится зелёной или красной, модель меняет вид.
 * physics — модели стоят в исходном виде, их подвижные части двигает физика,
 * а метки окрашивает подсчёт по физическому состоянию.
 */
import { memo, useMemo } from 'react';
import { Html, Line } from '@react-three/drei';
import { DOCKS, GENERAL_POINTS, MISSIONS, missionById } from '../../config/seasons/bioglow.js';
import { DEG, partFootprint, rectCorners } from '../../lib/geometry.js';
import { scoreSpots } from '../../lib/season.js';
import { MODEL_HEIGHT, MODELS } from './models.jsx';

const toWorld = ([x, y], h = 1.5) => [x, h, -y];
const loop = (poly, h) => [...poly, poly[0]].map((p) => toWorld(p, h));

const NONE = new Set();

function PartModel({ part, interactive, selected, onSelect, done, lost }) {
  const Model = MODELS[part.model];
  const handlers = interactive
    ? {
        onClick: (e) => {
          e.stopPropagation();
          onSelect(part.mission);
        },
        onPointerOver: (e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        },
        onPointerOut: () => {
          document.body.style.cursor = '';
        },
      }
    : {};
  if (!Model) return null;
  return (
    <group position={[part.x, 0, -part.y]} rotation={[0, part.rot * DEG, 0]} userData={{ part }} {...handlers}>
      <Model done={done} lost={lost} />
      {selected && <Line points={footprintLocal(part)} color="#d0569c" lineWidth={2.5} />}
    </group>
  );
}

/** Контур основания в координатах модели (для подсветки выбранной миссии). */
function footprintLocal(part) {
  const cx = part.cx ?? 0;
  const cz = part.cz ?? 0;
  const hx = part.w / 2 + 6;
  const hz = part.d / 2 + 6;
  return [
    [cx - hx, 2, cz - hz],
    [cx + hx, 2, cz - hz],
    [cx + hx, 2, cz + hz],
    [cx - hx, 2, cz + hz],
    [cx - hx, 2, cz - hz],
  ];
}

function MissionLabel({ part }) {
  const ids = [part.mission, ...(part.extraMissions ?? [])];
  const max = ids.reduce((sum, id) => sum + (missionById[id]?.max ?? 0), 0);
  const main = missionById[part.mission];
  const h = (MODEL_HEIGHT[part.model] ?? 80) + 34;
  return (
    <Html position={[part.x, h, -part.y]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}>
      <div className="mission-label">
        <b>{ids.join(' · ')}</b>
        <span>{ids.length > 1 ? `${main.ru} и др.` : main.ru}</span>
        <em>до {max}</em>
      </div>
    </Html>
  );
}

function ScoreChip({ x, y, h, pts, text, general = false, status = null }) {
  return (
    <Html position={[x, h, -y]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <div className={`score-chip${general ? ' general' : ''}${status ? ` ${status}` : ''}`}>
        <b>{status === 'done' ? '✓' : status === 'lost' ? '✕' : pts}</b>
        {text}
      </div>
    </Html>
  );
}

function Zones({ showLabels }) {
  return MISSIONS.flatMap((m) =>
    (m.zones ?? []).map((z, i) => {
      const poly = z.type === 'square' ? rectCorners(z.x, z.y, z.size, z.size, z.rot) : z.points;
      const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
      const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
      return (
        <group key={`${m.id}-z${i}`}>
          <Line points={loop(poly, 1.2)} color="#111417" lineWidth={3} />
          {showLabels && (
            <Html position={[cx, 6, -cy]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
              <div className="zone-label">{z.label}</div>
            </Html>
          )}
        </group>
      );
    }),
  );
}

function Docks({ docks, showLabels }) {
  return DOCKS.map((dock) => {
    const poly = rectCorners(dock.x, dock.y, dock.w + 16, dock.d + 16, dock.rot);
    const mission = missionById[docks?.[dock.id]];
    return (
      <group key={dock.id}>
        <Line points={loop(poly, 1)} color="#e5322d" lineWidth={2.5} />
        {showLabels && (
          <Html position={[dock.x, 4, -dock.y]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
            <div className="dock-label">
              Док «{dock.ru}»{mission ? ` · ${mission.id}` : ''}
              <span>бонус M15: {dock.needRu}</span>
            </div>
          </Html>
        )}
      </group>
    );
  });
}

function MissionLayer({ parts, docks, settings, interactive, selectedMission, onSelectMission, doneKeys = NONE, lostKeys = NONE, physics = false }) {
  const spots = useMemo(() => scoreSpots(parts), [parts]);
  const { showModels, showLabels, showPoints } = settings;

  // Выполненные и задетые пункты протокола по моделям
  const states = useMemo(() => {
    const map = {};
    spots.forEach((s) => {
      if (!s.item) return;
      const entry = (map[s.partKey] = map[s.partKey] ?? { done: new Set(), lost: new Set() });
      if (doneKeys.has(s.key)) entry.done.add(s.item);
      if (lostKeys.has(s.key)) entry.lost.add(s.item);
    });
    return map;
  }, [spots, doneKeys, lostKeys]);

  return (
    <group>
      <Zones showLabels={showLabels} />
      <Docks docks={docks} showLabels={showLabels} />
      {parts.map((part) =>
        showModels ? (
          <PartModel
            key={part.key}
            part={part}
            interactive={interactive}
            selected={selectedMission === part.mission || part.extraMissions?.includes(selectedMission)}
            onSelect={onSelectMission}
            done={physics ? NONE : states[part.key]?.done ?? NONE}
            lost={physics ? NONE : states[part.key]?.lost ?? NONE}
          />
        ) : (
          <Line key={part.key} points={loop(partFootprint(part), 1.5)} color="#d0569c" lineWidth={1.5} />
        ),
      )}
      {showLabels && parts.filter((p) => p.label).map((part) => <MissionLabel key={`l-${part.key}`} part={part} />)}
      {showPoints &&
        spots.map((s) => (
          <ScoreChip
            key={s.key}
            x={s.x}
            y={s.y}
            pts={s.pts}
            text={s.text}
            h={showModels ? s.h : 12}
            status={doneKeys.has(s.key) ? 'done' : lostKeys.has(s.key) ? 'lost' : null}
          />
        ))}
      {showPoints && GENERAL_POINTS.map((g, i) => <ScoreChip key={`g${i}`} {...g} general />)}
    </group>
  );
}

export default memo(MissionLayer);
