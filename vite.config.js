import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 'mpa' отключает SPA-фолбэк: для отсутствующей детали LDraw сервер вернёт 404,
  // а не index.html. Иначе LDrawLoader пытается разобрать HTML как деталь и падает.
  appType: 'mpa',
  // физика и MicroPython работают в фоновом потоке, он грузит модули по частям
  worker: { format: 'es' },
  // MicroPython использует await на верхнем уровне модуля — нужны браузеры 2022+
  build: { target: 'es2022' },
  // MicroPython ищет свой .wasm рядом — не даём Vite предварительно собирать пакет
  optimizeDeps: { exclude: ['@micropython/micropython-webassembly-pyscript'] },
});
