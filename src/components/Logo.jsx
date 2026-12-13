/**
 * Логотип Foxline: голова лисы в шестиграннике-колесе с маршрутом и словесный знак.
 * Картинка знака лежит в public/logo.svg (её же берут иконка окна и вкладки).
 */
export const LOGO_URL = `${import.meta.env.BASE_URL}logo.svg`;

export function LogoMark({ size = 40, className = '' }) {
  return <img src={LOGO_URL} width={size} height={size} alt="" draggable={false} className={`select-none ${className}`} />;
}

export default function Logo({ size = 64, subtitle = true, className = '' }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <LogoMark size={size} className="drop-shadow-[0_0_18px_rgba(76,217,123,0.35)]" />
      <div className="leading-none">
        <div className="font-display tracking-wide text-white" style={{ fontSize: size * 0.24 }}>
          FOXLINE
        </div>
        <div
          className="font-display bg-gradient-to-r from-[#5ee0f0] via-azure to-[#4cd97b] bg-clip-text tracking-wide text-transparent"
          style={{ fontSize: size * 0.5, lineHeight: 1 }}
        >
          ROBOT STUDIO
        </div>
        {subtitle && (
          <div className="mt-1 font-semibold uppercase tracking-[0.35em] text-mute" style={{ fontSize: Math.max(10, size * 0.14) }}>
            сезон BIOGLOW
          </div>
        )}
      </div>
    </div>
  );
}
