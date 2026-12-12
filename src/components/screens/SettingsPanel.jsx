/**
 * Настройки игры поверх меню: графика, звук, команда, свои картинки для арены.
 * Официальные логотипы сезона команда скачивает сама (FIRST: Season brand downloads)
 * и загружает сюда — программа их не рисует и не распространяет.
 */
import { useRef, useState } from 'react';
import { ImagePlus, Monitor, Trash2, Users, Volume2, X } from 'lucide-react';
import { BANNER_SLOTS, QUALITY, imageFileToDataUrl, setBanner, updateSettings, useSettings } from '../../state/settingsStore.js';
import { setSound, sfx, soundOn } from '../../lib/sfx.js';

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
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2.5">
      <div className="grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-white">
        {src ? <img src={src} alt="" className="max-h-full max-w-full object-contain" /> : <ImagePlus size={20} className="text-black/30" aria-hidden />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{slot.label}</p>
        <p className="truncate text-xs text-white/50">{slot.hint}</p>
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
            if (!setBanner(slot.id, url)) onError('Не хватило места для картинки — попробуйте файл поменьше.');
          } catch (err) {
            onError(err.message);
          }
        }}
      />
      <button type="button" className="rounded-lg border border-white/15 px-3 py-1.5 text-sm hover:bg-white/10" onClick={() => input.current?.click()}>
        {src ? 'Заменить' : 'Загрузить'}
      </button>
      {src && (
        <button type="button" aria-label="Убрать" className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white" onClick={() => setBanner(slot.id, null)}>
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

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="game-panel fade-up max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center">
          <h2 className="flex-1 font-display text-2xl uppercase tracking-wide">Настройки</h2>
          <button type="button" aria-label="Закрыть" className="rounded-lg p-2 hover:bg-white/10" onClick={onClose}>
            <X size={20} aria-hidden />
          </button>
        </div>

        <div className="space-y-6">
          <Section icon={Monitor} title="Графика">
            <div className="grid gap-2 sm:grid-cols-3">
              {QUALITY.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    sfx.click();
                    updateSettings({ quality: q.id });
                  }}
                  className={`rounded-xl border p-3 text-left transition ${settings.quality === q.id ? 'border-[#22d8c2] bg-[#22d8c2]/15' : 'border-white/10 hover:bg-white/5'}`}
                >
                  <p className="font-semibold">{q.label}</p>
                  <p className="text-xs text-white/55">{q.hint}</p>
                </button>
              ))}
            </div>
          </Section>

          <Section icon={Volume2} title="Звук">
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
                Звуки включены
              </label>
              <label className="flex flex-1 items-center gap-3 text-sm">
                Громкость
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

          <Section icon={Users} title="Команда">
            <input
              className="w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-semibold outline-none focus:border-[#22d8c2]"
              value={team}
              maxLength={24}
              placeholder="Название команды"
              onChange={(e) => onTeam(e.target.value)}
            />
          </Section>

          <Section icon={ImagePlus} title="Логотипы на арене">
            <p className="text-sm leading-relaxed text-white/60">
              Картинки встают на табло, баннеры, пит команды и ролл-апы у столов. Официальные логотипы сезона зарегистрированная
              команда может скачать на firstinspires.org (раздел Season brand downloads) и использовать в своих материалах по
              правилам FIRST: без изменений, с названием команды рядом. PNG с прозрачным фоном смотрится лучше всего.
            </p>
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
