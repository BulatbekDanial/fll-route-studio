/**
 * Оформление зала по фото регионального турнира FIRST в Казахстане (Актобе, 2026):
 * синие подвесные баннеры со слоганами, белые полотна с казахским орнаментом
 * «қошқар мүйіз», фиолетовый «WELCOME», голубой пресс-волл с силуэтами деревьев и птиц.
 * Все надписи на арене — на английском. Логотипов здесь нет: их место занимают
 * картинки, загруженные командой в настройках (передаются как Image).
 */
import { canvasTexture } from './textures.js';

export const EVENT = {
  blue: '#2a6fd6',
  blueDark: '#1b4fa8',
  sky: '#5bbfdc',
  skyDeep: '#2f8fb3',
  purple: '#6b2f8f',
  violet: '#8a3fb5',
  white: '#ffffff',
};

const HEAD = (size) => `italic 900 ${size}px Roboto, "Exo 2", sans-serif`;
const BODY = (size, w = 700) => `${w} ${size}px Roboto, "Exo 2", sans-serif`;

const ready = (img) => img?.complete && img.naturalWidth > 0;

function contain(g, img, x, y, w, h) {
  const k = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  g.drawImage(img, x + (w - img.naturalWidth * k) / 2, y + (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
}

/** Тканевая фактура: лёгкие складки и плетение, чтобы баннер не был идеально плоским. */
function fabric(g, w, h, alpha = 0.06) {
  for (let x = 0; x < w; x += 3) {
    g.fillStyle = `rgba(0,0,0,${(Math.sin(x * 0.9) * 0.5 + 0.5) * alpha * 0.4})`;
    g.fillRect(x, 0, 1, h);
  }
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
  grad.addColorStop(0.3, 'rgba(255,255,255,0.03)');
  grad.addColorStop(0.55, `rgba(0,0,0,${alpha * 0.8})`);
  grad.addColorStop(0.8, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, `rgba(0,0,0,${alpha})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
}

/** Синий вертикальный баннер со слоганом; сверху и снизу — места под логотипы. */
export function sloganBanner(lines, { top, bottom } = {}) {
  return canvasTexture(512, 1280, (g, w, h) => {
    g.fillStyle = EVENT.blue;
    g.fillRect(0, 0, w, h);
    if (ready(top)) contain(g, top, 60, 70, w - 120, 150);
    if (ready(bottom)) contain(g, bottom, 90, h - 210, w - 180, 120);
    g.fillStyle = EVENT.white;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = Math.min(118, Math.floor(3400 / Math.max(...lines.map((l) => l.length * 8 + 40))));
    g.font = HEAD(size);
    const lh = size * 1.02;
    const y0 = h / 2 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => g.fillText(l, w / 2, y0 + i * lh, w - 70));
    fabric(g, w, h);
  });
}

/** Узор «қошқар мүйіз» (бараньи рога): пара спиралей, зеркально. */
function ramHorns(g, cx, cy, s, color) {
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = s * 0.16;
  g.lineCap = 'round';
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx, cy + s * 0.9);
    g.bezierCurveTo(cx + side * s * 0.1, cy + s * 0.2, cx + side * s * 0.9, cy + s * 0.1, cx + side * s * 0.85, cy - s * 0.55);
    g.bezierCurveTo(cx + side * s * 0.8, cy - s * 1.0, cx + side * s * 0.25, cy - s * 0.95, cx + side * s * 0.3, cy - s * 0.55);
    g.bezierCurveTo(cx + side * s * 0.35, cy - s * 0.3, cx + side * s * 0.6, cy - s * 0.4, cx + side * s * 0.55, cy - s * 0.6);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(cx, cy - s * 0.5);
  g.lineTo(cx + s * 0.16, cy - s * 0.15);
  g.lineTo(cx, cy + s * 0.2);
  g.lineTo(cx - s * 0.16, cy - s * 0.15);
  g.closePath();
  g.fill();
}

/** Белое полотно с фиолетовым орнаментом и кисточками. */
export function ornamentBanner() {
  return canvasTexture(256, 1280, (g, w, h) => {
    g.fillStyle = '#f7f5f8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = EVENT.purple;
    g.fillRect(0, 0, w, 14);
    g.fillRect(0, h - 14, w, 14);
    g.fillRect(10, 0, 6, h);
    g.fillRect(w - 16, 0, 6, h);
    for (let y = 150; y < h - 60; y += 230) {
      ramHorns(g, w / 2, y, 70, EVENT.purple);
      ramHorns(g, w / 2, y + 115, 34, EVENT.violet);
    }
    fabric(g, w, h, 0.04);
  });
}

/** Фиолетовый косой баннер WELCOME. */
export function welcomeBanner() {
  return canvasTexture(512, 1280, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, EVENT.violet);
    grad.addColorStop(1, EVENT.purple);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2 + 40, h / 2);
    g.rotate(-Math.PI / 2);
    g.fillStyle = EVENT.white;
    g.font = BODY(150, 500);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Welcome', 0, 0);
    g.restore();
    g.font = BODY(34, 700);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    g.textAlign = 'center';
    g.fillText('ASTANA', w / 2, 90);
    fabric(g, w, h);
  });
}

function acacia(g, x, base, s, color) {
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineWidth = s * 0.07;
  g.beginPath();
  g.moveTo(x, base);
  g.quadraticCurveTo(x + s * 0.05, base - s * 0.5, x - s * 0.05, base - s * 0.85);
  g.stroke();
  [
    [-0.35, -0.8],
    [0.3, -0.85],
  ].forEach(([dx, dy]) => {
    g.lineWidth = s * 0.04;
    g.beginPath();
    g.moveTo(x, base - s * 0.55);
    g.quadraticCurveTo(x + dx * s * 0.5, base - s * 0.7, x + dx * s, base + dy * s);
    g.stroke();
  });
  // плоские кроны из пятен листвы
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * Math.PI;
    const cx = x + Math.cos(a) * s * 0.75 * (0.6 + ((i * 37) % 10) / 25);
    const cy = base - s * 0.92 - Math.sin(a) * s * 0.22;
    g.beginPath();
    g.ellipse(cx, cy, s * 0.16, s * 0.09, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function bird(g, x, y, s) {
  g.beginPath();
  g.moveTo(x - s, y - s * 0.2);
  g.quadraticCurveTo(x - s * 0.4, y - s * 0.55, x, y);
  g.quadraticCurveTo(x + s * 0.4, y - s * 0.55, x + s, y - s * 0.2);
  g.quadraticCurveTo(x + s * 0.4, y - s * 0.2, x, y + s * 0.15);
  g.quadraticCurveTo(x - s * 0.4, y - s * 0.2, x - s, y - s * 0.2);
  g.fill();
}

/** Пресс-волл: голубой фон, диагональные линии, деревья, птицы, название турнира, полоса партнёров. */
export function backdropArt(logos = [], sponsors = null) {
  return canvasTexture(2048, 1024, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#6cc9e3');
    grad.addColorStop(1, EVENT.sky);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 3;
    for (let x = -h; x < w; x += 140) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + h * 0.9, 0);
      g.stroke();
    }
    // полоса партнёров: загруженные логотипы или пустые плашки
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(0, 40, w, 90);
    const slots = 8;
    for (let i = 0; i < slots; i += 1) {
      const x = 260 + i * ((w - 520) / (slots - 1));
      const img = logos[i % Math.max(1, logos.length)];
      if (ready(img)) contain(g, img, x - 80, 50, 160, 70);
      else {
        g.fillStyle = 'rgba(16,40,60,0.35)';
        g.fillRect(x - 60, 75, 120, 18);
      }
    }
    const tree = EVENT.skyDeep;
    acacia(g, 170, h + 20, 520, tree);
    acacia(g, 470, h + 40, 360, tree);
    g.fillStyle = tree;
    g.fillRect(0, h - 70, 640, 70);
    g.fillStyle = '#1f5d78';
    [
      [1480, 330, 52],
      [1400, 360, 30],
      [1330, 345, 22],
      [1270, 365, 18],
      [1560, 300, 26],
    ].forEach(([x, y, s]) => bird(g, x, y, s));
    g.fillStyle = '#12232e';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = HEAD(118);
    g.fillText('CENTRAL ASIA', w / 2 + 120, 470);
    g.fillText('ROBOTICS CHAMPIONSHIP', w / 2 + 120, 600);
    g.font = HEAD(130);
    g.fillText('ASTANA 2027', w / 2 + 120, 740);
    g.font = BODY(44, 700);
    g.fillStyle = '#12232e';
    g.fillText('FLL CHALLENGE · BIOGLOW SEASON', w / 2 + 120, 860);
    // полоса спонсоров внизу
    if (ready(sponsors)) {
      g.fillStyle = '#ffffff';
      g.fillRect(700, h - 130, w - 760, 110);
      contain(g, sponsors, 720, h - 122, w - 800, 94);
    }
  });
}

/** Табличка на стойке: белая с синей рамкой. */
export function plaque(text, sub) {
  return canvasTexture(1024, 320, (g, w, h) => {
    g.fillStyle = EVENT.blue;
    g.fillRect(0, 0, w, h);
    g.fillStyle = EVENT.white;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = HEAD(sub ? 130 : 160);
    g.fillText(text, w / 2, sub ? 130 : h / 2 + 8, w - 60);
    if (sub) {
      g.font = BODY(52);
      g.fillText(sub, w / 2, 250, w - 60);
    }
  });
}
