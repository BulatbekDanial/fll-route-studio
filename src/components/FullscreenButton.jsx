/** Кнопка «весь экран» (то же делает F11). */
import { Maximize2, Minimize2 } from 'lucide-react';
import { toggleFullscreen, useFullscreen } from '../lib/fullscreen.js';

export default function FullscreenButton({ className = '', label }) {
  const on = useFullscreen();
  const Icon = on ? Minimize2 : Maximize2;
  const title = label ?? (on ? 'Выйти из полноэкранного режима (F11)' : 'Во весь экран (F11)');
  return (
    <button type="button" aria-label={title} title={title} onClick={() => toggleFullscreen()} className={className}>
      <Icon size={18} aria-hidden />
    </button>
  );
}
