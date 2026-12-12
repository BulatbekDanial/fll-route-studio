/**
 * Арена режима «Робогейм» в духе турнира в Астане: двойной стол (наш и соседний),
 * юбки столов, LED-борта с бегущей строкой, флаги стран Центральной Азии, ферма со
 * светом и лучами прожекторов, трибуны с баннером команды, судейский стол, задник с
 * силуэтом Астаны и большой экран с табло.
 *
 * Экран читает tvRef.current каждый кадр (см. arena/tv.js). Стол стоит на высоте 0,
 * пол зала — ниже, на высоте ножек. Оформление — в палитре сезона BIOGLOW из гайда FIRST.
 * Официальных логотипов в коде нет: команда загружает свои файлы в настройках
 * (логотип команды, турнира, спонсоров), и они встают на экран, баннеры и пит.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { useSettings } from '../state/settingsStore.js';
import { BOUNDS, MAT, TABLE } from '../config/fieldConfig.js';
import { LOGO_URL } from './Logo.jsx';
import { drawSidePanel, drawTv } from './arena/tv.js';
import {
  BIO,
  brand,
  canvasTexture,
  flagTexture,
  imageTexture,
  ledTexture,
  pitTexture,
  signTexture,
  skirtTexture,
  skylineTexture,
  standBannerTexture,
  tableSignTexture,
} from './arena/textures.js';

/** Цвет ярче 1.0 — такие поверхности светятся (bloom начинается с яркости 1). */
const glow = (hex, k = 1.6) => new THREE.Color(hex).multiplyScalar(k);
const LED = glow('#ffffff', 1.45);
const SCREEN = glow('#ffffff', 1.12);

/** Луч прожектора: яркий у фонаря и тающий к полу. */
const beamFade = (() => {
  let t = null;
  return () => {
    if (t) return t;
    t = canvasTexture(4, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.5, '#555555');
      gr.addColorStop(1, '#000000');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };
})();

const W = MAT.width;
const H = MAT.height;
const T = TABLE.wallThickness;
const FLOOR_Y = -780;
const CX = (BOUNDS.minX + BOUNDS.maxX) / 2;
const TABLE_W = TABLE.width + 2 * T;
// соседний стол стоит вплотную дальним бортом к нашему
const Z2 = -H - 2 * T - H / 2;
const BACK_Z = -2 * H - 3 * T; // дальний край двойного стола
const SECTORS = ['#1d6b52', BIO.green, '#1c7f86', '#8b5a95'];
const LED_ITEMS = ['АСТАНА 2027', 'ЧЕМПИОНАТ ЦЕНТРАЛЬНОЙ АЗИИ', 'РОБОТ-ИГРА', 'BIOGLOW', 'ОТКРЫТИЕ · ИННОВАЦИИ · КОМАНДА · ВЕСЕЛЬЕ'];

/** Шрифты для canvas: ждём загрузки, иначе надписи нарисуются запасным шрифтом. */
function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const fonts = document.fonts;
    if (!fonts?.load) {
      setReady(true);
      return undefined;
    }
    const list = ['400 40px "Russo One"', '600 40px "Exo 2"', '700 40px "Exo 2"', '800 40px "Exo 2"', '800 40px "JetBrains Mono"', 'italic 900 40px Roboto', 'italic 700 40px Roboto'];
    Promise.all(list.map((f) => fonts.load(f)))
      .catch(() => {})
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

/** Текстура живёт, пока жив компонент. */
function useTexture(make, deps) {
  const t = useMemo(make, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => t?.dispose(), [t]);
  return t;
}

/** Загруженная картинка (data URL или адрес) как Image; null, пока не готова. */
function useImage(src) {
  const [img, setImg] = useState(null);
  useEffect(() => {
    if (!src) {
      setImg(null);
      return undefined;
    }
    let alive = true;
    const i = new Image();
    i.onload = () => alive && setImg(i);
    i.src = src;
    return () => {
      alive = false;
    };
  }, [src]);
  return img;
}

/** Картинка пользователя на белой подложке (баннер, ролл-ап). */
function ImagePanel({ src, size, position, rotation, backing = '#ffffff' }) {
  const tex = useTexture(() => imageTexture(src), [src]);
  const img = useImage(src);
  // вписать картинку в панель без растяжения
  const k = img ? Math.min(size[0] / img.naturalWidth, size[1] / img.naturalHeight) : 1;
  const iw = img ? img.naturalWidth * k * 0.9 : size[0] * 0.9;
  const ih = img ? img.naturalHeight * k * 0.9 : size[1] * 0.9;
  return (
    <group position={position} rotation={rotation}>
      <mesh>
        <planeGeometry args={size} />
        <meshBasicMaterial color={backing} toneMapped={false} />
      </mesh>
      <mesh position-z={1}>
        <planeGeometry args={[iw, ih]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------ Зал ------------------------------ */

function Hall({ quality }) {
  const sky = useTexture(skylineTexture, []);
  const decal = useTexture(
    () =>
      canvasTexture(1024, 256, (g, w, h) => {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = brand(160);
        g.fillStyle = 'rgba(34,216,194,0.6)';
        g.fillText('РОБОТ-ИГРА', w / 2, h / 2 + 8);
      }),
    [],
  );
  const zone = [CX, FLOOR_Y + 2, (BACK_Z + T) / 2];
  const zoneW = TABLE_W + 3600;
  const zoneD = -BACK_Z + 3400;
  return (
    <group>
      {/* глянцевый пол */}
      <mesh rotation-x={-Math.PI / 2} position={[CX, FLOOR_Y, -H]} receiveShadow>
        <planeGeometry args={[60000, 60000]} />
        {quality === 'high' ? (
          <MeshReflectorMaterial
            resolution={512}
            blur={[400, 120]}
            mixBlur={1}
            mixStrength={6}
            mirror={0.6}
            depthScale={0}
            color="#0a0e12"
            roughness={0.6}
            metalness={0.4}
          />
        ) : (
          <meshStandardMaterial color="#0d1117" roughness={0.35} metalness={0.35} />
        )}
      </mesh>
      {/* игровая зона: ковёр со светящейся рамкой */}
      <mesh rotation-x={-Math.PI / 2} position={zone}>
        <planeGeometry args={[zoneW, zoneD]} />
        <meshStandardMaterial color="#0b1f17" roughness={0.9} />
      </mesh>
      {[
        [zoneW, 60, 0, zoneD / 2],
        [zoneW, 60, 0, -zoneD / 2],
        [60, zoneD, zoneW / 2, 0],
        [60, zoneD, -zoneW / 2, 0],
      ].map(([w, d, x, z], i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[zone[0] + x, FLOOR_Y + 4, zone[2] + z]}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color={glow('#70a334', 2)} toneMapped={false} />
        </mesh>
      ))}
      <mesh rotation-x={-Math.PI / 2} position={[CX, FLOOR_Y + 5, T + 1000]}>
        <planeGeometry args={[2600, 650]} />
        <meshBasicMaterial map={decal} transparent toneMapped={false} />
      </mesh>
      {/* задник с силуэтом Астаны */}
      <mesh position={[CX, FLOOR_Y + 6000, -12000]}>
        <planeGeometry args={[40000, 15000]} />
        <meshBasicMaterial map={sky} color="#b8c4d0" />
      </mesh>
    </group>
  );
}

/* ------------------------------ Столы ------------------------------ */

function Skirts({ z, label }) {
  const tex = useTexture(() => skirtTexture(label), [label]);
  const sideTex = useTexture(() => skirtTexture('АСТАНА'), []);
  const h = -FLOOR_Y - 60;
  const y = FLOOR_Y + h / 2 + 20;
  const zNear = z + H / 2 + T + 30;
  const zFar = z - H / 2 - T - 30;
  return (
    <group>
      <mesh position={[CX, y, zNear]}>
        <planeGeometry args={[TABLE_W + 60, h]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
      <mesh position={[CX, y, zFar]} rotation-y={Math.PI}>
        <planeGeometry args={[TABLE_W + 60, h]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[CX + s * (TABLE_W / 2 + 30), y, z]} rotation-y={(s * Math.PI) / 2}>
          <planeGeometry args={[H + 2 * T + 60, h]} />
          <meshStandardMaterial map={sideTex} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/** Соседний стол: мат без моделей, развёрнут к нам дальним бортом. */
function SecondTable({ mapImageUrl }) {
  const [map, setMap] = useState(null);
  useEffect(() => {
    if (!mapImageUrl) return undefined;
    let alive = true;
    new THREE.TextureLoader().load(mapImageUrl, (t) => {
      if (!alive) {
        t.dispose();
        return;
      }
      t.colorSpace = THREE.SRGBColorSpace;
      setMap(t);
    });
    return () => {
      alive = false;
    };
  }, [mapImageUrl]);
  useEffect(() => () => map?.dispose(), [map]);
  const h = TABLE.wallHeight;
  return (
    <group position={[CX, 0, Z2]} rotation-y={Math.PI}>
      <mesh rotation-x={-Math.PI / 2} position-y={0}>
        <planeGeometry args={[TABLE.width, H]} />
        <meshStandardMaterial color="#c9cdd1" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 3, 0]}>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial key={map ? 'map' : 'plain'} map={map} color={map ? '#ffffff' : '#3d6b4f'} roughness={0.95} />
      </mesh>
      {[
        [0, h / 2, H / 2 + T / 2, TABLE_W, T],
        [0, h / 2, -H / 2 - T / 2, TABLE_W, T],
        [TABLE.width / 2 + T / 2, h / 2, 0, T, H],
        [-TABLE.width / 2 - T / 2, h / 2, 0, T, H],
      ].map(([x, y, z, sx, sz], i) => (
        <mesh key={i} position={[x, y, z]}>
          <boxGeometry args={[sx, h, sz]} />
          <meshStandardMaterial color="#2b2e33" roughness={0.7} />
        </mesh>
      ))}
      <mesh position-y={-12}>
        <boxGeometry args={[TABLE_W + 120, 22, H + 2 * T + 120]} />
        <meshStandardMaterial color="#24272b" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Tables({ mapImageUrl }) {
  const legs = [];
  [-H / 2, Z2].forEach((z) =>
    [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => legs.push([CX + sx * (TABLE_W / 2 - 80), z + sz * (H / 2 - 80)]))),
  );
  return (
    <group>
      {legs.map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, (FLOOR_Y - 23) / 2, z]}>
          <boxGeometry args={[70, -FLOOR_Y - 23, 70]} />
          <meshStandardMaterial color="#3a3f46" />
        </mesh>
      ))}
      <SecondTable mapImageUrl={mapImageUrl} />
      <Skirts z={-H / 2} label="РОБОТ-ИГРА · СТОЛ A" />
      <Skirts z={Z2} label="РОБОТ-ИГРА · СТОЛ B" />
    </group>
  );
}

/* ------------------------- LED-борта ------------------------- */

function LedBoards() {
  const tex = useTexture(() => ledTexture(LED_ITEMS), []);
  const x0 = CX - TABLE_W / 2 - 1700;
  const x1 = CX + TABLE_W / 2 + 1700;
  const z0 = BACK_Z - 700;
  const z1 = T + 1700;
  const hgt = 480;
  const y = FLOOR_Y + hgt / 2 + 40;
  const boards = useMemo(() => {
    const list = [
      { pos: [(x0 + x1) / 2, y, z1], rot: 0, len: x1 - x0 },
      { pos: [(x0 + x1) / 2, y, z0], rot: 0, len: x1 - x0 },
      { pos: [x0, y, (z0 + z1) / 2], rot: Math.PI / 2, len: z1 - z0 },
      { pos: [x1, y, (z0 + z1) / 2], rot: -Math.PI / 2, len: z1 - z0 },
    ];
    return list.map((b) => {
      const t = tex.clone();
      t.repeat.set(b.len / (hgt * 32), 1); // 4096 × 128: буквы без растяжения
      t.needsUpdate = true;
      return { ...b, tex: t };
    });
  }, [tex, x0, x1, z0, z1, y]);
  useEffect(() => () => boards.forEach((b) => b.tex.dispose()), [boards]);
  useFrame((_, dt) =>
    boards.forEach((b) => {
      b.tex.offset.x = (b.tex.offset.x + dt * 0.06) % 1;
    }),
  );
  return boards.map((b, i) => (
    <group key={i} position={b.pos} rotation-y={b.rot}>
      <mesh position-z={-40}>
        <boxGeometry args={[b.len, hgt + 60, 70]} />
        <meshStandardMaterial color="#0a0c10" roughness={0.5} />
      </mesh>
      {/* бегущая строка с обеих сторон */}
      <mesh position-z={0}>
        <planeGeometry args={[b.len, hgt]} />
        <meshBasicMaterial map={b.tex} color={LED} toneMapped={false} />
      </mesh>
      <mesh position-z={-80} rotation-y={Math.PI}>
        <planeGeometry args={[b.len, hgt]} />
        <meshBasicMaterial map={b.tex} color={LED} toneMapped={false} />
      </mesh>
    </group>
  ));
}

/* ------------------------------ Флаги ------------------------------ */

function Flag({ code, position, phase = 0, size = [1200, 600], pole = 4200 }) {
  const tex = useTexture(() => flagTexture(code), [code]);
  const geo = useMemo(() => new THREE.PlaneGeometry(size[0], size[1], 24, 2), [size]);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }) => {
    const p = geo.attributes.position;
    const t = clock.elapsedTime * 2.4 + phase;
    for (let i = 0; i < p.count; i += 1) {
      const x = base[i * 3] + size[0] / 2; // 0 у древка
      p.setZ(i, Math.sin(t - x * 0.006) * x * 0.07);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return (
    <group position={position}>
      <mesh position-y={FLOOR_Y + pole / 2}>
        <cylinderGeometry args={[18, 24, pole, 12]} />
        <meshStandardMaterial color="#c9ccd1" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position-y={FLOOR_Y + pole + 30}>
        <sphereGeometry args={[40, 16, 12]} />
        <meshStandardMaterial color="#ffd666" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh geometry={geo} position={[size[0] / 2 + 20, FLOOR_Y + pole - size[1] / 2 - 40, 0]}>
        <meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.85} />
      </mesh>
    </group>
  );
}

const FLAG_SIZE = [1200, 600];

function Flags() {
  const left = ['kz', 'uz', 'kg'];
  const right = ['tj', 'tm', 'kz'];
  const z = BACK_Z - 1500;
  return (
    <group>
      {left.map((c, i) => (
        <Flag key={`l${c}${i}`} code={c} phase={i} size={FLAG_SIZE} position={[CX - 3700 - i * 1500, 0, z + i * 500]} />
      ))}
      {right.map((c, i) => (
        <Flag key={`r${c}${i}`} code={c} phase={i + 3} size={FLAG_SIZE} position={[CX + 2500 + i * 1500, 0, z + i * 500]} />
      ))}
    </group>
  );
}

/** Вертикальные полотнища над боковыми трибунами. */
function HangingBanners({ event }) {
  const kz = useTexture(() => flagTexture('kz'), []);
  const glow = useTexture(() => signTexture('BIOGLOW', 'Астана 2027'), []);
  const items = [
    { x: CX - TABLE_W / 2 - 5200, z: -3200, map: kz },
    { x: CX - TABLE_W / 2 - 5200, z: 1400, map: glow },
    { x: CX + TABLE_W / 2 + 5200, z: -3200, map: glow },
    { x: CX + TABLE_W / 2 + 5200, z: 1400, map: kz },
  ];
  return items.map((it, i) =>
    event && it.map === glow ? (
      <ImagePanel key={i} src={event} size={[3600, 1800]} position={[it.x, 6200, it.z]} rotation={[0, it.x < CX ? Math.PI / 2 : -Math.PI / 2, 0]} />
    ) : (
      <mesh key={i} position={[it.x, 6200, it.z]} rotation-y={it.x < CX ? Math.PI / 2 : -Math.PI / 2}>
        <planeGeometry args={[3600, 1800]} />
        <meshBasicMaterial map={it.map} side={THREE.DoubleSide} color="#d8dde3" />
      </mesh>
    ),
  );
}

/* ------------------------- Ферма и свет ------------------------- */

const BEAM_COLORS = [BIO.teal, BIO.lime, BIO.orchid, '#ffffff', BIO.yellow, BIO.teal, BIO.lime, BIO.orchid];

function LightRig() {
  const y = 3800;
  const x0 = CX - TABLE_W / 2 - 900;
  const x1 = CX + TABLE_W / 2 + 900;
  const z0 = BACK_Z - 600;
  const z1 = T + 1300;
  const fixtures = useMemo(() => {
    const list = [];
    for (let i = 0; i < 4; i += 1) {
      const x = x0 + ((i + 0.5) / 4) * (x1 - x0);
      list.push([x, z1], [x, z0]);
    }
    return list;
  }, [x0, x1, z0, z1]);
  const cone = useMemo(() => {
    const g = new THREE.ConeGeometry(420, 4600, 32, 1, true);
    g.translate(0, -2300, 0);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  useEffect(() => () => cone.dispose(), [cone]);
  const heads = useRef([]);
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    heads.current.forEach((h, i) => {
      if (!h) return;
      const a = t * 0.35 + i * 0.8;
      target.set(CX + Math.cos(a) * 1600, FLOOR_Y, -H + Math.sin(a * 1.3) * 1500);
      h.lookAt(target);
    });
  });
  const truss = [
    [(x0 + x1) / 2, z0, x1 - x0, 260],
    [(x0 + x1) / 2, z1, x1 - x0, 260],
    [x0, (z0 + z1) / 2, 260, z1 - z0],
    [x1, (z0 + z1) / 2, 260, z1 - z0],
  ];
  const spotDefs = useMemo(
    () =>
      [
        { pos: [x0, y, z1], color: BIO.teal, at: [CX - 2500, FLOOR_Y, -H] },
        { pos: [x1, y, z1], color: BIO.orchid, at: [CX + 2500, FLOOR_Y, -H] },
        { pos: [CX, y, z0], color: BIO.lime, at: [CX, FLOOR_Y, T + 2000] },
      ].map((d) => {
        const target = new THREE.Object3D();
        target.position.set(...d.at);
        return { ...d, target };
      }),
    [x0, x1, z0, z1],
  );
  return (
    <group>
      {truss.map(([x, z, sx, sz], i) => (
        <mesh key={i} position={[x, y + 150, z]}>
          <boxGeometry args={[sx, 260, sz, Math.max(1, Math.round(sx / 300)), 1, Math.max(1, Math.round(sz / 300))]} />
          <meshStandardMaterial color="#8d939a" metalness={0.7} roughness={0.35} wireframe />
        </mesh>
      ))}
      {fixtures.map(([x, z], i) => (
        <group
          key={i}
          position={[x, y, z]}
          ref={(el) => {
            heads.current[i] = el;
          }}
        >
          <mesh rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[110, 150, 260, 16]} />
            <meshStandardMaterial color="#15181d" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position-z={135}>
            <circleGeometry args={[120, 24]} />
            <meshBasicMaterial color={glow(BEAM_COLORS[i], 3)} toneMapped={false} />
          </mesh>
          <mesh geometry={cone}>
            <meshBasicMaterial color={BEAM_COLORS[i]} alphaMap={beamFade()} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {/* настоящий цветной свет на зал */}
      {spotDefs.map((s, i) => (
        <spotLight
          key={i}
          target={s.target}
          position={s.pos}
          angle={0.5}
          penumbra={0.7}
          intensity={1.5}
          decay={0}
          color={s.color}
        />
      ))}
      {spotDefs.map((s, i) => (
        <primitive key={`t${i}`} object={s.target} />
      ))}
    </group>
  );
}

/* ------------------------------ Трибуны ------------------------------ */

function Stand({ position, rotationY = 0, width = 6000, rows = 9, banner }) {
  const steps = useMemo(() => Array.from({ length: rows }, (_, i) => i), [rows]);
  const aisle = 260;
  const sectorW = (width - aisle * (SECTORS.length - 1)) / SECTORS.length;
  return (
    <group position={position} rotation-y={rotationY}>
      {steps.map((i) => (
        <group key={i} position={[0, FLOOR_Y + 220 + i * 380, -i * 760]}>
          <mesh position={[0, -(220 + i * 380) / 2, 0]}>
            <boxGeometry args={[width, 220 + i * 380, 760]} />
            <meshStandardMaterial color="#1c2027" roughness={0.9} />
          </mesh>
          {SECTORS.map((color, s) => {
            const x = -width / 2 + sectorW / 2 + s * (sectorW + aisle);
            return (
              <group key={s} position-x={x}>
                <mesh position={[0, 60, 120]}>
                  <boxGeometry args={[sectorW - 60, 120, 380]} />
                  <meshStandardMaterial color={color} roughness={0.55} />
                </mesh>
                <mesh position={[0, 220, -60]}>
                  <boxGeometry args={[sectorW - 60, 320, 70]} />
                  <meshStandardMaterial color={color} roughness={0.55} />
                </mesh>
              </group>
            );
          })}
          {/* подсветка ступеней в проходах */}
          {SECTORS.slice(1).map((_, s) => (
            <mesh key={s} position={[-width / 2 + (s + 1) * (sectorW + aisle) - aisle / 2, 4, 340]}>
              <boxGeometry args={[aisle - 40, 8, 40]} />
              <meshBasicMaterial color={glow('#22d8c2', 2)} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      {/* стеклянное ограждение и баннер */}
      <mesh position={[0, FLOOR_Y + 600, 420]}>
        <boxGeometry args={[width, 1200, 30]} />
        <meshStandardMaterial color="#9fe9f3" transparent opacity={0.18} roughness={0.1} />
      </mesh>
      {banner && (
        <mesh position={[0, FLOOR_Y + 560, 440]}>
          <planeGeometry args={[width - 400, (width - 400) / 10.24]} />
          <meshBasicMaterial map={banner} color="#e6e9ec" />
        </mesh>
      )}
    </group>
  );
}

function Stands({ team }) {
  const banner = useTexture(() => standBannerTexture(team || 'Команда'), [team]);
  return (
    <group>
      <Stand position={[CX, 0, 4600]} rotationY={Math.PI} width={10000} banner={banner} />
      {/* ряды уходят от стола: ступень i сдвинута по локальной −Z, поворот задаёт, куда это в зале */}
      <Stand position={[BOUNDS.minX - 3000, 0, -H]} rotationY={Math.PI / 2} width={7000} rows={8} banner={banner} />
      <Stand position={[BOUNDS.maxX + 3000, 0, -H]} rotationY={-Math.PI / 2} width={7000} rows={8} banner={banner} />
    </group>
  );
}

/** Судейский стол у правого борта: стол, ноутбук, табличка. */
function RefereeDesk() {
  const sign = useTexture(() => signTexture('СУДЬЯ'), []);
  return (
    <group position={[BOUNDS.maxX + 1250, FLOOR_Y, 200]} rotation-y={-Math.PI / 2}>
      <mesh position-y={370}>
        <boxGeometry args={[1600, 740, 700]} />
        <meshStandardMaterial color="#1b2229" roughness={0.6} />
      </mesh>
      <mesh position={[0, 370, 352]}>
        <planeGeometry args={[1400, 350]} />
        <meshBasicMaterial map={sign} color={LED} toneMapped={false} />
      </mesh>
      <mesh position={[-300, 752, 0]}>
        <boxGeometry args={[340, 16, 240]} />
        <meshStandardMaterial color="#2f343a" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[-300, 870, -115]} rotation-x={-0.25}>
        <boxGeometry args={[340, 230, 10]} />
        <meshStandardMaterial color="#2f343a" emissive="#22d8c2" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[350, 800, 80]}>
        <boxGeometry args={[220, 80, 300]} />
        <meshStandardMaterial color="#e5322d" roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ------------------------------ Экран ------------------------------ */

function Screen({ tvRef, banners }) {
  const app = useImage(LOGO_URL);
  const teamImg = useImage(banners.team);
  const eventImg = useImage(banners.event);
  const tv = useTexture(() => canvasTexture(1600, 800, () => {}), []);
  const leftPanel = useTexture(() => canvasTexture(600, 800, (g, w, h) => drawSidePanel(g, w, h, 'left', eventImg)), [eventImg]);
  const rightPanel = useTexture(() => canvasTexture(600, 800, (g, w, h) => drawSidePanel(g, w, h, 'right')), []);
  const sign = useTexture(() => signTexture('РОБОТ-ИГРА', 'Чемпионат Центральной Азии'), []);
  const last = useRef('');

  useFrame(() => {
    const d = tvRef?.current ?? {};
    const key = JSON.stringify([d.countdown, Math.ceil(d.remaining ?? 150), d.score, d.status, d.team, d.robot, d.missions?.length, !!app, !!teamImg, !!eventImg]);
    if (key === last.current) return;
    last.current = key;
    const c = tv.userData.canvas;
    drawTv(c.getContext('2d'), d, c.width, c.height, { app, team: teamImg, event: eventImg });
    tv.needsUpdate = true;
  });

  const sw = 3600;
  const sh = 1800;
  const pw = 1350;
  const tilt = 0.3;
  const base = 450;
  const yc = base + sh / 2;
  return (
    <group position={[W / 2, 0, -H - 2700]}>
      {[-sw / 2 + 300, sw / 2 - 300].map((x) => (
        <mesh key={x} position={[x, (FLOOR_Y + base) / 2, -80]}>
          <boxGeometry args={[160, base - FLOOR_Y, 160]} />
          <meshStandardMaterial color="#14171b" metalness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, yc, -50]}>
        <boxGeometry args={[sw + 160, sh + 160, 80]} />
        <meshStandardMaterial color="#0b0d10" roughness={0.4} />
      </mesh>
      <mesh position={[0, yc, -8]}>
        <planeGeometry args={[sw + 70, sh + 70]} />
        <meshBasicMaterial color={glow(BIO.teal, 1.8)} toneMapped={false} />
      </mesh>
      <mesh position={[0, yc, 0]}>
        <planeGeometry args={[sw, sh]} />
        <meshBasicMaterial map={tv} color={SCREEN} toneMapped={false} />
      </mesh>
      {/* боковые экраны, развёрнуты к залу */}
      {[
        [-1, leftPanel],
        [1, rightPanel],
      ].map(([side, map]) => (
        <group key={side} position={[side * (sw / 2 + 160 + (pw / 2) * Math.cos(tilt)), yc, (pw / 2) * Math.sin(tilt)]} rotation-y={-side * tilt}>
          <mesh position-z={-40}>
            <boxGeometry args={[pw + 100, sh + 100, 60]} />
            <meshStandardMaterial color="#0b0d10" />
          </mesh>
          <mesh>
            <planeGeometry args={[pw, sh]} />
            <meshBasicMaterial map={map} color={SCREEN} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {banners.event ? (
        <ImagePanel src={banners.event} size={[2400, 600]} position={[0, base + sh + 520, 0]} />
      ) : (
        <mesh position={[0, base + sh + 520, 0]}>
          <planeGeometry args={[2400, 600]} />
          <meshBasicMaterial map={sign} color={LED} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** Подвесные номера столов на тросах — как на настоящих турнирах. */
function TableSigns() {
  const one = useTexture(() => tableSignTexture('СТОЛ 1'), []);
  const two = useTexture(() => tableSignTexture('СТОЛ 2'), []);
  const y = 2500;
  return [
    [-H / 2, one],
    [Z2, two],
  ].map(([z, map], i) => (
    <group key={i} position={[CX, y, z]}>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * 600, 700, 0]}>
          <cylinderGeometry args={[4, 4, 1400, 6]} />
          <meshStandardMaterial color="#888" />
        </mesh>
      ))}
      <mesh>
        <boxGeometry args={[1600, 600, 40]} />
        <meshStandardMaterial color="#050807" />
      </mesh>
      {[1, -1].map((f) => (
        <mesh key={f} position-z={f * 21} rotation-y={f > 0 ? 0 : Math.PI}>
          <planeGeometry args={[1600, 600]} />
          <meshBasicMaterial map={map} color={SCREEN} toneMapped={false} />
        </mesh>
      ))}
    </group>
  ));
}

const PITS = [
  { team: 'Robo Nomads', city: 'Алматы', color: '#1c7f86' },
  { team: 'Steppe Bots', city: 'Ташкент', color: '#2c5535' },
  { team: 'Ala-Too', city: 'Бишкек', color: '#7a3b6e' },
  { team: 'Pamir Tech', city: 'Душанбе', color: '#3d6b1f' },
  { team: 'Kopet Dag', city: 'Ашхабад', color: '#1d4f7a' },
  { team: 'Caspian', city: 'Атырау', color: '#5a4a1a' },
  { team: 'Shanyrak', city: 'Шымкент', color: '#1c6b52' },
];

/** Питы команд вдоль заднего ряда: стенды с задником, стол, флажок. Наш пит — с логотипом. */
function Pits({ team, teamLogo }) {
  const list = useMemo(() => {
    const ours = { team: team || 'Наша команда', city: 'Актау', color: '#0e5a52', ours: true };
    return [...PITS.slice(0, 3), ours, ...PITS.slice(3)];
  }, [team]);
  const z = -8600;
  const step = 3000;
  const x0 = CX - ((list.length - 1) * step) / 2;
  return list.map((p, i) => <Pit key={p.team + i} pit={p} position={[x0 + i * step, FLOOR_Y, z]} logo={p.ours ? teamLogo : null} />);
}

function Pit({ pit, position, logo }) {
  const tex = useTexture(() => pitTexture(pit), [pit.team, pit.city, pit.color]);
  return (
    <group position={position}>
      {/* каркас и задник */}
      <mesh position={[0, 1300, -10]}>
        <planeGeometry args={[2600, 1950]} />
        <meshBasicMaterial map={tex} toneMapped={false} color="#cfd8d2" />
      </mesh>
      {[-1300, 1300].map((x) => (
        <mesh key={x} position={[x, 1250, 0]}>
          <boxGeometry args={[40, 2500, 40]} />
          <meshStandardMaterial color="#b8bec4" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 2500, 0]}>
        <boxGeometry args={[2640, 40, 40]} />
        <meshStandardMaterial color="#b8bec4" metalness={0.8} roughness={0.3} />
      </mesh>
      {logo && <ImagePanel src={logo} size={[900, 500]} position={[0, 1750, 10]} />}
      {/* стол с ноутбуком и тренировочным полем */}
      <mesh position={[0, 380, 700]}>
        <boxGeometry args={[1800, 760, 800]} />
        <meshStandardMaterial color="#e9ecef" roughness={0.7} />
      </mesh>
      <mesh position={[-450, 775, 650]}>
        <boxGeometry args={[340, 16, 240]} />
        <meshStandardMaterial color="#2f343a" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[-450, 890, 535]} rotation-x={-0.3}>
        <boxGeometry args={[340, 230, 10]} />
        <meshStandardMaterial color="#2f343a" emissive={BIO.teal} emissiveIntensity={0.5} />
      </mesh>
      <mesh position={[350, 800, 700]}>
        <boxGeometry args={[700, 50, 480]} />
        <meshStandardMaterial color={BIO.green} roughness={0.8} />
      </mesh>
    </group>
  );
}

/** Ролл-ап баннеры спонсоров у столов. */
function SponsorStands({ banners }) {
  const items = [
    [banners.sponsor1, CX - TABLE_W / 2 - 1100, -H / 2],
    [banners.sponsor2, CX + TABLE_W / 2 + 1100, -H / 2],
  ].filter(([src]) => src);
  return items.map(([src, x, z]) => (
    <group key={x} position={[x, FLOOR_Y, z]} rotation-y={x < CX ? 0.35 : -0.35}>
      <mesh position-y={30}>
        <boxGeometry args={[900, 60, 260]} />
        <meshStandardMaterial color="#c9ccd1" metalness={0.8} roughness={0.3} />
      </mesh>
      <ImagePanel src={src} size={[850, 2000]} position={[0, 1060, 0]} />
    </group>
  ));
}

export default function Arena({ tvRef, mapImageUrl, quality = 'high' }) {
  const fonts = useFontsReady();
  const { banners } = useSettings();
  const team = tvRef?.current?.team ?? '';
  return (
    <group>
      <fog attach="fog" args={['#05080a', 12000, 34000]} />
      <Hall key={`h${fonts}`} quality={quality} />
      <Tables mapImageUrl={mapImageUrl} />
      <TableSigns key={`n${fonts}`} />
      <LedBoards key={`l${fonts}`} />
      <Flags />
      <HangingBanners key={`b${fonts}`} event={banners.event} />
      <LightRig />
      <Stands key={`s${fonts}`} team={team} />
      <RefereeDesk key={`r${fonts}`} />
      <Pits key={`p${fonts}`} team={team} teamLogo={banners.team} />
      <SponsorStands banners={banners} />
      <Screen key={`t${fonts}`} tvRef={tvRef} banners={banners} />
      <pointLight position={[CX, 3200, -H / 2]} intensity={0.5} distance={0} decay={0} />
    </group>
  );
}
