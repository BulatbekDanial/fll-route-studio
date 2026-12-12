/**
 * Подключение к хабу Pybricks по Bluetooth: живёт в App, чтобы не рваться при смене вкладок.
 */
import { useCallback, useRef, useState } from 'react';
import { bluetoothSupported, PybricksHub } from '../lib/pybricksBle.js';

export function usePybricksHub() {
  const hubRef = useRef(null);
  const [state, setState] = useState({ status: 'idle', name: '', progress: 0, error: null, running: false });
  const [output, setOutput] = useState('');
  const patch = (p) => setState((s) => ({ ...s, ...p }));

  const connect = useCallback(async () => {
    patch({ status: 'connecting', error: null });
    try {
      const hub = new PybricksHub({
        onOutput: (text) => setOutput((o) => (o + text).slice(-4000)),
        onStatus: ({ running }) => patch({ running }),
        onDisconnect: () => {
          hubRef.current = null;
          patch({ status: 'idle', running: false });
        },
      });
      await hub.connect();
      hubRef.current = hub;
      patch({ status: 'connected', name: hub.name });
    } catch (error) {
      // NotFoundError — пользователь закрыл окно выбора устройства
      patch({ status: 'idle', error: error.name === 'NotFoundError' ? null : error.message });
    }
  }, []);

  const upload = useCallback(async (code) => {
    if (!hubRef.current) return;
    patch({ status: 'uploading', progress: 0, error: null });
    setOutput('');
    try {
      await hubRef.current.upload(code, (progress) => patch({ progress }));
      patch({ status: 'connected' });
    } catch (error) {
      patch({ status: hubRef.current ? 'connected' : 'idle', error: error.message });
    }
  }, []);

  const stop = useCallback(() => hubRef.current?.stop(), []);
  const disconnect = useCallback(() => hubRef.current?.disconnect(), []);
  const clearOutput = useCallback(() => setOutput(''), []);

  return { ...state, output, supported: bluetoothSupported(), connect, upload, stop, disconnect, clearOutput };
}
