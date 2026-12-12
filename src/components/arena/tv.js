/**
 * Большой экран арены в стиле сезона BIOGLOW: шапка турнира, карточка команды (с её
 * логотипом, если загружен), крупный таймер с кольцом, очки, плашки выполненных миссий.
 * tv: { team, robot, countdown, remaining, total, score, status, missions: [{id, points}] }
 * img: { app, team, event } — загруженные Image (могут отсутствовать).
 */
import { BIO, FLAGS, MONO, UI, brand, glowLeaves } from './textures.js';

const pad = (n) => String(n).padStart(2, '0');
const clock = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
const ready = (img) => img?.complete && img.naturalWidth > 0;

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Подобрать размер шрифта, чтобы строка влезла. */
function fit(g, text, maxWidth, size, font) {
  let s = size;
  g.font = font(s);
  while (g.measureText(text).width > maxWidth && s > 18) {
    s -= 4;
    g.font = font(s);
  }
}

/** Картинка, вписанная в прямоугольник с сохранением пропорций. */
function contain(g, img, x, y, w, h) {
  const k = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const iw = img.naturalWidth * k;
  const ih = img.naturalHeight * k;
  g.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

function card(g, x, y, w, h, accent) {
  roundRect(g, x, y, w, h, 26);
  const bg = g.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, 'rgba(44,85,53,0.55)');
  bg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = bg;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = accent;
  g.stroke();
}

export function drawTv(g, tv, w, h, img = {}) {
  const status = tv.status ?? 'ready';
  const total = tv.total ?? 150;
  const remaining = Math.max(0, tv.remaining ?? total);
  const hot = status === 'run' && remaining <= 30;
  const accent = hot ? '#ff5d73' : BIO.teal;

  // фон: тёмный лес и светящиеся листья
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0b1a12');
  bg.addColorStop(1, '#010302');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  glowLeaves(g, w, h, 40);
  const glow = g.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.45, w * 0.45);
  glow.addColorStop(0, hot ? 'rgba(255,93,115,0.28)' : 'rgba(34,216,194,0.22)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);

  // шапка
  const head = g.createLinearGradient(0, 0, w, 0);
  head.addColorStop(0, BIO.forest);
  head.addColorStop(0.5, '#0d2a1a');
  head.addColorStop(1, BIO.forest);
  g.fillStyle = head;
  g.fillRect(0, 0, w, 100);
  const band = g.createLinearGradient(0, 0, w, 0);
  band.addColorStop(0, BIO.teal);
  band.addColorStop(0.5, BIO.lime);
  band.addColorStop(1, BIO.orchid);
  g.fillStyle = band;
  g.fillRect(0, 100, w, 6);
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const eventLogo = ready(img.event) ? img.event : ready(img.app) ? img.app : null;
  if (eventLogo) contain(g, eventLogo, 22, 12, 180, 78);
  const tx = eventLogo ? 220 : 30;
  g.fillStyle = '#ffffff';
  g.font = brand(52);
  g.fillText('BIOGLOW', tx, 40);
  g.font = brand(26, 700);
  g.fillStyle = BIO.lime;
  g.fillText('ЧЕМПИОНАТ ЦЕНТРАЛЬНОЙ АЗИИ · АСТАНА', tx, 78);
  g.textAlign = 'right';
  g.font = brand(40);
  g.fillStyle = '#ffffff';
  g.fillText('РОБОТ-ИГРА · СТОЛ 1', w - 30, 42);
  if (status === 'run') {
    g.fillStyle = '#ff4d5e';
    g.beginPath();
    g.arc(w - 170, 79, 10, 0, Math.PI * 2);
    g.fill();
    g.font = `800 28px ${UI}`;
    g.fillText('В ЭФИРЕ', w - 30, 80);
  } else {
    g.font = `700 26px ${UI}`;
    g.fillStyle = '#b9c9bd';
    g.fillText('МАТЧ 1 · КВАЛИФИКАЦИЯ', w - 30, 80);
  }

  // карточка команды
  card(g, 40, 145, 390, 470, 'rgba(34,216,194,0.7)');
  g.textAlign = 'left';
  if (ready(img.team)) {
    roundRect(g, 70, 170, 330, 150, 18);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fill();
    contain(g, img.team, 80, 178, 310, 134);
  } else {
    g.save();
    g.translate(70, 180);
    g.scale(0.4, 0.4);
    FLAGS.kz(g, 512, 256);
    g.restore();
    g.fillStyle = '#b9c9bd';
    g.font = `700 26px ${UI}`;
    g.fillText('Казахстан', 290, 230);
  }
  g.fillStyle = BIO.teal;
  g.font = `800 24px ${UI}`;
  g.fillText('КОМАНДА', 70, 360);
  g.fillStyle = '#fff';
  const team = (tv.team ?? '').toUpperCase();
  fit(g, team, 330, 60, (s) => brand(s));
  g.fillText(team, 70, 410);
  g.fillStyle = BIO.teal;
  g.font = `800 24px ${UI}`;
  g.fillText('РОБОТ', 70, 480);
  g.fillStyle = '#fff';
  fit(g, tv.robot ?? '', 330, 44, (s) => `700 ${s}px ${UI}`);
  g.fillText(tv.robot ?? '', 70, 528);

  // карточка очков
  card(g, w - 430, 145, 390, 470, 'rgba(198,222,148,0.8)');
  g.textAlign = 'center';
  g.fillStyle = BIO.lime;
  g.font = `800 26px ${UI}`;
  g.fillText('ОЧКИ', w - 235, 195);
  g.font = brand(210);
  g.fillStyle = '#ffffff';
  g.shadowColor = BIO.green;
  g.shadowBlur = 34;
  g.fillText(String(tv.score ?? 0), w - 235, 345);
  g.shadowBlur = 0;
  const done = (tv.missions ?? []).filter((m) => /^M\d/.test(m.id)).length;
  g.font = `700 28px ${UI}`;
  g.fillStyle = '#b9c9bd';
  g.fillText(`миссий: ${done}`, w - 235, 480);
  g.fillText('максимум 520', w - 235, 525);

  // центр: кольцо времени и таймер
  const cx = w / 2;
  const cy = 360;
  const R = 230;
  g.lineWidth = 22;
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.stroke();
  if (status === 'countdown' && tv.countdown) {
    g.strokeStyle = BIO.yellow;
    g.shadowColor = BIO.yellow;
    g.shadowBlur = 30;
    g.beginPath();
    g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + (tv.countdown / 3) * Math.PI * 2);
    g.stroke();
    g.fillStyle = BIO.yellow;
    g.font = brand(300);
    g.fillText(String(tv.countdown), cx, cy + 10);
    g.shadowBlur = 0;
    g.font = brand(40);
    g.fillStyle = '#fff';
    g.fillText('ПРИГОТОВИТЬСЯ', cx, cy + R + 60);
  } else {
    g.strokeStyle = accent;
    g.shadowColor = accent;
    g.shadowBlur = 24;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + (remaining / total) * Math.PI * 2);
    g.stroke();
    g.lineCap = 'butt';
    // отметка 0:30
    const a30 = -Math.PI / 2 + (30 / total) * Math.PI * 2;
    g.fillStyle = BIO.yellow;
    g.beginPath();
    g.arc(cx + Math.cos(a30) * R, cy + Math.sin(a30) * R, 9, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = hot ? '#ff8a99' : '#ffffff';
    g.font = `800 150px ${MONO}`;
    g.shadowBlur = 36;
    g.fillText(clock(Math.ceil(remaining)), cx, cy + 6);
    g.shadowBlur = 0;
    const label = { ready: 'ГОТОВЫ К МАТЧУ', run: 'МАТЧ ИДЁТ', end: 'МАТЧ ОКОНЧЕН' }[status] ?? '';
    g.font = brand(44);
    g.fillStyle = status === 'end' ? BIO.yellow : BIO.lime;
    g.fillText(label, cx, cy + 120);
  }

  // нижняя строка: выполненные миссии или ценности
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.fillRect(0, h - 110, w, 110);
  g.fillStyle = band;
  g.fillRect(0, h - 110, w, 4);
  const chips = (tv.missions ?? []).filter((m) => /^M\d/.test(m.id));
  g.textAlign = 'left';
  if (!chips.length) {
    g.font = brand(34, 700);
    g.fillStyle = '#d6e6d0';
    g.fillText(
      status === 'end' ? 'Миссии не засчитаны — до следующего матча!' : 'ОТКРЫТИЕ · ИННОВАЦИИ · ВЛИЯНИЕ · ИНКЛЮЗИЯ · КОМАНДА · ВЕСЕЛЬЕ',
      40,
      h - 54,
    );
  } else {
    let x = 40;
    chips.slice(0, 10).forEach((m, i) => {
      const text = `${m.id}  +${m.points}`;
      g.font = `800 30px ${UI}`;
      const tw = g.measureText(text).width + 36;
      roundRect(g, x, h - 85, tw, 58, 29);
      g.fillStyle = [BIO.forest, '#1c4a5a', '#4a2a4c'][i % 3];
      g.fill();
      g.fillStyle = '#ffffff';
      g.fillText(text, x + 18, h - 55);
      x += tw + 14;
    });
  }
}

/** Боковые экраны: сезон (или логотип турнира) и город. */
export function drawSidePanel(g, w, h, side, eventImg) {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, side === 'left' ? BIO.forest : '#0e3b45');
  bg.addColorStop(1, '#010302');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  glowLeaves(g, w, h, 24);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (side === 'left') {
    if (ready(eventImg)) {
      roundRect(g, 40, 80, w - 80, 360, 24);
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.fill();
      contain(g, eventImg, 60, 100, w - 120, 320);
    } else {
      g.fillStyle = '#ffffff';
      g.shadowColor = BIO.teal;
      g.shadowBlur = 30;
      g.font = brand(130);
      g.fillText('BIO', w / 2, 180);
      g.fillText('GLOW', w / 2, 320);
      g.shadowBlur = 0;
    }
    g.font = brand(44, 700);
    g.fillStyle = BIO.lime;
    g.fillText('сезон 2026–2027', w / 2, 520);
    g.font = brand(34, 700);
    g.fillStyle = BIO.orchid;
    g.fillText('экосистемы мира', w / 2, 590);
  } else {
    g.save();
    g.translate(60, 90);
    g.scale((w - 120) / 512, (w - 120) / 512);
    FLAGS.kz(g, 512, 256);
    g.restore();
    g.fillStyle = '#ffffff';
    g.font = brand(110);
    g.fillText('АСТАНА', w / 2, 430);
    g.font = brand(40, 700);
    g.fillStyle = BIO.lime;
    g.fillText('Центральная Азия', w / 2, 510);
    g.fillStyle = BIO.yellow;
    g.font = brand(140);
    g.fillText('2027', w / 2, 660);
  }
}
