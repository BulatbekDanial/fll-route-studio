/**
 * Характеристики робота для гаража — как в играх при выборе машины. Это оценки по
 * размерам и составу, а не замеры: скорость — по диаметру колёс при 1000 °/с,
 * манёвренность — по диагонали корпуса, устойчивость — колея к высоте,
 * насадки — моторы сверх двух ходовых.
 */
const clamp = (v) => Math.max(0.05, Math.min(1, v));
const plural = (n, one, few, many) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  return m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};

export function robotStats({ dimensions, wheels, motors, massG }) {
  const d = wheels?.diameter;
  const speed = d ? (Math.PI * d * 1000) / 360 : null; // мм/с
  const diag = dimensions ? Math.hypot(dimensions.length, dimensions.width) : null;
  const track = wheels?.track;
  return [
    { id: 'speed', label: 'Скорость', value: speed ? `${Math.round(speed)} мм/с` : '—', bar: speed ? clamp(speed / 900) : 0 },
    { id: 'agility', label: 'Манёвренность', value: diag ? `${Math.round(diag)} мм диагональ` : '—', bar: diag ? clamp(1 - (diag - 140) / 260) : 0 },
    {
      id: 'stability',
      label: 'Устойчивость',
      value: track && dimensions ? `колея ${Math.round(track)} мм` : '—',
      bar: track && dimensions ? clamp(track / (dimensions.height * 2.2)) : 0,
    },
    { id: 'tools', label: 'Насадки', value: motors != null ? `${Math.max(0, motors - 2)} ${plural(Math.max(0, motors - 2), 'мотор', 'мотора', 'моторов')}` : '—', bar: motors != null ? clamp((motors - 2) / 2) : 0 },
    { id: 'mass', label: 'Масса', value: massG ? `≈ ${massG} г` : '—', bar: massG ? clamp(massG / 1400) : 0 },
  ];
}
