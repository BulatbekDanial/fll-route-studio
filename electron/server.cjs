/**
 * Локальный сервер программы: отдаёт собранный сайт (dist) и библиотеку LDraw.
 * Через http, а не file://, — так работают фоновые потоки, WASM и загрузка деталей.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ldr': 'text/plain; charset=utf-8',
  '.dat': 'text/plain; charset=utf-8',
  '.mpd': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/** Файл внутри root или null — запрос не может выйти за пределы папки. */
function resolveInside(root, urlPath) {
  const target = path.resolve(root, `.${urlPath}`);
  return target === root || target.startsWith(root + path.sep) ? target : null;
}

/**
 * @param distDir  папка со сборкой сайта
 * @param ldrawDir () => папка библиотеки LDraw или null
 * @returns Promise<{ server, url }>
 */
function startServer(distDir, ldrawDir) {
  const root = path.resolve(distDir);
  const server = http.createServer((req, res) => {
    let urlPath;
    try {
      urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    let file;
    if (urlPath.startsWith('/ldraw/')) {
      const lib = ldrawDir();
      file = lib ? resolveInside(path.resolve(lib), urlPath.slice('/ldraw'.length)) : null;
    } else {
      file = resolveInside(root, urlPath === '/' ? '/index.html' : urlPath);
    }
    if (!file) {
      res.writeHead(404).end();
      return;
    }
    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) {
        // детали LDraw ищутся по нескольким путям — 404 здесь норма, не index.html
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(file).pipe(res);
    });
  });
  // Постоянный порт: от адреса зависит хранилище браузера (гараж, проекты, код).
  // Случайный порт при каждом запуске «терял» бы все сохранения.
  const ports = [47391, 47392, 47393, 47394, 47395];
  return new Promise((resolve, reject) => {
    const tryPort = (i) => {
      server.once('error', (err) => (err.code === 'EADDRINUSE' && i + 1 < ports.length ? tryPort(i + 1) : reject(err)));
      server.listen(ports[i], '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${ports[i]}/` }));
    };
    tryPort(0);
  });
}

module.exports = { startServer };
