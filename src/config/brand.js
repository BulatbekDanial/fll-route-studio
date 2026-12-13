/**
 * Картинки турнира и команды по умолчанию. Файлы лежат в public/brand/ — эту папку
 * команда кладёт сама (в публичный репозиторий она не попадает: логотипы FIRST, LEGO
 * и спонсоров принадлежат их владельцам). Нет файла — место остаётся пустым.
 * Картинки, загруженные в настройках, важнее этих.
 */
const BASE = `${import.meta.env.BASE_URL}brand/`;

export const BRAND = {
  teamLogo: `${BASE}team-fox.png`,
  event: `${BASE}first-kz.png`,
  fll: `${BASE}fll.png`,
  season: `${BASE}bioglow.png`,
  first: `${BASE}first.png`,
  ustem: `${BASE}ustem-banner.png`,
  sponsors: `${BASE}sponsors.png`,
  teamXBanner: `${BASE}team-xbanner.jpg`,
  teamSide: `${BASE}team-side.jpg`,
};

/** Слоты настроек с подстановкой картинок по умолчанию. */
export function withBrand(banners = {}) {
  return {
    team: banners.team || BRAND.teamLogo,
    event: banners.event || BRAND.event,
    sponsor1: banners.sponsor1 || BRAND.fll,
    sponsor2: banners.sponsor2 || BRAND.season,
  };
}
