/**
 * Проект SPIKE App 3 (.llsp3) с Python-программой.
 * Это zip: manifest.json (описание проекта), projectbody.json ({ main: код }) и icon.svg.
 * Файл открывается в приложении SPIKE как обычный Python-проект — без копирования кода вручную.
 */
import JSZip from 'jszip';

const ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60">
<rect width="60" height="60" rx="10" fill="#1d2023"/>
<rect x="18" y="12" width="24" height="10" rx="3" fill="#36aebf"/>
<rect x="8" y="20" width="44" height="28" rx="5" fill="#36aebf"/>
</svg>`;

export async function buildLlsp3(code, name) {
  const now = new Date().toISOString();
  const manifest = {
    type: 'python',
    appType: 'llsp3',
    autoDelete: false,
    created: now,
    id: `frs${Date.now().toString(36)}`,
    lastsaved: now,
    size: new TextEncoder().encode(code).length,
    name,
    slotIndex: 0,
    workspaceX: 0,
    workspaceY: 0,
    zoomLevel: 0.5,
    hardware: { python: { type: 'flipper' } },
    state: { canvasDrawerOpen: true },
    extraFiles: [],
  };
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest));
  zip.file('projectbody.json', JSON.stringify({ main: code }));
  zip.file('icon.svg', ICON);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
