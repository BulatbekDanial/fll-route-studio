/**
 * Весь экран. В программе для компьютера — через окно Electron (F11 работает всегда,
 * состояние запоминается). В браузере — через Fullscreen API.
 */
import { useEffect, useState } from 'react';

const desktop = () => (typeof window !== 'undefined' ? window.fllDesktop : null);

export function toggleFullscreen() {
  if (desktop()?.toggleFullScreen) return desktop().toggleFullScreen();
  if (document.fullscreenElement) return document.exitFullscreen?.();
  return document.documentElement.requestFullscreen?.().catch(() => {});
}

export function useFullscreen() {
  const [on, setOn] = useState(() => Boolean(typeof document !== 'undefined' && document.fullscreenElement));
  useEffect(() => {
    const off = desktop()?.onFullScreen?.(setOn);
    desktop()?.isFullScreen?.().then((v) => setOn(Boolean(v)), () => {});
    const onChange = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      off?.();
      document.removeEventListener('fullscreenchange', onChange);
    };
  }, []);
  return on;
}
