/**
 * Вкладка «Робот»: 3D-модель (.ldr / .mpd / .io), колёса из модели, насадки,
 * габариты, привод, датчик цвета, калибровка и библиотека LDraw.
 */
import { useState } from 'react';
import { CircleCheck, Copy, Download, FileUp, LoaderCircle, Plus, RotateCw, TriangleAlert, X } from 'lucide-react';
import { CALIBRATION, FLL_LIMITS, PORTS } from '../../config/fieldConfig.js';
import { CALIBRATION_TESTS, CODE_TARGETS, calibrate, generateCalibration } from '../../lib/CodeGenerator.js';
import { downloadText } from '../../lib/download.js';
import { createAttachment } from '../../lib/sanitize.js';
import { checkLDrawLibrary } from '../LDrawLoaderComponent.jsx';
import { Button, Field, FileButton, inputCls, NumberInput, Section, Segmented, Select } from '../ui.jsx';

const AXES = [
  { value: 'z', label: 'Поперёк (как ось колёс)' },
  { value: 'x', label: 'Вдоль хода' },
  { value: 'y', label: 'Вертикальная' },
];

function ModelStatus({ status }) {
  if (!status || status.state === 'idle') return null;
  const styles = {
    loading: 'bg-raised text-mute',
    ready: 'bg-azure/10 text-azure',
    error: 'bg-magenta/10 text-magenta',
  };
  const Icon = { loading: LoaderCircle, ready: CircleCheck, error: TriangleAlert }[status.state];
  return (
    <p className={`flex gap-2 rounded-md px-3 py-2 text-xs leading-snug ${styles[status.state]}`}>
      <Icon size={15} className={`mt-px shrink-0 ${status.state === 'loading' ? 'animate-spin' : ''}`} aria-hidden />
      <span>{status.message}</span>
    </p>
  );
}

/** Найденные в модели шины и кнопка «Применить». */
function WheelsFromModel({ wheels, robot, onApply }) {
  if (wheels === undefined) return <p className="text-xs text-mute">Ищу шины в модели…</p>;
  if (!wheels) {
    return (
      <p className="text-xs leading-snug text-mute">
        Пару ведущих шин в модели найти не удалось — введите колею и диаметр вручную или откалибруйте их.
      </p>
    );
  }
  const same =
    Math.abs(wheels.diameter - robot.wheelDiameter) < 0.05 &&
    Math.abs(wheels.track - robot.axleTrack) < 0.5 &&
    Math.abs(wheels.axle - robot.pivotOffset) < 0.5;
  return (
    <div className="space-y-2 rounded-md border border-line px-3 py-2.5">
      <p className="text-xs leading-snug text-white">
        В модели {wheels.kind === 'tyre' ? 'шины' : 'колёса'} {wheels.diameter} × {wheels.width} мм ({wheels.file}): колея {wheels.track} мм, ось
        колёс {wheels.axle >= 0 ? 'впереди' : 'позади'} центра на {Math.abs(wheels.axle)} мм.
        {wheels.kind !== 'tyre' && ' Это размер диска, а не шины — проверьте диаметр.'}
      </p>
      <Button variant={same ? 'ghost' : 'primary'} disabled={same} onClick={onApply}>
        {same ? 'Уже применено' : 'Применить к роботу'}
      </Button>
    </div>
  );
}

/** Насадки — подмодели, которые вращает мотор. */
function Attachments({ robot, submodels, onRobotChange }) {
  const list = robot.attachments ?? [];
  const freePorts = PORTS.filter((p) => p !== robot.leftPort && p !== robot.rightPort);
  const used = new Set(list.map((a) => a.submodel));
  const update = (id, patch) => onRobotChange({ attachments: list.map((a) => (a.id === id ? { ...a, ...patch } : a)) });

  if (!submodels.length) {
    return (
      <p className="text-xs leading-relaxed text-mute">
        В модели нет подмоделей. Оформите насадку в Studio отдельной подмоделью и экспортируйте .ldr заново — тогда её можно
        будет вращать по командам мотора.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {list.map((a) => (
        <div key={a.id} className="space-y-2 rounded-md border border-line bg-ink/40 p-2.5">
          <div className="flex items-center gap-1">
            <Select
              value={a.submodel}
              onChange={(submodel) => update(a.id, { submodel })}
              options={[{ value: '', label: 'Подмодель…' }, ...submodels.map((s) => ({ value: s, label: s }))]}
            />
            <Button variant="icon" icon={X} aria-label="Убрать насадку" onClick={() => onRobotChange({ attachments: list.filter((x) => x.id !== a.id) })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Мотор">
              <Select value={a.port} onChange={(port) => update(a.id, { port })} options={freePorts} />
            </Field>
            <Field label="Передача" hint="Минус — в обратную сторону.">
              <NumberInput value={a.ratio} onChange={(ratio) => update(a.id, { ratio })} min={-50} max={50} step={0.1} />
            </Field>
            <Field label="Ось вращения" className="col-span-2">
              <Select value={a.axis} onChange={(axis) => update(a.id, { axis })} options={AXES} />
            </Field>
          </div>
          <span className="block text-xs text-mute">Сдвиг оси от центра насадки, мм</span>
          <div className="grid grid-cols-3 gap-2">
            {[
              ['x', 'Вперёд'],
              ['y', 'Вверх'],
              ['z', 'Влево'],
            ].map(([k, label]) => (
              <Field key={k} label={label}>
                <NumberInput value={a.pivot[k]} onChange={(v) => update(a.id, { pivot: { ...a.pivot, [k]: v } })} min={-300} max={300} />
              </Field>
            ))}
          </div>
        </div>
      ))}
      <Button
        icon={Plus}
        disabled={used.size >= submodels.length}
        onClick={() => {
          const submodel = submodels.find((s) => !used.has(s)) ?? '';
          onRobotChange({ attachments: [...list, createAttachment({ submodel, port: freePorts[0] ?? 'C' })] });
        }}
      >
        Добавить насадку
      </Button>
      <p className="text-xs leading-relaxed text-mute">
        При прогоне насадка поворачивается на угол мотора × передачу, когда в маршруте выполняется «Мотор насадки» на этом порту.
      </p>
    </div>
  );
}

/** Калибровка: тест на роботе → фактический результат → новые диаметр и колея. */
function Calibration({ robot, codeTarget, onCodeTargetChange, onRobotChange }) {
  const [actual, setActual] = useState({ straight: CALIBRATION.distance, turn: CALIBRATION.turn });
  const [copied, setCopied] = useState(null);

  const copy = async (kind) => {
    try {
      await navigator.clipboard.writeText(generateCalibration(codeTarget, robot, kind));
      setCopied(kind);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied('error');
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-mute">
        Запустите тест на роботе, измерьте, сколько он проехал или повернулся на самом деле, и введите число. Сначала
        калибруйте прямую (диаметр колёс), потом поворот (колею).
      </p>
      <Segmented value={codeTarget} onChange={onCodeTargetChange} options={CODE_TARGETS.map((t) => ({ id: t.id, label: t.label }))} />
      {CALIBRATION_TESTS.map((test) => {
        const result = calibrate(robot, test.id, actual[test.id]);
        const key = test.id === 'turn' ? 'axleTrack' : 'wheelDiameter';
        const unit = test.id === 'turn' ? '°' : 'мм';
        return (
          <div key={test.id} className="space-y-2 rounded-md border border-line px-3 py-2.5">
            <div className="flex items-center gap-1">
              <span className="flex-1 text-sm font-medium text-white">{test.label}</span>
              <Button variant="icon" icon={Copy} aria-label="Копировать код теста" title="Копировать код теста" onClick={() => copy(test.id)} />
              <Button
                variant="icon"
                icon={Download}
                aria-label="Скачать код теста"
                title="Скачать код теста"
                onClick={() => downloadText(`calibration_${test.id}_${codeTarget}.py`, generateCalibration(codeTarget, robot, test.id), 'text/x-python')}
              />
            </div>
            {copied === test.id && <p className="text-xs text-azure">Код скопирован.</p>}
            {copied === 'error' && <p className="text-xs text-magenta">Не удалось скопировать — скачайте файл.</p>}
            <div className="grid grid-cols-2 items-end gap-2">
              <Field label={test.id === 'turn' ? 'Повернулся на самом деле' : 'Проехал на самом деле'}>
                <NumberInput value={actual[test.id]} onChange={(v) => setActual((a) => ({ ...a, [test.id]: v }))} min={1} max={5000} step={1} suffix={unit} />
              </Field>
              <Button
                variant="primary"
                disabled={!result || Math.abs(result[key] - robot[key]) < 0.01}
                onClick={() => result && onRobotChange(result)}
              >
                {result ? `${test.id === 'turn' ? 'Колея' : 'Диаметр'} ${result[key]} мм` : 'Введите число'}
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function RobotPanel({
  robot,
  onRobotChange,
  robotFile,
  onRobotFile,
  onClearRobotFile,
  modelStatus,
  dimensions,
  libraryPath,
  onLibraryPathChange,
  codeTarget,
  onCodeTargetChange,
}) {
  const [libraryCheck, setLibraryCheck] = useState(null);
  const modelReady = modelStatus?.state === 'ready';
  const tooTall = dimensions.height > FLL_LIMITS.maxRobotHeight;
  const set = (key) => (value) => onRobotChange({ [key]: value });
  const portConflict = [robot.leftPort, robot.rightPort].includes(robot.colorPort) || (robot.attachments ?? []).some((a) => a.port === robot.colorPort);

  return (
    <>
      <Section title="3D-модель">
        {robotFile ? (
          <div className="flex items-center gap-2 rounded-md border border-line px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-sm text-white">{robotFile.name}</span>
            <Button variant="icon" icon={X} aria-label="Убрать модель" onClick={onClearRobotFile} />
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-mute">Пока модели нет, на поле стоит упрощённый робот с размерами ниже.</p>
        )}

        <FileButton accept=".ldr,.mpd,.io,.glb,.gltf,.stl,.obj,.3mf" icon={FileUp} variant={robotFile ? 'ghost' : 'primary'} onFile={onRobotFile}>
          {robotFile ? 'Заменить модель' : 'Загрузить .ldr, .io или CAD'}
        </FileButton>

        <ModelStatus status={modelStatus} />

        <p className="text-xs leading-relaxed text-mute">
          Надёжнее всего .ldr: в Studio File → Export As → LDraw. Новые версии Studio шифруют .io, такой файл браузер не прочитает.
          Подойдёт и модель из CAD — .glb, .stl, .obj, .3mf (Fusion, Onshape, SolidWorks): она станет одной деталью с хитбоксами
          по форме, но без подмоделей-насадок и поиска шин.
        </p>

        {robotFile && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Поворот модели" as="div">
              <Button icon={RotateCw} className="w-full justify-center" onClick={() => onRobotChange({ modelYaw: (robot.modelYaw + 90) % 360 })}>
                {robot.modelYaw}°
              </Button>
            </Field>
            <Field label="Ось колёс от центра">
              <NumberInput value={robot.pivotOffset} onChange={set('pivotOffset')} min={-200} max={200} suffix="мм" />
            </Field>
            <p className="col-span-2 text-xs leading-snug text-mute">
              Поворачивайте модель, пока стрелка контура не будет смотреть туда же, куда её перед. Сдвиг нужен, если ведущие колёса
              стоят не посередине корпуса: плюс — ось ближе к переду.
            </p>
          </div>
        )}

        {modelReady && (
          <WheelsFromModel
            wheels={modelStatus.wheels}
            robot={robot}
            onApply={() =>
              onRobotChange({ wheelDiameter: modelStatus.wheels.diameter, axleTrack: modelStatus.wheels.track, pivotOffset: modelStatus.wheels.axle })
            }
          />
        )}
      </Section>

      {robotFile && modelReady && (
        <Section title="Насадки">
          <Attachments robot={robot} submodels={modelStatus.submodels ?? []} onRobotChange={onRobotChange} />
        </Section>
      )}

      <Section title="Габариты">
        {modelReady ? (
          <p className="text-sm tabular-nums text-white">
            {dimensions.length} × {dimensions.width} × {dimensions.height} мм
            <span className="block text-xs text-mute">длина × ширина × высота, по загруженной модели</span>
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <Field label="Длина">
              <NumberInput value={robot.length} onChange={set('length')} min={40} max={600} suffix="мм" />
            </Field>
            <Field label="Ширина">
              <NumberInput value={robot.width} onChange={set('width')} min={40} max={600} suffix="мм" />
            </Field>
            <Field label="Высота">
              <NumberInput value={robot.height} onChange={set('height')} min={20} max={600} suffix="мм" />
            </Field>
          </div>
        )}
        {tooTall && (
          <p className="flex gap-2 rounded-md bg-magenta/10 px-3 py-2 text-xs leading-snug text-magenta">
            <TriangleAlert size={15} className="mt-px shrink-0" aria-hidden />
            Высота больше {FLL_LIMITS.maxRobotHeight} мм — проверьте ограничение по высоте в правилах сезона.
          </p>
        )}
      </Section>

      <Section title="Привод">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Диаметр колеса">
            <NumberInput value={robot.wheelDiameter} onChange={set('wheelDiameter')} min={10} max={200} step={0.1} suffix="мм" />
          </Field>
          <Field label="Колея">
            <NumberInput value={robot.axleTrack} onChange={set('axleTrack')} min={30} max={400} step={0.5} suffix="мм" />
          </Field>
          <Field label="Левый мотор">
            <Select value={robot.leftPort} onChange={set('leftPort')} options={PORTS} />
          </Field>
          <Field label="Правый мотор">
            <Select value={robot.rightPort} onChange={set('rightPort')} options={PORTS} />
          </Field>
          <Field label="Скорость по умолчанию">
            <NumberInput value={robot.defaultSpeed} onChange={set('defaultSpeed')} min={10} max={1000} step={10} suffix="мм/с" />
          </Field>
          <Field label="Скорость поворота">
            <NumberInput value={robot.turnRate} onChange={set('turnRate')} min={10} max={720} step={10} suffix="°/с" />
          </Field>
          <Field label="Разгон">
            <NumberInput value={robot.acceleration} onChange={set('acceleration')} min={0} max={5000} step={50} suffix="мм/с²" />
          </Field>
          <Field label="Разгон поворота">
            <NumberInput value={robot.turnAcceleration} onChange={set('turnAcceleration')} min={0} max={5000} step={50} suffix="°/с²" />
          </Field>
        </div>
        {robot.leftPort === robot.rightPort && <p className="text-xs text-magenta">Левый и правый моторы подключены к одному порту.</p>}
        <p className="text-xs leading-relaxed text-mute">
          Колея — расстояние между центрами шин ведущих колёс. Разгон влияет на время заезда и попадает в код (0 — без плавного
          разгона). По умолчанию стоят значения PROJEKT ALPHA, колея 96 мм — оценка: найдите её по модели или откалибруйте.
        </p>
      </Section>

      <Section title="Датчик цвета">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Порт">
            <Select value={robot.colorPort} onChange={set('colorPort')} options={PORTS} />
          </Field>
          <Field label="Порог линии" hint="Отражение меньше — чёрная линия.">
            <NumberInput value={robot.lineThreshold} onChange={set('lineThreshold')} min={1} max={99} suffix="%" />
          </Field>
          <Field label="Впереди оси колёс">
            <NumberInput value={robot.sensorOffset} onChange={set('sensorOffset')} min={-300} max={300} suffix="мм" />
          </Field>
          <Field label="Левее центра">
            <NumberInput value={robot.sensorSide} onChange={set('sensorSide')} min={-200} max={200} suffix="мм" />
          </Field>
        </div>
        {portConflict && <p className="text-xs text-magenta">Порт датчика занят мотором.</p>}
        <p className="text-xs leading-relaxed text-mute">Нужен для команды «До чёрной линии». Датчик смотрит вниз на мат.</p>
      </Section>

      <Section title="Калибровка">
        <Calibration robot={robot} codeTarget={codeTarget} onCodeTargetChange={onCodeTargetChange} onRobotChange={onRobotChange} />
      </Section>

      <Section title="Библиотека LDraw">
        <Field label="Путь к папке" hint="Папка с LDConfig.ldr, parts/ и p/ внутри public/." as="div">
          <div className="flex gap-2">
            <input
              className={inputCls}
              value={libraryPath}
              onChange={(e) => {
                onLibraryPathChange(e.target.value);
                setLibraryCheck(null);
              }}
              spellCheck={false}
            />
            <Button
              onClick={async () => {
                setLibraryCheck({ ok: null, message: 'Проверяю…' });
                setLibraryCheck(await checkLDrawLibrary(libraryPath));
              }}
            >
              Проверить
            </Button>
          </div>
        </Field>
        {libraryCheck && (
          <p className={`text-xs leading-snug ${libraryCheck.ok ? 'text-azure' : libraryCheck.ok === false ? 'text-magenta' : 'text-mute'}`}>
            {libraryCheck.message}
          </p>
        )}
      </Section>
    </>
  );
}
