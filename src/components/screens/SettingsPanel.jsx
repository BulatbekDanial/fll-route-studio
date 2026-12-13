/**
 * Настройки игры поверх меню: графика, звук, команда, свои картинки для арены.
 * Официальные логотипы сезона команда скачивает сама (FIRST: Season brand downloads)
 * и загружает сюда — программа их не рисует и не распространяет.
 */
import { useRef, useState } from 'react';
import { Globe, ImagePlus, Monitor, Trash2, Users, Volume2, X } from 'lucide-react';
import { BANNER_SLOTS, QUALITY, imageFileToDataUrl, setBanner, updateSettings, useSettings } from '../../state/settingsStore.js';
import { setSound, sfx, soundOn } from '../../lib/sfx.js';
import { LANGS, useT } from '../../lib/i18n.js';

function Section({ icon: Icon, title, children }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 font-display text-sm uppercase tracking-widest text-[#c6de94]">
        <Icon size={16} aria-hidden /> {title}
      </h3>
      {children}
    </section>
  );
}

function BannerSlot({ slot, src, onError }) {
  const input = useRef(null);
  const { t } = useT();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2.5">
      <div className="grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-white">
        {src ? <img src={src} alt="" className="max-h-full max-w-full object-contain" /> : <ImagePlus size={20} className="text-black/30" aria-hidden />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{t(`slot.${slot.id}`)}</p>
        <p className="truncate text-xs text-white/50">{t(`slot.${slot.id}.hint`)}</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,image/webp"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            const url = await imageFileToDataUrl(file);
            if (!setBanner(slot.id, url)) onError(t('settings.tooBig'));
          } catch (err) {
            onError(err.message);
          }
        }}
      />
      <button type="button" className="rounded-lg border border-white/15 px-3 py-1.5 text-sm hover:bg-white/10" onClick={() => input.current?.click()}>
        {src ? t('settings.replace') : t('settings.upload')}
      </button>
      {src && (
        <button type="button" aria-label={t('settings.remove')} className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white" onClick={() => setBanner(slot.id, null)}>
          <Trash2 size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}

export default function SettingsPanel({ team, onTeam, onClose }) {
  const settings = useSettings();
  const [sound, setSoundState] = useState(soundOn);
  const [error, setError] = useState('');
  const { t, lang } = useT();

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="game-panel fade-up max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center">
          <h2 className="flex-1 font-display text-2xl uppercase tracking-wide">{t('settings.title')}</h2>
          <button type="button" aria-label={t('settings.close')} className="rounded-lg p-2 hover:bg-white/10" onClick={onClose}>
            <X size={20} aria-hidden />
          </button>
        </div>

        <div className="space-y-6">
          <Section icon={Globe} title={t('settings.language')}>
            <div className="grid grid-cols-2 gap-2">
              {LANGS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => updateSettings({ lang: l.id })}
                  className={`rounded-xl border p-3 text-left font-semibold transition ${lang === l.id ? 'border-[#22d8c2] bg-[#22d8c2]/15' : 'border-white/10 hover:bg-white/5'}`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </Section>

          <Section icon={Monitor} title={t('settings.graphics')}>
            <div className="grid gap-2 sm:grid-cols-2">
              {QUALITY.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    sfx.click();
                    updateSettings({ quality: q.id, qualityAuto: false });
                  }}
                  className={`rounded-xl border p-3 text-left transition ${settings.quality === q.id ? 'border-[#22d8c2] bg-[#22d8c2]/15' : 'border-white/10 hover:bg-white/5'}`}
                >
                  <p className="font-semibold">{t(`q.${q.id}`)}</p>
                  <p className="text-xs text-white/55">{t(`q.${q.id}.hint`)}</p>
                </button>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={settings.qualityAuto !== false} onChange={(e) => updateSettings({ qualityAuto: e.target.checked })} />
              {t('settings.autoQuality')}
            </label>
          </Section>

          <Section icon={Volume2} title={t('settings.sound')}>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={sound}
                  onChange={(e) => {
                    setSound(e.target.checked);
                    setSoundState(e.target.checked);
                  }}
                />
                {t('settings.sound.on')}
              </label>
              <label className="flex flex-1 items-center gap-3 text-sm">
                {t('settings.volume')}
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  className="flex-1 accent-[#22d8c2]"
                  onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
                  onPointerUp={() => sfx.tick()}
                />
              </label>
            </div>
          </Section>

          <Section icon={Users} title={t('settings.team')}>
            <input
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-semibold outline-none focus:border-[#22d8c2]"
              value={team}
              maxLength={24}
              placeholder={t('settings.team.placeholder')}
              onChange={(e) => onTeam(e.target.value)}
            />
          </Section>

          <Section icon={ImagePlus} title={t('settings.logos')}>
            <p className="text-sm leading-relaxed text-white/60">{t('settings.logos.note')}</p>
            <div className="space-y-2">
              {BANNER_SLOTS.map((slot) => (
                <BannerSlot key={slot.id} slot={slot} src={settings.banners[slot.id]} onError={setError} />
              ))}
            </div>
            {error && <p className="text-sm text-[#ff8a99]">{error}</p>}
          </Section>
        </div>
      </div>
    </div>
  );
}
