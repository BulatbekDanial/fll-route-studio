/**
 * Текстуры арены, нарисованные на canvas: флаги стран Центральной Азии (упрощённо),
 * силуэт Астаны на заднике, бегущая строка LED-бортов, юбки столов, баннер трибуны.
 */
import * as THREE from 'three';

export const DISPLAY = '"Russo One", "Exo 2", sans-serif';
export const UI = '"Exo 2", system-ui, sans-serif';
export const MONO = '"JetBrains Mono", ui-monospace, monospace';
/** Фирменный шрифт сезона — Roboto Black Italic (по гайду FIRST CANOPY). */
export const brand = (size, weight = 900) => `italic ${weight} ${size}px Roboto, "Exo 2", sans-serif`;

/** Палитра BIOGLOW из гайда сезона 2026–2027. */
export const BIO = {
  lime: '#c6de94',
  green: '#70a334',
  yellow: '#f0e973',
  black: '#000000',
  forest: '#2c5535',
  teal: '#22d8c2',
  orchid: '#d59cd6',
};

export function canvasTexture(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  draw(c.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData.canvas = c;
  return t;
}

function star(g, x, y, r, points = 5, inner = 0.45) {
  g.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

function crescent(g, x, y, r, color, bg, dx) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = bg;
  g.beginPath();
  g.arc(x + dx, y, r * 0.85, 0, Math.PI * 2);
  g.fill();
}

/** Флаги 2:1 (512 × 256), без мелких деталей — так их видно издалека. */
export const FLAGS = {
  kz(g, w, h) {
    g.fillStyle = '#00afca';
    g.fillRect(0, 0, w, h);
    const gold = '#fec50c';
    // орнамент у древка
    g.fillStyle = gold;
    for (let y = 8; y < h; y += 36) {
      g.beginPath();
      g.moveTo(22, y);
      g.quadraticCurveTo(48, y + 8, 30, y + 18);
      g.quadraticCurveTo(48, y + 28, 22, y + 34);
      g.quadraticCurveTo(36, y + 18, 22, y);
      g.fill();
    }
    // солнце с лучами
    const cx = w * 0.5;
    const cy = h * 0.42;
    for (let i = 0; i < 32; i += 1) {
      const a = (i / 32) * Math.PI * 2;
      g.save();
      g.translate(cx, cy);
      g.rotate(a);
      g.beginPath();
      g.moveTo(-4, 40);
      g.lineTo(0, 62);
      g.lineTo(4, 40);
      g.fill();
      g.restore();
    }
    g.beginPath();
    g.arc(cx, cy, 34, 0, Math.PI * 2);
    g.fill();
    // парящая птица — упрощённые крылья
    g.beginPath();
    g.moveTo(cx - 110, cy + 70);
    g.quadraticCurveTo(cx - 40, cy + 40, cx, cy + 78);
    g.quadraticCurveTo(cx + 40, cy + 40, cx + 110, cy + 70);
    g.quadraticCurveTo(cx + 40, cy + 62, cx, cy + 96);
    g.quadraticCurveTo(cx - 40, cy + 62, cx - 110, cy + 70);
    g.fill();
  },
  uz(g, w, h) {
    const s = h / 3;
    g.fillStyle = '#0099b5';
    g.fillRect(0, 0, w, s);
    g.fillStyle = '#fff';
    g.fillRect(0, s, w, s);
    g.fillStyle = '#1eb53a';
    g.fillRect(0, 2 * s, w, s);
    g.fillStyle = '#ce1126';
    g.fillRect(0, s - 4, w, 6);
    g.fillRect(0, 2 * s - 2, w, 6);
    crescent(g, 60, s / 2, 30, '#fff', '#0099b5', 12);
    g.fillStyle = '#fff';
    const rows = [3, 4, 5];
    rows.forEach((n, r) =>
      Array.from({ length: n }, (_, i) => star(g, 200 - (n - 1 - i) * 26 + 26 * (5 - n), 22 + r * 24, 8)),
    );
  },
  kg(g, w, h) {
    g.fillStyle = '#e8112d';
    g.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    g.fillStyle = '#ffef00';
    for (let i = 0; i < 40; i += 1) {
      g.save();
      g.translate(cx, cy);
      g.rotate((i / 40) * Math.PI * 2);
      g.beginPath();
      g.moveTo(-3, 50);
      g.lineTo(0, 86);
      g.lineTo(3, 50);
      g.fill();
      g.restore();
    }
    g.beginPath();
    g.arc(cx, cy, 52, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#e8112d';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(cx, cy, 30, 0, Math.PI * 2);
    g.stroke();
    [-14, 0, 14].forEach((d) => {
      g.beginPath();
      g.moveTo(cx - 28, cy + d);
      g.quadraticCurveTo(cx, cy + d - 18, cx + 28, cy + d);
      g.stroke();
    });
  },
  tj(g, w, h) {
    g.fillStyle = '#cc0000';
    g.fillRect(0, 0, w, h * (2 / 7));
    g.fillStyle = '#fff';
    g.fillRect(0, h * (2 / 7), w, h * (3 / 7));
    g.fillStyle = '#006600';
    g.fillRect(0, h * (5 / 7), w, h * (2 / 7));
    g.fillStyle = '#f8c300';
    const cx = w / 2;
    const cy = h / 2 + 8;
    g.beginPath();
    g.moveTo(cx - 26, cy + 10);
    g.lineTo(cx - 30, cy - 10);
    g.lineTo(cx - 12, cy);
    g.lineTo(cx, cy - 18);
    g.lineTo(cx + 12, cy);
    g.lineTo(cx + 30, cy - 10);
    g.lineTo(cx + 26, cy + 10);
    g.closePath();
    g.fill();
    for (let i = 0; i < 7; i += 1) {
      const a = Math.PI + (i / 6) * Math.PI;
      star(g, cx + Math.cos(a) * 54, cy - 8 + Math.sin(a) * 36, 7);
    }
  },
  tm(g, w, h) {
    g.fillStyle = '#00843d';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d22630';
    g.fillRect(48, 0, 72, h);
    for (let i = 0; i < 5; i += 1) {
      const y = 26 + i * 50;
      g.fillStyle = '#f5f5f5';
      g.beginPath();
      g.moveTo(84, y - 18);
      g.lineTo(108, y);
      g.lineTo(84, y + 18);
      g.lineTo(60, y);
      g.fill();
      g.fillStyle = '#d22630';
      g.fillRect(78, y - 6, 12, 12);
      g.fillStyle = '#ffc72c';
      g.fillRect(81, y - 3, 6, 6);
    }
    crescent(g, 190, 60, 32, '#fff', '#00843d', 14);
    g.fillStyle = '#fff';
    [
      [232, 30],
      [252, 52],
      [256, 80],
      [240, 104],
      [222, 78],
    ].forEach(([x, y]) => star(g, x, y, 8));
  },
};

export const flagTexture = (code) => canvasTexture(512, 256, FLAGS[code]);

/** Задник: вечернее небо и силуэт Астаны (Байтерек, Хан Шатыр, Ак Орда, пирамида). */
export function skylineTexture() {
  return canvasTexture(2048, 768, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#060b1a');
    sky.addColorStop(0.55, '#123a63');
    sky.addColorStop(0.8, '#1f7a8c');
    sky.addColorStop(1, '#3fbf8a');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 160; i += 1) {
      const x = (i * 977) % w;
      const y = (i * 563) % (h * 0.45);
      g.fillRect(x, y, 2, 2);
    }
    const base = h - 40;
    g.fillStyle = '#04070c';
    // дальние дома
    for (let x = 0; x < w; x += 46) {
      const hh = 60 + ((x * 37) % 140);
      g.fillRect(x, base - hh, 40, hh + 40);
    }
    // Хан Шатыр — наклонный шатёр
    g.beginPath();
    g.moveTo(260, base);
    g.quadraticCurveTo(420, base - 120, 470, base - 330);
    g.lineTo(482, base - 345);
    g.quadraticCurveTo(560, base - 140, 700, base);
    g.fill();
    // пирамида
    g.beginPath();
    g.moveTo(1540, base);
    g.lineTo(1650, base - 210);
    g.lineTo(1760, base);
    g.fill();
    // Ак Орда — купол и шпиль
    g.fillRect(1240, base - 150, 200, 150);
    g.beginPath();
    g.arc(1340, base - 150, 60, Math.PI, 0);
    g.fill();
    g.fillRect(1336, base - 300, 8, 100);
    // Байтерек — ствол, «крона» и золотой шар
    const bx = 920;
    g.beginPath();
    g.moveTo(bx - 34, base);
    g.lineTo(bx - 8, base - 330);
    g.lineTo(bx + 8, base - 330);
    g.lineTo(bx + 34, base);
    g.fill();
    for (let i = -4; i <= 4; i += 1) {
      g.beginPath();
      g.moveTo(bx + i * 3, base - 320);
      g.quadraticCurveTo(bx + i * 26, base - 380, bx + i * 9, base - 440);
      g.lineWidth = 7;
      g.strokeStyle = '#04070c';
      g.stroke();
    }
    const glow = g.createRadialGradient(bx, base - 430, 4, bx, base - 430, 90);
    glow.addColorStop(0, 'rgba(255,214,102,0.9)');
    glow.addColorStop(1, 'rgba(255,214,102,0)');
    g.fillStyle = glow;
    g.fillRect(bx - 90, base - 520, 180, 180);
    g.fillStyle = '#ffd666';
    g.beginPath();
    g.arc(bx, base - 430, 34, 0, Math.PI * 2);
    g.fill();
    // огни окон
    g.fillStyle = 'rgba(255,220,150,0.55)';
    for (let i = 0; i < 260; i += 1) {
      const x = (i * 131) % w;
      const y = base - 20 - ((i * 71) % 150);
      g.fillRect(x, y, 4, 3);
    }
    g.fillStyle = '#04070c';
    g.fillRect(0, base, w, 40);
  });
}

/** Бегущая строка LED-борта: длинная полоса, которую сдвигаем по offset.x. */
export function ledTexture(items) {
  const t = canvasTexture(4096, 128, (g, w, h) => {
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, w, h);
    const colors = [BIO.teal, BIO.lime, BIO.yellow, BIO.orchid, '#ffffff'];
    let x = 30;
    let i = 0;
    g.textBaseline = 'middle';
    while (x < w) {
      const text = items[i % items.length];
      g.font = brand(76);
      g.fillStyle = colors[i % colors.length];
      g.fillText(text, x, h / 2 + 4);
      x += g.measureText(text).width + 40;
      g.fillStyle = BIO.green;
      star(g, x, h / 2, 16, 4, 0.35);
      x += 56;
      i += 1;
    }
    // точки светодиодов
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
    for (let xx = 0; xx < w; xx += 4) g.fillRect(xx, 0, 1, h);
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Юбка стола: чёрная с биолюминесцентными листьями и надписью сезона. */
export function skirtTexture(label, sub = 'BIOGLOW') {
  return canvasTexture(2048, 320, (g, w, h) => {
    g.fillStyle = '#050807';
    g.fillRect(0, 0, w, h);
    glowLeaves(g, w, h, 46);
    const band = g.createLinearGradient(0, 0, w, 0);
    band.addColorStop(0, BIO.teal);
    band.addColorStop(0.5, BIO.lime);
    band.addColorStop(1, BIO.orchid);
    g.fillStyle = band;
    g.fillRect(0, 0, w, 10);
    g.fillRect(0, h - 10, w, 10);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = BIO.teal;
    g.shadowBlur = 28;
    g.fillStyle = '#ffffff';
    g.font = brand(120);
    g.fillText(sub, w / 2, h / 2 - 22);
    g.shadowBlur = 0;
    g.font = brand(46, 700);
    g.fillStyle = BIO.lime;
    g.fillText(label, w / 2, h / 2 + 70);
  });
}

/** Светящиеся листья и споры — фон для оформления BIOGLOW. */
export function glowLeaves(g, w, h, count) {
  const colors = [BIO.teal, BIO.lime, BIO.orchid, BIO.green];
  for (let i = 0; i < count; i += 1) {
    const x = (i * 211.7) % w;
    const y = (i * 97.3) % h;
    const r = 18 + ((i * 13) % 30);
    const c = colors[i % colors.length];
    g.save();
    g.translate(x, y);
    g.rotate(i * 1.7);
    g.globalAlpha = 0.22;
    g.shadowColor = c;
    g.shadowBlur = 20;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(-r, 0);
    g.quadraticCurveTo(0, -r * 0.6, r, 0);
    g.quadraticCurveTo(0, r * 0.6, -r, 0);
    g.fill();
    g.restore();
  }
  g.globalAlpha = 1;
  g.shadowBlur = 0;
}

/** Баннер на ограждении трибуны: команда, флаг, кричалка. */
export function standBannerTexture(team) {
  return canvasTexture(2048, 200, (g, w, h) => {
    const parts = [
      ['#00afca', '#fec50c', 'ҚАЗАҚСТАН'],
      [BIO.forest, '#ffffff', team.toUpperCase()],
      ['#050807', BIO.teal, 'ВПЕРЁД, РОБОТ!'],
      [BIO.orchid, '#1a0d1b', 'BIOGLOW'],
      [BIO.green, BIO.yellow, 'АСТАНА'],
    ];
    const seg = w / parts.length;
    parts.forEach(([bg, fg, text], i) => {
      g.fillStyle = bg;
      g.fillRect(i * seg, 0, seg, h);
      g.fillStyle = fg;
      g.font = brand(76);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, i * seg + seg / 2, h / 2 + 4, seg - 40);
    });
  });
}

/** Вывеска: чёрная с рамкой сезона и надписью Roboto Black Italic. */
export function signTexture(text, sub) {
  return canvasTexture(1024, 256, (g, w, h) => {
    g.fillStyle = '#050807';
    g.fillRect(0, 0, w, h);
    glowLeaves(g, w, h, 10);
    const band = g.createLinearGradient(0, 0, w, 0);
    band.addColorStop(0, BIO.teal);
    band.addColorStop(0.5, BIO.lime);
    band.addColorStop(1, BIO.orchid);
    g.strokeStyle = band;
    g.lineWidth = 8;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.font = brand(sub ? 92 : 110);
    g.shadowColor = BIO.teal;
    g.shadowBlur = 22;
    g.fillText(text, w / 2, sub ? 100 : h / 2 + 6, w - 60);
    if (sub) {
      g.shadowBlur = 0;
      g.font = brand(40, 700);
      g.fillStyle = BIO.lime;
      g.fillText(sub, w / 2, 192, w - 60);
    }
  });
}

/** Подвесной номер стола, как над столами на турнире. */
export function tableSignTexture(text) {
  return canvasTexture(1024, 384, (g, w, h) => {
    g.fillStyle = '#050807';
    g.fillRect(0, 0, w, h);
    glowLeaves(g, w, h, 14);
    g.strokeStyle = BIO.teal;
    g.lineWidth = 10;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.shadowColor = BIO.teal;
    g.shadowBlur = 30;
    g.font = brand(170);
    g.fillText(text, w / 2, h / 2 + 10);
  });
}

/** Задник пита команды: цвет команды, город и название. */
export function pitTexture({ team, city, color }) {
  return canvasTexture(1024, 768, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, color);
    bg.addColorStop(1, '#050807');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    glowLeaves(g, w, h, 18);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, h * 0.62, w, h * 0.38);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.font = brand(team.length > 10 ? 96 : 130);
    g.fillText(team.toUpperCase(), w / 2, h * 0.34, w - 60);
    g.font = brand(64, 700);
    g.fillStyle = BIO.lime;
    g.fillText(city.toUpperCase(), w / 2, h * 0.8);
  });
}

/** Картинка пользователя (data URL) → текстура; пока грузится — прозрачная. */
export function imageTexture(dataUrl) {
  const t = new THREE.Texture();
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const img = new Image();
  img.onload = () => {
    t.image = img;
    t.needsUpdate = true;
  };
  img.src = dataUrl;
  return t;
}
