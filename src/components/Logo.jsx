/**
 * Логотип FIRST ROUTE: буква R, проложенная как маршрут робота (старт → повороты → цель), и словесный знак.
 * Картинка знака лежит в public/logo.svg (её же берут иконка окна и вкладки).
 */
export const LOGO_URL = `${import.meta.env.BASE_URL}logo.svg`;

export function LogoMark({ size = 40, className = '' }) {
  return <img src={LOGO_URL} width={size} height={size} alt="" draggable={false} className={`select-none ${className}`} />;
}

export default function Logo({ size = 64, subtitle = true, className = '' }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <LogoMark size={size} className="drop-shadow-[0_0_14px_rgba(63,227,207,0.25)]" />
      <div className="leading-none">
        <div className="font-display tracking-[0.12em]" style={{ fontSize: size * 0.36, lineHeight: 1 }}>
          <span className="text-white">FIRST</span>{' '}
          <span className="bg-gradient-to-r from-[#3fe3cf] to-[#9be15d] bg-clip-text text-transparent">ROUTE</span>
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
