/** Карточка выбранной миссии поверх сцены. */
import { Trophy, X } from 'lucide-react';
import { SCORING, missionById } from '../config/seasons/bioglow.js';
import { dockOf } from '../lib/season.js';
import { Button } from './ui.jsx';

export default function MissionCard({ missionId, docks, runs, onClose, onOpenScore }) {
  const mission = missionById[missionId];
  if (!mission) return null;
  const section = SCORING.find((s) => s.id === missionId);
  const dock = mission.dock ? dockOf(missionId, docks) : null;

  return (
    <div className="absolute right-3 top-16 z-10 w-80 max-w-[calc(100%-1.5rem)] rounded-lg border border-line bg-panel/95 p-4 shadow-xl backdrop-blur">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-hubyellow">
            {mission.id} · до {mission.max} очков
          </p>
          <h3 className="text-base font-semibold leading-tight text-white">{mission.ru}</h3>
          <p className="text-xs text-mute">{mission.name}</p>
        </div>
        <Button variant="icon" icon={X} aria-label="Закрыть" onClick={onClose} />
      </div>
      <p className="mt-2 text-sm leading-snug text-white">{mission.about}</p>
      {section && (
        <ul className="mt-3 space-y-1">
          {section.items.map((item) => (
            <li key={item.key} className="flex gap-2 text-xs leading-snug">
              <span className="w-14 shrink-0 font-semibold tabular-nums text-azure">
                {item.type === 'count' ? `${item.points} × ${item.max}` : item.type === 'choice' ? 'до 20' : item.voids ? '→ 0' : item.points}
              </span>
              <span className="text-white">{item.label}</span>
            </li>
          ))}
        </ul>
      )}
      {mission.noEquipment && (
        <p className="mt-2 text-xs leading-snug text-magenta">В конце матча модель не должна касаться вашего оборудования.</p>
      )}
      {dock && <p className="mt-2 text-xs text-mute">Стоит на доке «{dock.ru}».</p>}
      <p className="mt-2 text-xs text-mute">{runs.length ? `В заездах: ${runs.join(', ')}` : 'Ни один заезд пока не нацелен на эту миссию.'}</p>
      <Button icon={Trophy} className="mt-3" onClick={onOpenScore}>
        Открыть в счёте
      </Button>
    </div>
  );
}
