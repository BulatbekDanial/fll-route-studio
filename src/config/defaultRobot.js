/**
 * Робот по умолчанию — база с площадкой под насадки из файла Studio
 * «FLL Robot and base for attachment» (автор starsimple, команда Navy Sharks).
 * В .io лежит model2.ldr со всеми деталями, поэтому библиотека LDraw не нужна.
 * Файл (public/robots/navy-sharks.io) в публичный репозиторий не входит — модель чужая;
 * без него показывается простая модель-заглушка с теми же размерами.
 */
export const DEFAULT_ROBOT_NAME = 'Navy Sharks';
export const DEFAULT_ROBOT_CREDIT = 'модель: starsimple (Navy Sharks), Studio';
export const DEFAULT_ROBOT_URL = `${import.meta.env.BASE_URL}robots/navy-sharks.io`;

let pending = null;

/** Файл робота по умолчанию как File (грузится один раз). */
export function loadDefaultRobotFile() {
  pending ??= fetch(DEFAULT_ROBOT_URL)
    .then((r) => {
      // без файла сервер может отдать index.html — это тоже «нет файла»
      if (!r.ok || /html/i.test(r.headers.get('content-type') ?? '')) throw new Error(`нет ${DEFAULT_ROBOT_URL}`);
      return r.blob();
    })
    .then((blob) => new File([blob], 'navy-sharks.io'))
    .catch((e) => {
      pending = null;
      throw e;
    });
  return pending;
}
