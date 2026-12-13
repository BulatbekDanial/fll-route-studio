/**
 * Фон раздела — фото с соревнований FLL. Фото команды лежат в public/brand/photos/
 * (в репозиторий не входят); если их нет — снимок нашей арены из public/menu/.
 * Фото затемнено и размыто, поверх — цветовой градиент сезона, чтобы текст читался.
 */
import { useState } from 'react';

const BASE = import.meta.env.BASE_URL;
export const PHOTOS = {
  hall: `${BASE}brand/photos/hall.jpg`,
  banner: `${BASE}brand/photos/banner.jpg`,
  table: `${BASE}brand/photos/table.jpg`,
};
const FALLBACK = { hall: 'menu/arena.jpg', banner: 'menu/arena.jpg', table: 'menu/training.jpg' };

export default function PhotoBackdrop({ photo = 'hall', dim = 0.38, blur = 4, position = 'center', className = '' }) {
  const [src, setSrc] = useState(PHOTOS[photo]);
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <img
        src={src}
        alt=""
        draggable={false}
        onError={() => setSrc((s) => (s === PHOTOS[photo] ? `${BASE}${FALLBACK[photo]}` : s))}
        className="absolute inset-0 h-full w-full scale-110 object-cover"
        style={{ objectPosition: position, filter: `blur(${blur}px) brightness(${dim}) saturate(1.1)` }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_60%_at_70%_45%,rgb(34_216_194/0.14),transparent_70%),linear-gradient(180deg,rgb(4_7_6/0.55),rgb(4_7_6/0.15)_35%,rgb(4_7_6/0.85))]" />
    </div>
  );
}
