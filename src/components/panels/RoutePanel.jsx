/**
 * Вкладка «Маршрут»: заезды, точки, действия в точке, проверка маршрута и разброс.
 */
import { ArrowDown, ArrowUp, CircleAlert, CopyPlus, Download, FileUp, FlipHorizontal2, Plus, Trash2, X } from 'lucide-react';
import { BOUNDS, PORTS } from '../../config/fieldConfig.js';
import { MISSIONS, missionById } from '../../config/seasons/bioglow.js';
import { pluralPoints } from '../../lib/format.js';
import { Button, Field, FileButton, inputCls, NumberInput, Section, Segmented, Select, Toggle } from '../ui.jsx';

const ACTION_TYPES = [
  { value: 'motor', label: 'Мотор насадки' },
  { value: 'wait', label: 'Пауза' },
  { value: 'wall', label: 'Упор в борт' },
  { value: 'line', label: 'До чёрной линии' },
];

const DIRECTIONS = [
  { id: 1, label: 'Передом' },
  { id: -1, label: 'Задом' },
];

const PATH_TYPES = [
  { id: 'line', label: 'Поворот + прямая' },
  { id: 'arc', label: 'Дуга' },
];

const MISSION_OPTIONS = [{ value: '', label: '—' }, ...MISSIONS.map((m) => ({ value: m.id, label: `${m.id} ${m.ru}` }))];

const ISSUE_TONE = { info: 'text-hubyellow', warn: 'text-magenta' };

function actionSummary(action) {
  switch (action.type) {
    case 'motor':
      return `мотор ${action.port}: ${action.degrees}°`;
    case 'wait':
      return `пауза ${action.ms} мс`;
    case 'wall':
      return `упор ${action.direction > 0 ? 'передом' : 'задом'}`;
    case 'line':
      return 'до линии';
    default:
      return null;
  }
}

function newAction(type, robot) {
  const free = PORTS.find((p) => p !== robot.leftPort && p !== robot.rightPort) ?? 'C';
  switch (type) {
    case 'motor':
      return { type: 'motor', port: free, degrees: 90, speed: 500 };
    case 'wait':
      return { type: 'wait', ms: 500 };
    case 'wall':
      return { type: 'wall', direction: -1, speed: 150 };
    default:
      return { type: 'line', direction: 1, speed: 150, max: 400 };
  }
}

/** Поля одного действия. */
function ActionFields({ action, robot, onChange }) {
  const set = (key) => (value) => onChange({ ...action, [key]: value });

  if (action.type === 'motor') {
    const ports = PORTS.filter((p) => (p !== robot.leftPort && p !== robot.rightPort) || p === action.port);
    return (
      <div className="grid grid-cols-3 gap-2">
        <Field label="Порт">
          <Select
            value={action.port}
            onChange={set('port')}
            options={ports.map((p) => ({ value: p, label: p === robot.leftPort || p === robot.rightPort ? `${p} (привод)` : p }))}
          />
        </Field>
        <Field label="Угол">
          <NumberInput value={action.degrees} onChange={set('degrees')} min={-36000} max={36000} step={10} suffix="°" />
        </Field>
        <Field label="Скорость">
          <NumberInput value={action.speed} onChange={set('speed')} min={10} max={1100} step={50} suffix="°/с" />
        </Field>
      </div>
    );
  }
  if (action.type === 'wait') {
    return (
      <Field label="Длительность">
        <NumberInput value={action.ms} onChange={set('ms')} min={0} max={60000} step={100} suffix="мс" />
      </Field>
    );
  }
  if (action.type === 'wall') {
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-2 items-end gap-2">
          <Field label="Чем упереться" as="div">
            <Segmented value={action.direction} onChange={set('direction')} options={DIRECTIONS} stretch />
          </Field>
          <Field label="Скорость">
            <NumberInput value={action.speed} onChange={set('speed')} min={30} max={500} step={10} suffix="мм/с" />
          </Field>
        </div>
        <p className="text-xs leading-snug text-mute">
          Робот едет по курсу до борта, дожимается и встаёт ровно; курс после упора известен точно. Подъезжайте к борту почти
          перпендикулярно.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 items-end gap-2">
        <Field label="Направление" as="div" className="col-span-3">
          <Segmented value={action.direction} onChange={set('direction')} options={DIRECTIONS.map((d) => ({ ...d, label: d.id > 0 ? 'Вперёд' : 'Назад' }))} stretch />
        </Field>
        <Field label="Скорость">
          <NumberInput value={action.speed} onChange={set('speed')} min={20} max={600} step={10} suffix="мм/с" />
        </Field>
        <Field label="Не дальше" className="col-span-2">
          <NumberInput value={action.max} onChange={set('max')} min={10} max={2500} step={50} suffix="мм" />
        </Field>
      </div>
      <p className="text-xs leading-snug text-mute">
        Едет по курсу, пока датчик цвета (порт {robot.colorPort}) не увидит чёрную линию. Положение датчика — на вкладке «Робот».
      </p>
    </div>
  );
}

/** Список действий в точке: по порядку, после приезда. */
function ActionsEditor({ actions, robot, onChange }) {
  const update = (i, next) => onChange(actions.map((a, k) => (k === i ? next : a)));
  const remove = (i) => onChange(actions.filter((_, k) => k !== i));
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= actions.length) return;
    const next = [...actions];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <span className="block text-xs font-medium text-mute">Действия в точке, по порядку</span>
      {actions.map((action, i) => (
        <div key={i} className="space-y-2 rounded-md border border-line bg-ink/40 p-2.5">
          <div className="flex items-center gap-1">
            <span className="flex-1 text-sm font-medium text-white">
              {i + 1}. {ACTION_TYPES.find((t) => t.value === action.type)?.label}
            </span>
            <Button variant="icon" icon={ArrowUp} aria-label="Выше" disabled={i === 0} onClick={() => move(i, -1)} />
            <Button variant="icon" icon={ArrowDown} aria-label="Ниже" disabled={i === actions.length - 1} onClick={() => move(i, 1)} />
            <Button variant="icon" icon={X} aria-label="Убрать действие" onClick={() => remove(i)} />
          </div>
          <ActionFields action={action} robot={robot} onChange={(next) => update(i, next)} />
        </div>
      ))}
      <Select
        value=""
        aria-label="Добавить действие"
        onChange={(type) => type && onChange([...actions, newAction(type, robot)])}
        options={[{ value: '', label: '+ Добавить действие…' }, ...ACTION_TYPES]}
      />
    </div>
  );
}

/** Поля выбранной точки. */
function WaypointEditor({ wp, index, count, heading, spread, robot, onUpdate, onRemove, onMove }) {
  const isStart = index === 0;
  const set = (key) => (value) => onUpdate(wp.id, { [key]: value });

  return (
    <div className="space-y-3 border-t border-line px-3 pb-3 pt-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label="X">
          <NumberInput value={wp.x} onChange={set('x')} min={Math.round(BOUNDS.minX)} max={Math.round(BOUNDS.maxX)} suffix="мм" />
        </Field>
        <Field label="Y">
          <NumberInput value={wp.y} onChange={set('y')} min={BOUNDS.minY} max={BOUNDS.maxY} suffix="мм" />
        </Field>
      </div>

      {isStart ? (
        <Field label="Стартовый курс" hint="90° — лицом к дальнему борту, 0° — вправо.">
          <NumberInput value={wp.angle ?? 90} onChange={set('angle')} min={-180} max={180} step={5} suffix="°" />
        </Field>
      ) : (
        <>
          <Field label="Как ехать к точке" as="div">
            <Segmented value={wp.path ?? 'line'} onChange={set('path')} options={PATH_TYPES} stretch />
          </Field>
          {wp.path === 'arc' && (
            <p className="text-xs leading-snug text-mute">Дуга касается текущего курса робота и проходит через точку; радиус и угол считаются сами.</p>
          )}
          <div className="grid grid-cols-2 items-end gap-2">
            <Field label="Скорость на отрезке">
              <NumberInput value={wp.speed} onChange={set('speed')} min={10} max={1000} step={10} suffix="мм/с" />
            </Field>
            <div className="pb-1.5">
              <Toggle checked={wp.reverse} onChange={set('reverse')} label="Задним ходом" />
            </div>
          </div>
          <Toggle
            checked={wp.angle != null}
            onChange={(on) => onUpdate(wp.id, { angle: on ? Math.round(heading) : null })}
            label="Довернуть в точке"
            hint="После приезда робот повернётся к заданному курсу."
          />
          {wp.angle != null && (
            <Field label="Курс в точке">
              <NumberInput value={wp.angle} onChange={set('angle')} min={-180} max={180} step={5} suffix="°" />
            </Field>
          )}
        </>
      )}

      {spread && spread.rx > 2 && (
        <p className="text-xs text-mute">
          Разброс в точке: ±{Math.round(spread.rx)} × ±{Math.round(spread.ry)} мм (95 % заездов).
        </p>
      )}

      <Field label="Миссия в этой точке" hint="Для очков заезда, журнала и подписей в коде.">
        <Select value={wp.mission ?? ''} onChange={(v) => onUpdate(wp.id, { mission: v || null })} options={MISSION_OPTIONS} />
      </Field>

      <ActionsEditor actions={wp.actions ?? []} robot={robot} onChange={set('actions')} />

      <div className="flex items-center gap-1 pt-1">
        <Button variant="icon" icon={ArrowUp} aria-label="Точку выше" disabled={index === 0} onClick={() => onMove(wp.id, -1)} />
        <Button variant="icon" icon={ArrowDown} aria-label="Точку ниже" disabled={index === count - 1} onClick={() => onMove(wp.id, 1)} />
        <Button variant="danger" icon={Trash2} className="ml-auto" onClick={() => onRemove(wp.id)}>
          Удалить точку
        </Button>
      </div>
    </div>
  );
}

function RunsSection({ runs, activeRunId, onSelectRun, onAddRun, onDuplicateRun, onMirrorRun, onDeleteRun, onRenameRun }) {
  const active = runs.find((r) => r.id === activeRunId);
  return (
    <Section
      title="Заезды"
      actions={
        <>
          <Button variant="icon" icon={Plus} aria-label="Новый заезд" title="Новый заезд" onClick={onAddRun} />
          <Button variant="icon" icon={CopyPlus} aria-label="Копия заезда" title="Копия заезда" onClick={onDuplicateRun} />
          <Button
            variant="icon"
            icon={FlipHorizontal2}
            aria-label="Зеркальная копия"
            title="Зеркальная копия: из левой зоны запуска в правую"
            onClick={onMirrorRun}
          />
          <Button variant="icon" icon={Trash2} aria-label="Удалить заезд" title="Удалить заезд" disabled={runs.length < 2} onClick={onDeleteRun} />
        </>
      }
    >
      <div className="flex flex-wrap gap-1.5">
        {runs.map((r, i) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onSelectRun(r.id)}
            className={`rounded-md border px-2.5 py-1 text-sm transition-colors ${
              r.id === activeRunId ? 'border-azure bg-raised text-white' : 'border-line text-mute hover:text-white'
            }`}
          >
            {i + 1}. {r.name || 'Без названия'}
          </button>
        ))}
      </div>
      <Field label="Название заезда">
        <input className={inputCls} value={active?.name ?? ''} onChange={(e) => onRenameRun(e.target.value)} />
      </Field>
    </Section>
  );
}

export default function RoutePanel({
  runs,
  activeRunId,
  onSelectRun,
  onAddRun,
  onDuplicateRun,
  onMirrorRun,
  onDeleteRun,
  onRenameRun,
  waypoints,
  selectedId,
  onSelect,
  onUpdate,
  onRemove,
  onMove,
  plan,
  spread,
  robot,
  issues,
  settings,
  onSettingsChange,
  hasSeason,
  onExport,
  onImport,
  onClear,
}) {
  const n = waypoints.length;
  const missions = [...new Set(waypoints.map((w) => w.mission).filter(Boolean))];
  const planned = missions.reduce((sum, id) => sum + (missionById[id]?.max ?? 0), 0);
  const set = (key) => (value) => onSettingsChange({ [key]: value });

  return (
    <>
      <RunsSection
        runs={runs}
        activeRunId={activeRunId}
        onSelectRun={onSelectRun}
        onAddRun={onAddRun}
        onDuplicateRun={onDuplicateRun}
        onMirrorRun={onMirrorRun}
        onDeleteRun={onDeleteRun}
        onRenameRun={onRenameRun}
      />

      <Section title="Точки">
        <p className="text-sm tabular-nums text-mute">
          {n} {pluralPoints(n)} · {(plan.totalDistance / 1000).toFixed(2)} м · ≈ {plan.totalTime.toFixed(1)} с
          {missions.length > 0 && (
            <span className="block text-xs">
              Миссии заезда: {missions.join(', ')} · до {planned} очков
            </span>
          )}
        </p>
        {n === 0 ? (
          <p className="text-sm leading-relaxed text-mute">
            Кликните по столу, чтобы поставить старт в зоне запуска. Каждый следующий клик добавляет точку после выбранной,
            маркеры можно перетаскивать.
          </p>
        ) : (
          <ol className="space-y-1.5">
            {waypoints.map((wp, i) => {
              const selected = wp.id === selectedId;
              const details = [
                i > 0 && wp.path === 'arc' ? 'дуга' : null,
                i > 0 && wp.reverse ? 'назад' : null,
                wp.angle != null ? `курс ${wp.angle}°` : null,
                wp.mission,
                ...(wp.actions ?? []).map(actionSummary),
              ].filter(Boolean);
              const warn = issues.some((x) => x.waypointIndex === i && x.level === 'warn');
              return (
                <li
                  key={wp.id}
                  className={`overflow-hidden rounded-md border transition-colors ${
                    selected ? 'border-magenta bg-raised' : 'border-line hover:border-mute/50'
                  }`}
                >
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-3 py-2 text-left"
                    onClick={() => onSelect(selected ? null : wp.id)}
                    aria-expanded={selected}
                  >
                    <span
                      className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold text-ink ${
                        selected ? 'bg-magenta' : i === 0 ? 'bg-hubyellow' : 'bg-azure'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm tabular-nums text-white">
                        {i === 0 ? 'Старт · ' : ''}
                        {wp.x}, {wp.y}
                      </span>
                      {details.length > 0 && <span className="block truncate text-xs text-mute">{details.join(' · ')}</span>}
                    </span>
                    {warn && <CircleAlert size={16} className="shrink-0 text-magenta" aria-label="Есть предупреждения" />}
                  </button>
                  {selected && (
                    <WaypointEditor
                      wp={wp}
                      index={i}
                      count={n}
                      heading={plan.poses[i]?.heading ?? 90}
                      spread={spread[i]}
                      robot={robot}
                      onUpdate={onUpdate}
                      onRemove={onRemove}
                      onMove={onMove}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {n > 0 && <p className="text-xs text-mute">Delete удаляет выбранную точку, Esc снимает выделение, Ctrl+Z отменяет.</p>}
      </Section>

      <Section title={`Проверка маршрута${issues.length ? ` · ${issues.length}` : ''}`}>
        {issues.length === 0 ? (
          <p className="text-xs text-mute">Замечаний нет.</p>
        ) : (
          <ul className="space-y-1">
            {issues.map((issue, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onSelect(waypoints[issue.waypointIndex]?.id ?? null)}
                  className="flex w-full gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-raised"
                >
                  <span className={`shrink-0 font-semibold tabular-nums ${ISSUE_TONE[issue.level]}`}>т. {issue.waypointIndex + 1}</span>
                  <span className="text-white">{issue.message}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Toggle
          checked={settings.collisions}
          onChange={set('collisions')}
          label="Касания моделей и бортов"
          hint={hasSeason ? undefined : 'Модели есть только на карте сезона.'}
        />
        <Toggle checked={settings.slip} onChange={set('slip')} label="Проскальзывание и предел скорости" />
        <Toggle
          checked={settings.autoReverse}
          onChange={set('autoReverse')}
          label="Назад вместо разворота"
          hint="Если до точки нужно повернуть больше чем на 90°, робот поедет задом."
        />
        <Toggle
          checked={settings.wallSnap}
          onChange={set('wallSnap')}
          label="Притягивать к бортам"
          hint="Точка у борта ставится так, чтобы робот касался его задом, передом или боком."
        />
      </Section>

      <Section title="Разброс">
        <Toggle
          checked={settings.spread}
          onChange={set('spread')}
          label="Показывать разброс"
          hint="Жёлтые эллипсы: где окажется робот в 95 % заездов. Упор в борт и линия обнуляют ошибку."
        />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Ошибка гироскопа, σ">
            <NumberInput value={settings.gyroSigma} onChange={set('gyroSigma')} min={0} max={10} step={0.5} suffix="°" />
          </Field>
          <Field label="Ошибка пути, σ">
            <NumberInput value={settings.distSigma} onChange={set('distSigma')} min={0} max={10} step={0.5} suffix="%" />
          </Field>
        </div>
      </Section>

      <Section title="Файл заезда">
        <div className="flex flex-wrap gap-2">
          <Button icon={Download} onClick={onExport} disabled={n === 0}>
            Сохранить JSON
          </Button>
          <FileButton accept=".json,application/json" icon={FileUp} onFile={onImport}>
            Открыть как новый заезд
          </FileButton>
          <Button variant="danger" icon={Trash2} onClick={onClear} disabled={n === 0}>
            Очистить
          </Button>
        </div>
      </Section>
    </>
  );
}
