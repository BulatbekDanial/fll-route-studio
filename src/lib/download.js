/** Скачивание текста как файла прямо из браузера. */
export function downloadText(filename, text, type = 'text/plain') {
  downloadBlob(filename, new Blob([text], { type: `${type};charset=utf-8` }));
}

/** Имя файла из названия маршрута: буквы любых алфавитов, цифры, «-» и «_». */
export function safeFileName(name, fallback = 'route') {
  const cleaned = String(name ?? '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_-]/gu, '');
  return cleaned || fallback;
}

/** Скачивание готового Blob. */
export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
