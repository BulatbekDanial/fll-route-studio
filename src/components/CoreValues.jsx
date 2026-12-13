/**
 * Базовые ценности FIRST LEGO League — то, что судьи оценивают у команды наравне с роботом.
 * compact — одна строка значков (Робогейм), иначе — плашки с подписями (меню).
 */
import { Handshake, Lightbulb, PartyPopper, Search, Sparkles, Users } from 'lucide-react';
import { useT } from '../lib/i18n.js';

const VALUES = [
  { id: 'discovery', icon: Search, color: '#3fe3cf' },
  { id: 'innovation', icon: Lightbulb, color: '#f0e973' },
  { id: 'impact', icon: Sparkles, color: '#9be15d' },
  { id: 'inclusion', icon: Users, color: '#d59cd6' },
  { id: 'teamwork', icon: Handshake, color: '#5ea8ff' },
  { id: 'fun', icon: PartyPopper, color: '#ff9a5c' },
];

export default function CoreValues({ compact = false, className = '' }) {
  const { t } = useT();
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} aria-label={t('cv.title')}>
      {!compact && <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.3em] text-white/45">{t('cv.title')}</span>}
      {VALUES.map(({ id, icon: Icon, color }) => (
        <span
          key={id}
          title={t(`cv.${id}.hint`)}
          className={`flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 ${compact ? 'px-2 py-1' : 'px-2.5 py-1'} text-[11px] font-semibold uppercase tracking-wider text-white/80`}
        >
          <Icon size={12} style={{ color }} aria-hidden />
          {t(`cv.${id}`)}
        </span>
      ))}
    </div>
  );
}
