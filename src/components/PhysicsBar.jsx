/**
 * Панель под столом в режиме физики: время, что делает робот, очки по физике, перемотка
 * записанного прогона и консоль (print() программы, ошибки, «упёрся»).
 */
import { useEffect, useRef, useState } from 'react';
import { Atom, ChevronDown, ChevronUp, Pause, Play } from 'lucide-react';
import { describeCommand } from '../lib/pathPlanner.js';
import { Button } from './ui.jsx';

const formatTime = (t) => `${t.toFixed(1)} с`;
const KIND_CLASS = { out: 'text-white', err: 'text-magenta', event: 'text-hubyellow', info: 'text-azure' };

export default function PhysicsBar({ session, info, playing, points, onPlayToggle, onSeek }) {
  const [consoleOpen, setConsoleOpen] = useState(true);
  const logRef = useRef(null);
  const logs = info?.logs ?? [];
  const shown = logs.filter((l) => l.t <= (info?.time ?? 0) + 1e-6 || info?.finished);
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [shown.length]);

  if (!session) {
    return (
      <Shell>
        <span className="text-mute">
          Физика: робот и модели сталкиваются, детали двигаются. «Прогон» — маршрут из планировщика; на вкладке «Код» — «В симуляторе» для
          своей программы.
        </span>
      </Shell>
    );
  }
  if (!info) {
    return (
      <Shell>
        <span className="text-mute">{session.mode === 'code' ? 'Запускаю программу: MicroPython и физика…' : 'Собираю мир: хитбоксы моделей и робота…'}</span>
      </Shell>
    );
  }

  const command = session.mode === 'route' ? session.runs[info.runIndex]?.plan.commands[info.commandIndex] : null;
  const stalls = logs.filter((l) => l.kind === 'event');
  const status = info.end?.reason === 'error' && info.finished
    ? `Ошибка${info.end.line ? ` в строке ${info.end.line}` : ''}`
    : info.finished
      ? info.end?.reason === 'time'
        ? 'Время матча вышло'
        : 'Прогон закончен'
      : command
        ? describeCommand(command)
        : session.mode === 'code'
          ? 'программа работает'
          : '…';

  return (
    <div className="pointer-events-auto mx-auto max-w-2xl space-y-1.5 rounded-lg border border-line bg-panel/95 px-3 py-2 text-xs tabular-nums shadow-lg backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Atom size={16} className="text-azure" aria-hidden />
        {session.mode === 'route' && session.runs.length > 1 && <span className="text-mute">{session.runs[info.runIndex]?.name}</span>}
        <span className={info.end?.reason === 'error' && info.finished ? 'font-semibold text-magenta' : info.finished ? 'text-hubyellow' : 'font-semibold text-azure'}>
          {status}
        </span>
        {stalls.length > 0 && (
          <span className="text-magenta" title={stalls.map((e) => `${formatTime(e.t)}: ${e.text}`).join('\n')}>
            упёрся: {stalls.length}
          </span>
        )}
        <span className="text-mute">
          по физике: <b className="text-white">{points}</b> очков
        </span>
        {info.computing && <span className="text-mute">считаю: {formatTime(info.computed)}…</span>}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="icon" icon={playing && !info.finished ? Pause : Play} aria-label={playing && !info.finished ? 'Пауза' : 'Смотреть'} onClick={onPlayToggle} />
        <input
          type="range"
          min={0}
          max={Math.max(0.01, info.computed)}
          step={0.01}
          value={Math.min(info.time, info.computed)}
          aria-label="Время записанного прогона"
          className="h-1.5 flex-1 cursor-pointer accent-azure"
          onChange={(e) => onSeek(Number(e.target.value))}
        />
        <span className="w-24 shrink-0 text-right text-mute">
          <span className="text-white">{formatTime(info.time)}</span> / {formatTime(info.computed)}
        </span>
        {logs.length > 0 && (
          <Button variant="icon" icon={consoleOpen ? ChevronDown : ChevronUp} aria-label={consoleOpen ? 'Скрыть консоль' : 'Показать консоль'} onClick={() => setConsoleOpen((o) => !o)} />
        )}
      </div>
      {consoleOpen && logs.length > 0 && (
        <div ref={logRef} className="max-h-32 overflow-y-auto rounded-md bg-ink px-2 py-1.5 font-mono text-[11px] leading-relaxed" aria-label="Консоль программы">
          {shown.map((l, i) => (
            <div key={i} className={KIND_CLASS[l.kind] ?? 'text-white'}>
              <span className="mr-2 text-mute">{formatTime(l.t)}</span>
              {l.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Shell({ children }) {
  return (
    <div className="pointer-events-auto mx-auto flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-panel/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <Atom size={16} className="text-azure" aria-hidden />
      {children}
    </div>
  );
}
