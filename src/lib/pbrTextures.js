/**
 * Процедурные PBR-текстуры (без файлов): цвет, карта нормалей, шероховатость.
 * Всё рисуется на canvas из бесшовного шума один раз и кэшируется.
 *
 *  marble()  — полированный каменный пол с прожилками и швами плитки (как в атриуме)
 *  plywood() — светлая фанера бортов стола: волокна, сучки
 *  velvet()  — плотная ткань юбки стола: переплетение нитей
 *  plastic() — микрорельеф пластика LEGO: царапины, отпечатки, пыль (только шероховатость и нормали)
 *  metal()   — шлифованный металл ферм
 *  concrete()— бетон и краска трибун
 */
import * as THREE from 'three';

const cache = new Map();

/* ------------------------------ шум ------------------------------ */

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Бесшовный value-шум: сетка period × period, повторяется по краям. */
function makeNoise(period, seed) {
  const r = rng(seed);
  const grid = Float32Array.from({ length: period * period }, r);
  const at = (x, y) => grid[((y % period) + period) % period * period + (((x % period) + period) % period)];
  return (u, v) => {
    const x = u * period;
    const y = v * period;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

/** Фрактальный шум из нескольких октав (u, v в 0..1, бесшовно). */
function fbm(octaves, base, seed) {
  const layers = Array.from({ length: octaves }, (_, i) => makeNoise(base * 2 ** i, seed + i * 101));
  return (u, v) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    for (const n of layers) {
      sum += n(u, v) * amp;
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
}

/* ------------------------- сборка текстур ------------------------- */

function texture(canvas, { srgb = false, repeat = [1, 1] } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/**
 * Пробегает по пикселям: fn(u, v) → { h, r, g, b, rough } (h — высота для нормалей).
 * Возвращает canvas цвета, нормалей и шероховатости.
 */
function bake(size, fn, normalStrength = 2) {
  const n = size * size;
  const height = new Float32Array(n);
  const color = new Uint8ClampedArray(n * 4);
  const rough = new Uint8ClampedArray(n * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const p = fn(x / size, y / size);
      height[i] = p.h ?? 0;
      color[i * 4] = p.r ?? 255;
      color[i * 4 + 1] = p.g ?? 255;
      color[i * 4 + 2] = p.b ?? 255;
      color[i * 4 + 3] = 255;
      const ro = Math.max(0, Math.min(255, (p.rough ?? 0.5) * 255));
      rough[i * 4] = 255; // R — AO (без затенения)
      rough[i * 4 + 1] = ro; // G — шероховатость
      rough[i * 4 + 2] = 0;
      rough[i * 4 + 3] = 255;
    }
  }
  const normal = new Uint8ClampedArray(n * 4);
  const h = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * normalStrength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * normalStrength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      normal[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      normal[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      normal[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      normal[i + 3] = 255;
    }
  }
  const toCanvas = (data) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    c.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
    return c;
  };
  return { color: toCanvas(color), normal: toCanvas(normal), rough: toCanvas(rough) };
}

function set(key, size, fn, { normalStrength, colorMap = true } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = bake(size, fn, normalStrength);
  const result = {
    map: colorMap ? texture(c.color, { srgb: true }) : null,
    normalMap: texture(c.normal),
    roughnessMap: texture(c.rough),
  };
  cache.set(key, result);
  return result;
}

/** Копия набора с другим повтором (у каждого материала свой масштаб). */
export function withRepeat(textures, rx, ry = rx) {
  const out = {};
  for (const [k, t] of Object.entries(textures)) {
    if (!t) continue;
    const c = t.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    out[k] = c;
  }
  return out;
}

/* ------------------------------ наборы ------------------------------ */

/** Полированный светлый камень: прожилки, крапинки, швы плитки 2 × 2 на текстуру. */
export function marble() {
  const veins = fbm(5, 3, 11);
  const speck = makeNoise(96, 7);
  return set('marble', 512, (u, v) => {
    const t = veins(u, v);
    const vein = Math.pow(1 - Math.abs(Math.sin((u * 3 + v * 1.5 + t * 4.5) * Math.PI)), 12);
    const s = speck(u, v);
    // швы между плитками
    const gu = Math.min(u % 0.5, 0.5 - (u % 0.5));
    const gv = Math.min(v % 0.5, 0.5 - (v % 0.5));
    const grout = Math.min(gu, gv) < 0.003;
    const base = 222 - t * 34 - vein * 70 + (s - 0.5) * 14;
    if (grout) return { r: 150, g: 140, b: 128, h: -1, rough: 0.8 };
    return { r: base + 8, g: base, b: base - 12, h: vein * 0.15, rough: 0.12 + t * 0.12 + vein * 0.08 };
  }, { normalStrength: 1.5 });
}

/** Берёзовая фанера: волокна вдоль U, редкие сучки. */
export function plywood() {
  const grain = fbm(4, 4, 23);
  const fine = makeNoise(256, 5);
  return set('plywood', 512, (u, v) => {
    const w = grain(u * 0.25, v * 2);
    const ring = 0.5 + 0.5 * Math.sin((v * 40 + w * 12) * Math.PI);
    const f = fine(u, v);
    const knot = Math.max(0, 1 - Math.hypot(u - 0.3, (v - 0.62) * 3) * 18);
    const tone = 0.82 - ring * 0.08 - knot * 0.3 + (f - 0.5) * 0.04;
    return { r: 232 * tone, g: 196 * tone, b: 150 * tone, h: ring * 0.3 + knot, rough: 0.55 + ring * 0.12 };
  }, { normalStrength: 1.2 });
}

/** Плотная ткань: мелкое переплетение и ворс. */
export function velvet() {
  const nap = fbm(4, 8, 31);
  return set('velvet', 512, (u, v) => {
    const weave = (Math.sin(u * 512 * Math.PI) * Math.sin(v * 512 * Math.PI)) * 0.5 + 0.5;
    const n = nap(u, v);
    const k = 0.85 + n * 0.25 - weave * 0.05;
    return { r: 255 * k, g: 255 * k, b: 255 * k, h: weave * 0.5 + n * 0.6, rough: 0.75 + n * 0.2 };
  }, { normalStrength: 1.4 });
}

/** Микрорельеф пластика: царапины, отпечатки пальцев, пыль. Только нормали и шероховатость. */
export function plastic() {
  const smudge = fbm(4, 4, 41);
  const dust = makeNoise(200, 43);
  const r = rng(77);
  const scratches = Array.from({ length: 70 }, () => ({ x: r(), y: r(), a: r() * Math.PI, l: 0.04 + r() * 0.18 }));
  return set(
    'plastic',
    512,
    (u, v) => {
      let s = 0;
      for (const c of scratches) {
        const dx = u - c.x;
        const dy = v - c.y;
        const along = dx * Math.cos(c.a) + dy * Math.sin(c.a);
        const across = -dx * Math.sin(c.a) + dy * Math.cos(c.a);
        if (Math.abs(along) < c.l && Math.abs(across) < 0.0012) s = 1;
      }
      const sm = smudge(u, v);
      const d = dust(u, v) > 0.93 ? 1 : 0;
      return { h: -s * 0.6 + sm * 0.1, rough: 0.28 + sm * 0.22 + s * 0.25 + d * 0.3 };
    },
    { normalStrength: 1, colorMap: false },
  );
}

/** Шлифованный металл: продольные риски. */
export function metal() {
  const streak = fbm(3, 2, 53);
  const fine = makeNoise(256, 57);
  return set('metal', 256, (u, v) => {
    const s = streak(u * 0.05, v * 4) * 0.7 + fine(u * 0.1, v) * 0.3;
    const k = 0.78 + s * 0.2;
    return { r: 200 * k, g: 204 * k, b: 210 * k, h: s * 0.3, rough: 0.25 + s * 0.2 };
  });
}

/** Окрашенный бетон трибун: пятна, поры. */
export function concrete() {
  const blot = fbm(5, 3, 61);
  const pore = makeNoise(180, 67);
  return set('concrete', 512, (u, v) => {
    const b = blot(u, v);
    const p = pore(u, v) > 0.9 ? 1 : 0;
    const k = 0.75 + b * 0.25 - p * 0.15;
    return { r: 255 * k, g: 255 * k, b: 255 * k, h: b * 0.4 - p * 0.5, rough: 0.8 + b * 0.15 };
  }, { normalStrength: 1.5 });
}

const matCache = new Map();

/** Материал фанеры для бортов длиной lengthMm (текстура ≈ 600 мм на повтор). */
export function woodMaterial(lengthMm, heightMm = 64) {
  const key = `wood|${Math.round(lengthMm / 50)}|${heightMm}`;
  if (!matCache.has(key)) {
    const t = withRepeat(plywood(), Math.max(1, lengthMm / 600), Math.max(0.2, heightMm / 600));
    matCache.set(key, new THREE.MeshStandardMaterial({ ...t, roughness: 1, normalScale: new THREE.Vector2(0.6, 0.6) }));
  }
  return matCache.get(key);
}
