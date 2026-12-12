/**
 * Вкладка «Поле»: карта сезона, что показывать на ней, какие модели стоят на доках.
 */
import { ImagePlus, TriangleAlert, X } from 'lucide-react';
import { LAUNCH_AREAS, MAP_NOTE, MAPS, MAT, STRIP } from '../../config/fieldConfig.js';
import { DOCKS, missionById } from '../../config/seasons/bioglow.js';
import { Button, Field, FileButton, Section, Select, Toggle } from '../ui.jsx';

function MapOption({ checked, name, detail, onSelect, children }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 transition-colors ${
        checked ? 'border-azure bg-raised' : 'border-line hover:border-mute/50'
      }`}
    >
      <input type="radio" name="map" className="mt-1 accent-azure" checked={checked} onChange={onSelect} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-white">{name}</span>
        <span className="block truncate text-xs text-mute">{detail}</span>
      </span>
      {children}
    </label>
  );
}

const DOCK_MISSIONS = ['M13', 'M14', 'M15'];

export default function FieldPanel({
  mapId,
  onMapChange,
  customMap,
  onCustomMap,
  onClearCustomMap,
  mapError,
  settings,
  onSettingsChange,
  hasSeason,
}) {
  const set = (key) => (value) => onSettingsChange({ [key]: value });

  // Перестановка: выбранная модель меняется местами с той, что стояла на этом доке
  const assignDock = (dockId, missionId) => {
    const docks = { ...settings.docks };
    const other = Object.keys(docks).find((k) => docks[k] === missionId);
    if (other) docks[other] = docks[dockId];
    docks[dockId] = missionId;
    onSettingsChange({ docks });
  };

  return (
    <>
      <Section title="Карта">
        <div className="space-y-2">
          {MAPS.map((m) => (
            <MapOption key={m.id} checked={mapId === m.id} name={m.name} detail={m.detail} onSelect={() => onMapChange(m.id)} />
          ))}
          {customMap && (
            <MapOption checked={mapId === 'custom'} name="Своё изображение" detail={customMap.name} onSelect={() => onMapChange('custom')}>
              <Button
                variant="icon"
                icon={X}
                aria-label="Убрать изображение"
                onClick={(e) => {
                  e.preventDefault();
                  onClearCustomMap();
                }}
              />
            </MapOption>
          )}
        </div>

        <FileButton accept="image/*" icon={ImagePlus} onFile={onCustomMap}>
          Загрузить изображение мата
        </FileButton>

        {mapError && (
          <p className="flex gap-2 rounded-md bg-magenta/10 px-3 py-2 text-xs leading-snug text-magenta">
            <TriangleAlert size={15} className="mt-px shrink-0" aria-hidden />
            {mapError}
          </p>
        )}
        <p className="text-xs leading-relaxed text-mute">{MAP_NOTE}</p>
      </Section>

      {hasSeason && (
        <Section title="Что показывать">
          <Toggle checked={settings.showModels} onChange={set('showModels')} label="3D-модели миссий" />
          <Toggle checked={settings.showLabels} onChange={set('showLabels')} label="Номера миссий и максимум очков" />
          <Toggle
            checked={settings.showPoints}
            onChange={set('showPoints')}
            label="Где берутся очки"
            hint="Метки «+N» у рычагов и деталей, а также очки за инспекцию и жетоны точности."
          />
          <Toggle checked={settings.showOtherRuns} onChange={set('showOtherRuns')} label="Пути других заездов" />
          <p className="text-xs leading-relaxed text-mute">
            В режиме «Выбор» клик по модели открывает карточку миссии.
          </p>
        </Section>
      )}

      {hasSeason && (
        <Section title="Доки M13–M15">
          <p className="text-xs leading-relaxed text-mute">
            Команда сама решает перед матчем, какую модель поставить на какой док. От этого зависит бонус M15 +10.
          </p>
          {DOCKS.map((dock) => (
            <Field key={dock.id} label={`Док «${dock.ru}» · бонус M15: ${dock.needRu}`}>
              <Select
                value={settings.docks[dock.id]}
                onChange={(id) => assignDock(dock.id, id)}
                options={DOCK_MISSIONS.map((id) => ({ value: id, label: `${id} ${missionById[id].ru}` }))}
              />
            </Field>
          ))}
        </Section>
      )}

      <Section title="Координаты">
        <p className="text-xs leading-relaxed text-mute">
          Начало отсчёта — левый ближний угол мата. Мат {MAT.width} × {MAT.height} мм, по бокам от него полосы дома по{' '}
          {Math.round(STRIP)} мм, там X отрицательный или больше {MAT.width}. Зоны запуска — четверти круга радиусом{' '}
          {LAUNCH_AREAS[0].r} мм в ближних углах мата. Курс 0° смотрит вдоль X, 90° — на дальний борт, плюс — против часовой
          стрелки. Точка маршрута — центр оси ведущих колёс.
        </p>
      </Section>
    </>
  );
}
