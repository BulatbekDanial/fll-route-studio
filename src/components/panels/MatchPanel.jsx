/**
 * Вкладка «Матч»: порядок заездов, время с учётом смены насадок, очки в секунду
 * и журнал тренировок — процент успеха и ожидаемый балл по реальным попыткам.
 */
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardCheck, Trash2, X } from 'lucide-react';
import { FLL_LIMITS } from '../../config/fieldConfig.js';
import { missionById } from '../../config/seasons/bioglow.js';
import { insideLaunchArea } from '../../lib/analysis.js';
import { Button, Field, NumberInput, Section, Select } from '../ui.jsx';

const AREA_NAMES = { left: 'левая зона', right: 'правая зона' };

const missionsOf = (run) => [...new Set(run.waypoints.map((w) => w.mission).filter(Boolean))];

/** Статистика по миссиям: попытки, успехи, средние очки. */
function journalStats(journal) {
  const stats = {};
  journal.forEach((entry) =>
    Object.entries(entry.results).forEach(([id, points]) => {
      const s = (stats[id] = stats[id] ?? { tries: 0, wins: 0, sum: 0 });
      s.tries += 1;
      s.sum += points;
      if (points > 0) s.wins += 1;
    }),
  );
  Object.values(stats).forEach((s) => {
    s.avg = s.sum / s.tries;
    s.rate = s.wins / s.tries;
  });
  return stats;
}

/** Форма записи попытки: какие миссии заезда получились и сколько очков. */
function AttemptForm({ runs, defaultRunId, onSave }) {
  const [runId, setRunId] = useState(defaultRunId);
  const run = runs.find((r) => r.id === runId) ?? runs[0];
  const missions = missionsOf(run);
  const [results, setResults] = useState({});
  const pointsOf = (id) => results[id] ?? missionById[id].max;
  const doneOf = (id) => (results[id] ?? missionById[id].max) > 0;

  return (
    <div className="space-y-2">
      <Field label="Заезд">
        <Select
          value={run.id}
          onChange={(id) => {
            setRunId(id);
            setResults({});
          }}
          options={runs.map((r, i) => ({ value: r.id, label: `${i + 1}. ${r.name || 'Без названия'}` }))}
        />
      </Field>
      {missions.length === 0 ? (
        <p className="text-xs leading-relaxed text-mute">
          У заезда нет отмеченных миссий. Отметьте их в точках маршрута: «Маршрут» → точка → «Миссия в этой точке».
        </p>
      ) : (
        <>
          {missions.map((id) => (
            <div key={id} className="flex items-center gap-2">
              <label className="flex flex-1 cursor-pointer items-center gap-2 text-sm text-white">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-azure"
                  checked={doneOf(id)}
                  onChange={(e) => setResults((r) => ({ ...r, [id]: e.target.checked ? missionById[id].max : 0 }))}
                />
                {id} {missionById[id].ru}
              </label>
              <div className="w-24">
                <NumberInput
                  value={pointsOf(id)}
                  onChange={(v) => setResults((r) => ({ ...r, [id]: v }))}
                  min={0}
                  max={missionById[id].max}
                  step={5}
                  suffix="оч."
                  aria-label={`Очки за ${id}`}
                />
              </div>
            </div>
          ))}
          <Button
            variant="primary"
            icon={ClipboardCheck}
            onClick={() => {
              onSave(run.name, Object.fromEntries(missions.map((id) => [id, pointsOf(id)])));
              setResults({});
            }}
          >
            Записать попытку
          </Button>
        </>
      )}
    </div>
  );
}

export default function MatchPanel({
  runs,
  plans,
  activeRunId,
  onSelectRun,
  onMoveRun,
  onChangeover,
  footprint,
  journal,
  onAddAttempt,
  onRemoveAttempt,
  onClearJournal,
}) {
  const stats = useMemo(() => journalStats(journal), [journal]);
  const expectedOf = (id) => stats[id]?.avg ?? missionById[id].max;

  const rows = runs.map((run, i) => {
    const plan = plans[run.id];
    const missions = missionsOf(run);
    const area = plan.startPose ? insideLaunchArea(plan.startPose, footprint) : null;
    const points = missions.reduce((s, id) => s + expectedOf(id), 0);
    const changeover = i === 0 ? 0 : run.changeover;
    return { run, i, plan, missions, area, points, changeover, time: plan.totalTime };
  });
  const total = rows.reduce((s, r) => s + r.time + r.changeover, 0);
  const totalPoints = rows.reduce((s, r) => s + r.points, 0);
  const share = Math.min(1, total / FLL_LIMITS.matchSeconds);
  const over = total > FLL_LIMITS.matchSeconds;
  const anyStats = Object.keys(stats).length > 0;

  return (
    <>
      <Section title="План матча">
        <div>
          <div className="flex items-baseline justify-between text-sm tabular-nums">
            <span className={over ? 'font-semibold text-magenta' : 'text-white'}>
              ≈ {Math.round(total)} из {FLL_LIMITS.matchSeconds} с
            </span>
            <span className="text-mute">
              {over ? `не хватает ${Math.round(total - FLL_LIMITS.matchSeconds)} с` : `запас ${Math.round(FLL_LIMITS.matchSeconds - total)} с`}
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink">
            <div className={`h-full ${over ? 'bg-magenta' : 'bg-azure'}`} style={{ width: `${share * 100}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-mute">
            {anyStats ? 'Ожидаемо' : 'По максимуму'} за миссии: {Math.round(totalPoints)} очков · {(totalPoints / Math.max(total, 1)).toFixed(2)} оч./с
          </p>
        </div>

        <ol className="space-y-1.5">
          {rows.map(({ run, i, missions, area, points, time }) => (
            <li key={run.id} className={`space-y-2 rounded-md border px-3 py-2.5 ${run.id === activeRunId ? 'border-azure bg-raised' : 'border-line'}`}>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => onSelectRun(run.id)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-medium text-white">
                    {i + 1}. {run.name || 'Без названия'}
                  </span>
                  <span className={`block text-xs ${area ? 'text-mute' : 'text-magenta'}`}>
                    {area ? AREA_NAMES[area.id] : 'старт вне зоны запуска'} · ≈ {time.toFixed(1)} с
                    {missions.length > 0 && ` · ${Math.round(points)} оч. · ${(points / Math.max(time, 0.1)).toFixed(1)} оч./с`}
                  </span>
                  {missions.length > 0 && <span className="block truncate text-xs text-azure">{missions.join(', ')}</span>}
                </button>
                <Button variant="icon" icon={ArrowUp} aria-label="Раньше" disabled={i === 0} onClick={() => onMoveRun(run.id, -1)} />
                <Button variant="icon" icon={ArrowDown} aria-label="Позже" disabled={i === runs.length - 1} onClick={() => onMoveRun(run.id, 1)} />
              </div>
              {i > 0 && (
                <Field label="Смена насадки перед заездом">
                  <NumberInput value={run.changeover} onChange={(v) => onChangeover(run.id, v)} min={0} max={120} suffix="с" />
                </Field>
              )}
            </li>
          ))}
        </ol>
        <p className="text-xs leading-relaxed text-mute">
          Порядок здесь — порядок в мастер-программе. Очки заезда — сумма миссий, отмеченных в его точках: по журналу, если
          попытки уже есть, иначе по максимуму.
        </p>
      </Section>

      <Section title="Журнал тренировок">
        <AttemptForm key={activeRunId} runs={runs} defaultRunId={activeRunId} onSave={onAddAttempt} />
      </Section>

      {anyStats && (
        <Section title="Надёжность миссий">
          <ul className="space-y-1">
            {Object.entries(stats)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([id, s]) => (
                <li key={id} className="flex items-center gap-2 text-xs tabular-nums">
                  <span className="w-10 font-bold text-hubyellow">{id}</span>
                  <span className="flex-1 truncate text-white">{missionById[id]?.ru}</span>
                  <span className={s.rate >= 0.8 ? 'text-azure' : s.rate >= 0.5 ? 'text-hubyellow' : 'text-magenta'}>{Math.round(s.rate * 100)} %</span>
                  <span className="w-20 text-right text-mute">
                    ≈ {s.avg.toFixed(1)} из {missionById[id]?.max}
                  </span>
                  <span className="w-8 text-right text-mute">×{s.tries}</span>
                </li>
              ))}
          </ul>
        </Section>
      )}

      {journal.length > 0 && (
        <Section
          title={`Попытки · ${journal.length}`}
          actions={
            <Button variant="icon" icon={Trash2} aria-label="Очистить журнал" title="Очистить журнал" onClick={onClearJournal} />
          }
        >
          <ul className="space-y-1">
            {journal
              .slice(-12)
              .reverse()
              .map((entry) => {
                const sum = Object.values(entry.results).reduce((s, v) => s + v, 0);
                return (
                  <li key={entry.id} className="flex items-center gap-2 text-xs">
                    <span className="w-20 shrink-0 tabular-nums text-mute">
                      {new Date(entry.ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-white">
                      {entry.runName || 'Заезд'}: {Object.entries(entry.results).map(([id, p]) => `${id} ${p}`).join(', ')}
                    </span>
                    <span className="tabular-nums text-azure">{sum}</span>
                    <Button variant="icon" icon={X} aria-label="Удалить попытку" onClick={() => onRemoveAttempt(entry.id)} />
                  </li>
                );
              })}
          </ul>
        </Section>
      )}
    </>
  );
}
