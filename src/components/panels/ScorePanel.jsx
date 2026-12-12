/**
 * Вкладка «Счёт»: калькулятор по протоколу судьи BIOGLOW и автосчёт по симуляции.
 * Для каждой миссии видно, какие заезды на неё нацелены (по меткам точек маршрута).
 */
import { ArrowDownToLine, Minus, Plus, RotateCcw } from 'lucide-react';
import { DOCKS, SCORING, missionById } from '../../config/seasons/bioglow.js';
import { MAX_SCORE, applyTriggers, computeScore, defaultScoreState, sectionMax } from '../../lib/scoring.js';
import { Button, Section, Toggle } from '../ui.jsx';

const itemLabel = (mission, item) => SCORING.find((s) => s.id === mission)?.items.find((i) => i.key === item)?.label ?? item;

/** Автосчёт: что робот сделал бы по текущим маршрутам (или по физике, если она идёт). */
function Simulation({ triggers, docks, enabled, onToggle, onApply, physics }) {
  const total = computeScore(applyTriggers(defaultScoreState(), triggers), docks).total;
  return (
    <Section title={physics ? 'По физике' : 'По симуляции'}>
      {physics ? (
        <p className="text-xs text-mute">
          Счёт по состоянию моделей после физического прогона: флаг лежит, крышка открыта, домики не сдвинуты и т. д.
          Механизмы моделей упрощены, пороги — в src/physics/bioglowRules.js.
        </p>
      ) : (
        <Toggle
          checked={enabled}
          onChange={onToggle}
          label="Автосчёт по маршрутам"
          hint="Пункт засчитывается, когда робот с запасом 30 мм на насадку доезжает до метки «+N»; задетые домики M10 снимают очки. Это прикидка: включите физику, чтобы модели двигались по-настоящему."
        />
      )}
      {(enabled || physics) && (
        <>
          <p className="text-sm text-white">
            <span className="text-2xl font-bold tabular-nums">{total}</span> <span className="text-mute">очков, с инспекцией и жетонами</span>
          </p>
          {triggers.length === 0 ? (
            <p className="text-xs text-mute">Маршруты пока не дотягиваются ни до одной метки.</p>
          ) : (
            <ul className="space-y-1">
              {triggers.map((t) => (
                <li key={`${t.runId}-${t.key}`} className="flex gap-2 text-xs">
                  <span className={`w-10 shrink-0 font-bold ${t.avoid ? 'text-magenta' : 'text-hubyellow'}`}>{t.mission}</span>
                  <span className="min-w-0 flex-1 text-white">
                    {t.avoid ? 'Задета модель: ' : ''}
                    {itemLabel(t.mission, t.item)}
                    {t.value != null && <b className="text-hubyellow"> · {t.value}</b>}
                  </span>
                  <span className="shrink-0 text-mute">{t.runName}</span>
                </li>
              ))}
            </ul>
          )}
          <Button icon={ArrowDownToLine} disabled={!triggers.length} onClick={onApply}>
            Перенести в счёт
          </Button>
        </>
      )}
    </Section>
  );
}

function Counter({ value, max, onChange }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="icon" icon={Minus} aria-label="Меньше" disabled={value <= 0} onClick={() => onChange(value - 1)} />
      <span className="w-6 text-center text-sm tabular-nums text-white">{value}</span>
      <Button variant="icon" icon={Plus} aria-label="Больше" disabled={value >= max} onClick={() => onChange(value + 1)} />
    </div>
  );
}

function Item({ section, item, state, onChange }) {
  const key = `${section.id}.${item.key}`;
  const value = state[key];
  const locked = item.requires && !state[`${section.id}.${item.requires}`];
  const pts = item.type === 'count' ? `${item.points} за шт.` : item.type === 'bool' ? (item.voids ? '→ 0' : item.points) : '';

  if (item.type === 'choice') {
    return (
      <div className="space-y-1.5">
        <span className="block text-xs text-mute">{item.label}</span>
        <div className="flex flex-wrap gap-1">
          {item.options.map((o) => (
            <button
              key={o.label}
              type="button"
              onClick={() => onChange(key, o.value)}
              className={`rounded-md border px-2 py-0.5 text-xs transition-colors ${
                value === o.value ? 'border-azure bg-raised text-white' : 'border-line text-mute hover:text-white'
              }`}
            >
              {o.label}
              {o.value ? ` · ${o.value}` : ''}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (item.type === 'count') {
    return (
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs leading-snug text-white">
          {item.label} <span className="text-mute">· {pts}</span>
        </span>
        <Counter value={value} max={item.max} onChange={(v) => onChange(key, v)} />
      </div>
    );
  }

  return (
    <label className={`flex cursor-pointer items-start gap-2.5 text-xs leading-snug ${locked ? 'opacity-50' : ''}`}>
      <input type="checkbox" className="mt-px h-4 w-4 shrink-0 accent-azure" checked={Boolean(value)} onChange={(e) => onChange(key, e.target.checked)} />
      <span className="flex-1 text-white">{item.label}</span>
      <span className={`shrink-0 font-semibold tabular-nums ${item.voids ? 'text-magenta' : 'text-azure'}`}>{pts}</span>
    </label>
  );
}

export default function ScorePanel({
  state,
  onChange,
  onReset,
  docks,
  targets,
  selectedMission,
  onSelectMission,
  simTriggers,
  physics = false,
  autoScore,
  onAutoScoreChange,
  onApplySim,
}) {
  const { total, bySection } = computeScore(state, docks);
  const m15Dock = DOCKS.find((d) => docks[d.id] === 'M15');

  return (
    <>
      <Section>
        <div className="flex items-end justify-between">
          <div>
            <span className="block text-xs text-mute">Итого</span>
            <span className="text-4xl font-bold tabular-nums text-white">{total}</span>
            <span className="ml-1 text-sm text-mute">из {MAX_SCORE}</span>
          </div>
          <Button icon={RotateCcw} onClick={onReset}>
            Сбросить
          </Button>
        </div>
        <p className="text-xs leading-relaxed text-mute">
          Робот, который не двигается, уже получает 90: инспекция 20, нетронутые домики M10 20 и все жетоны точности 50.
          Gracious Professionalism у стола оценивается отдельно и в сумму не входит.
        </p>
      </Section>

      <Simulation triggers={simTriggers} docks={docks} enabled={autoScore} onToggle={onAutoScoreChange} onApply={onApplySim} physics={physics} />

      {SCORING.map((section) => {
        const mission = missionById[section.id];
        const runs = targets[section.id] ?? [];
        const selected = selectedMission === section.id;
        return (
          <Section key={section.id}>
            <button type="button" onClick={() => mission && onSelectMission(section.id)} className="flex w-full items-start gap-2 text-left">
              <span className={`min-w-10 text-sm font-bold ${selected ? 'text-magenta' : 'text-hubyellow'}`}>
                {mission ? section.id : '★'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-white">{mission ? mission.ru : section.title}</span>
                {mission && (
                  <span className="block text-xs text-mute">
                    {mission.name}
                    {mission.noEquipment ? ' · не касаться оборудованием в конце' : ''}
                  </span>
                )}
                {runs.length > 0 && <span className="block text-xs text-azure">В заездах: {runs.join(', ')}</span>}
              </span>
              <span className="shrink-0 text-sm tabular-nums">
                <span className="font-bold text-white">{bySection[section.id]}</span>
                <span className="text-mute"> / {sectionMax(section)}</span>
              </span>
            </button>
            {section.items.map((item) => (
              <Item key={item.key} section={section} item={item} state={state} onChange={onChange} />
            ))}
            {section.dockBonus && (
              <p className="text-xs leading-snug text-mute">
                Бонус +{section.dockBonus}: модель стоит на доке «{m15Dock?.ru}», нужен {m15Dock?.needRu}. Док меняется на вкладке «Поле».
              </p>
            )}
          </Section>
        );
      })}
    </>
  );
}
