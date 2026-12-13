/**
 * BrickLink Studio. В программе для Windows робот открывается прямо в Studio, а после
 * сохранения в Studio новая версия сама приходит в гараж (см. electron/main.cjs).
 * В браузере так нельзя: файл скачивается, его открывают в Studio и загружают обратно.
 */
export const STUDIO_DOWNLOAD = 'https://www.bricklink.com/v3/studio/download.page';

const desktop = () => (typeof window !== 'undefined' ? window.fllDesktop : null);
export const canOpenStudio = () => Boolean(desktop()?.openInStudio);

/** robot: { id, fileName, file: Blob }. Возвращает { ok, error?, browser? }. */
export async function openInStudio(robot) {
  const bytes = new Uint8Array(await robot.file.arrayBuffer());
  if (canOpenStudio()) {
    try {
      return await desktop().openInStudio({ id: robot.id, fileName: robot.fileName, bytes });
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }
  const url = URL.createObjectURL(new Blob([bytes]));
  const a = document.createElement('a');
  a.href = url;
  a.download = robot.fileName || `${robot.name}.io`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return { ok: false, browser: true };
}

/** Подписка на сохранения из Studio: cb({ id, bytes, mtime }). */
export const onStudioChanged = (cb) => desktop()?.onStudioChanged?.(cb) ?? (() => {});
