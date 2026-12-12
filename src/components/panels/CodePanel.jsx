/**
 * Вкладка «Код»: Python в Monaco (только чтение) или тот же план в виде блоков.
 * Один заезд или мастер-программа со всеми заездами, скачивание .py и .llsp3,
 * загрузка в хаб Pybricks по Bluetooth.
 */
import { useRef } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';

// Редактор встроен в программу, а не грузится с CDN — работает и без интернета
self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
import { Atom, Bluetooth, Copy, Download, FileArchive, FolderOpen, Play, Square, Unplug } from 'lucide-react';
import { missionById } from '../../config/seasons/bioglow.js';
import { CODE_TARGETS } from '../../lib/CodeGenerator.js';
import { plural } from '../../lib/format.js';
import { Button, Segmented } from '../ui.jsx';

const HINTS = {
  pybricks:
    'Прошивка Pybricks: загрузите по Bluetooth кнопкой ниже или вставьте код на code.pybricks.com. Если робот поворачивает зеркально, поменяйте TURN_SIGN — он же задаёт сторону дуг.',
  spike:
    'Приложение LEGO SPIKE 3: скачайте .llsp3 и откройте его в приложении или вставьте код в Python-проект. Запускайте, пока хаб стоит неподвижно. Если поворот зеркальный, поменяйте YAW_SIGN.',
};

const VIEWS = [
  { id: 'python', label: 'Python' },
  { id: 'blocks', label: 'Блоки' },
];

const SCOPES = [
  { id: 'run', label: 'Этот заезд' },
  { id: 'master', label: 'Мастер-программа' },
  { id: 'custom', label: 'Свой код' },
];

const EDITABLE_OPTIONS = {
  minimap: { enabled: false },
  fontSize: 13,
  lineNumbersMinChars: 3,
  scrollBeyondLastLine: false,
  padding: { top: 12 },
  automaticLayout: true,
  tabSize: 4,
  insertSpaces: true,
};

const EDITOR_OPTIONS = {
  readOnly: true,
  domReadOnly: true,
  minimap: { enabled: false },
  fontSize: 13,
  lineNumbersMinChars: 3,
  scrollBeyondLastLine: false,
  renderLineHighlight: 'none',
  padding: { top: 12 },
  automaticLayout: true,
};

const cm = (mm) => `${Math.round(Math.abs(mm) / 10)} см`;

/** Текст и цвет блока для команды плана — в духе блоков движения SPIKE. */
function blockFor(c) {
  switch (c.type) {
    case 'turn':
      return { color: '#d0569c', text: `повернуть ${c.delta > 0 ? 'налево' : 'направо'} к курсу ${Math.round(c.relHeading)}°` };
    case 'straight':
      return { color: '#d0569c', text: `ехать ${c.distance >= 0 ? 'вперёд' : 'назад'} ${cm(c.distance)} · ${c.speed} мм/с` };
    case 'arc':
      return {
        color: '#d0569c',
        text: `дуга ${c.sweep > 0 ? 'налево' : 'направо'} ${Math.round(Math.abs(c.sweep))}° · радиус ${cm(c.radius)}${c.direction < 0 ? ' · назад' : ''}`,
      };
    case 'wall':
      return { color: '#d0569c', text: `ехать ${c.action.direction > 0 ? 'вперёд' : 'назад'}, пока не упрётся в борт; курс = ${Math.round(c.relHeading)}°` };
    case 'line':
      return { color: '#3e9c5a', text: `ехать ${c.action.direction > 0 ? 'вперёд' : 'назад'}, пока датчик не увидит чёрное (не дальше ${cm(c.action.max)})` };
    case 'motor':
      return { color: '#1e66c8', text: `мотор ${c.action.port}: ${c.action.degrees}° со скоростью ${c.action.speed}°/с` };
    case 'wait':
      return { color: '#ef8a2c', text: `ждать ${(c.action.ms / 1000).toFixed(1)} с` };
    default:
      return { color: '#5b6066', text: c.type };
  }
}

function RunBlocks({ run, index, master }) {
  let current = -1;
  return (
    <div className="mb-6">
      <div className="mb-1 inline-block rounded-t-xl rounded-br-md bg-hubyellow px-3 py-2 text-sm font-semibold text-ink">
        {master ? `заезд ${index + 1}: ${run.name || 'без названия'}` : 'когда программа запускается'}
      </div>
      {run.plan.commands.length === 0 && <p className="text-sm text-mute">Маршрут пуст.</p>}
      <div className="space-y-1">
        {run.plan.commands.map((c, i) => {
          const header = c.waypointIndex !== current;
          current = c.waypointIndex;
          const wp = run.waypoints[c.waypointIndex];
          const block = blockFor(c);
          return (
            <div key={i}>
              {header && (
                <p className="mt-3 text-xs text-mute">
                  Точка {c.waypointIndex + 1}
                  {wp?.mission ? ` · ${wp.mission} ${missionById[wp.mission]?.ru ?? ''}` : ''}
                </p>
              )}
              <div className="rounded-md px-3 py-2 text-sm font-medium text-white" style={{ background: block.color }}>
                {block.text}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BlocksView({ runs, master }) {
  return (
    <div className="absolute inset-0 overflow-y-auto px-4 py-4">
      {runs.map((run, i) => (
        <RunBlocks key={i} run={run} index={i} master={master} />
      ))}
      <p className="text-xs leading-relaxed text-mute">
        Блоки — наглядная запись того же плана для сборки программы в SPIKE App вручную. Формат блоков SPIKE закрытый, поэтому в
        файл выгружается Python-проект .llsp3.
      </p>
    </div>
  );
}

const HUB_STATUS = {
  idle: 'не подключён',
  connecting: 'подключаю…',
  connected: 'подключён',
  uploading: 'загружаю программу…',
};

/** Загрузка в хаб Pybricks по Bluetooth. */
function HubControls({ hub, code }) {
  if (!hub.supported) {
    return <p className="text-xs text-mute">Загрузка по Bluetooth работает в Chrome или Edge на компьютере.</p>;
  }
  const connected = hub.status === 'connected' || hub.status === 'uploading';
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-sm text-white">
          <Bluetooth size={15} className={connected ? 'text-azure' : 'text-mute'} aria-hidden />
          {connected ? hub.name : 'Хаб Pybricks'}
          <span className="text-xs text-mute">· {hub.running ? 'программа работает' : HUB_STATUS[hub.status]}</span>
        </span>
        <div className="ml-auto flex flex-wrap gap-1">
          {connected ? (
            <>
              <Button variant="primary" icon={Play} disabled={hub.status === 'uploading'} onClick={() => hub.upload(code)}>
                Загрузить и запустить
              </Button>
              <Button icon={Square} onClick={hub.stop}>
                Стоп
              </Button>
              <Button variant="icon" icon={Unplug} aria-label="Отключить хаб" title="Отключить хаб" onClick={hub.disconnect} />
            </>
          ) : (
            <Button icon={Bluetooth} disabled={hub.status === 'connecting'} onClick={hub.connect}>
              Подключить хаб
            </Button>
          )}
        </div>
      </div>
      {hub.status === 'uploading' && (
        <div className="h-1.5 overflow-hidden rounded-full bg-ink">
          <div className="h-full bg-azure" style={{ width: `${Math.round(hub.progress * 100)}%` }} />
        </div>
      )}
      {hub.error && <pre className="whitespace-pre-wrap rounded-md bg-magenta/10 px-3 py-2 text-xs text-magenta">{hub.error}</pre>}
      {hub.output && (
        <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap rounded-md bg-ink px-3 py-2 font-mono text-xs text-white">{hub.output}</pre>
      )}
    </div>
  );
}

export default function CodePanel({
  target,
  onTargetChange,
  scope,
  onScopeChange,
  runsCount,
  view,
  onViewChange,
  code,
  runs,
  onCopy,
  onDownload,
  onDownloadLlsp3,
  hub,
  onCodeChange,
  onOpenFile,
  onRunInSim,
  runNames = [],
  startRun,
  onStartRunChange,
}) {
  const master = scope === 'master';
  const custom = scope === 'custom';
  const fileRef = useRef(null);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b border-line px-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented value={scope} onChange={onScopeChange} options={SCOPES} />
          <Segmented value={target} onChange={onTargetChange} options={CODE_TARGETS.map((t) => ({ id: t.id, label: t.label }))} />
          <Segmented value={view} onChange={onViewChange} options={VIEWS} />
        </div>
        <div className="flex flex-wrap gap-1">
          <Button icon={Copy} onClick={onCopy}>
            Копировать
          </Button>
          <Button icon={Download} onClick={onDownload}>
            .py
          </Button>
          {target === 'spike' && (
            <Button icon={FileArchive} onClick={onDownloadLlsp3}>
              .llsp3
            </Button>
          )}
          {custom && (
            <>
              <Button icon={FolderOpen} onClick={() => fileRef.current?.click()}>
                Открыть .py
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".py,text/x-python,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onOpenFile(file);
                  e.target.value = '';
                }}
              />
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-azure/10 px-2 py-2">
          <Button icon={Atom} onClick={onRunInSim}>
            В симуляторе
          </Button>
          <label className="flex items-center gap-1.5 text-xs text-mute">
            старт из
            <select
              aria-label="С какого заезда стартовать"
              className="rounded bg-panel px-1 py-0.5 text-white"
              value={startRun}
              onChange={(e) => onStartRunChange(Number(e.target.value))}
            >
              {runNames.map((name, i) => (
                <option key={i} value={i}>
                  {i + 1}. {name}
                </option>
              ))}
            </select>
          </label>
          <span className="text-xs text-mute">
            {custom
              ? 'Ваша программа — Pybricks или SPIKE 3 — едет по физике; print() и ошибки — в консоли под столом.'
              : 'Этот код выполнится в физике точно так же, как на хабе.'}
          </span>
        </div>
        {master && (
          <p className="text-xs leading-relaxed text-mute">
            {runsCount} {plural(runsCount, 'заезд', 'заезда', 'заездов')} в одном файле, порядок — как на вкладке «Матч». Номер
            заезда на экране хаба;{' '}
            {target === 'pybricks'
              ? '← → выбор, центральная кнопка — старт, кнопка Bluetooth останавливает программу.'
              : 'левая кнопка — следующий заезд, правая — старт.'}{' '}
            После заезда номер сам переходит к следующему.
          </p>
        )}
        {!custom && <p className="text-xs leading-relaxed text-mute">{HINTS[target]}</p>}
        {target === 'pybricks' && <HubControls hub={hub} code={code} />}
      </div>

      {/* Monaco вычисляет размер по контейнеру — даём ему абсолютно позиционированную обёртку */}
      <div className="relative min-h-[320px] flex-1">
        {view === 'blocks' && !custom ? (
          <BlocksView runs={runs} master={master} />
        ) : (
          <div className="absolute inset-0">
            <Editor
              language="python"
              theme="vs-dark"
              value={code}
              onChange={custom ? (v) => onCodeChange(v ?? '') : undefined}
              options={custom ? EDITABLE_OPTIONS : EDITOR_OPTIONS}
              loading={<span className="text-sm text-mute">Загружаю редактор…</span>}
            />
          </div>
        )}
      </div>
    </div>
  );
}
