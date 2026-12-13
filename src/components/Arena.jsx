/**
 * Арена «Робогейма» по фото турниров FIRST в Казахстане: светлый зал с мраморным полом и
 * балконами, двойной стол на красной ткани до пола, борта из фанеры, монитор у стола,
 * пресс-волл с деревьями и птицами, синие баннеры со слоганами, полотна с казахским
 * орнаментом, фиолетовый Welcome, флаги стран Центральной Азии, ферма с прожекторами,
 * трибуны с креслами, судейский стол, большой экран табло.
 *
 * Все надписи — на английском. Официальных логотипов в коде нет: картинки, загруженные
 * командой в настройках, встают на баннеры, пресс-волл и табло.
 * Масштаб — миллиметры; стол на высоте 0, пол зала — FLOOR_Y.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useSettings } from '../state/settingsStore.js';
import { BOUNDS, MAT, TABLE } from '../config/fieldConfig.js';
import { LOGO_URL } from './Logo.jsx';
import { BRAND, withBrand } from '../config/brand.js';
import StaticBatch from './StaticBatch.jsx';
import { rank } from './Graphics.jsx';
import { drawTv } from './arena/tv.js';
import { canvasTexture, flagTexture } from './arena/textures.js';
import { EVENT, backdropArt, ornamentBanner, plaque, sloganBanner, welcomeBanner } from './arena/eventArt.js';
import { concrete, marble, metal, velvet, withRepeat, woodMaterial } from '../lib/pbrTextures.js';

/** Цвет ярче 1.0 — светится через bloom. */
const glow = (hex, k = 1.6) => new THREE.Color(hex).multiplyScalar(k);
const SCREEN = glow('#ffffff', 1.1);

const W = MAT.width;
const H = MAT.height;
const T = TABLE.wallThickness;
const FLOOR_Y = -780;
const CX = (BOUNDS.minX + BOUNDS.maxX) / 2;
const TABLE_W = TABLE.width + 2 * T;
// соседний стол стоит вплотную дальним бортом к нашему
const Z2 = -H - 2 * T - H / 2;
const BACK_Z = -2 * H - 3 * T; // дальний край двойного стола
const FRONT_Z = T; // ближний край нашего стола
const MID_Z = (FRONT_Z + BACK_Z) / 2;

// Зал
const HALL_X = 12500; // от центра до боковой стены
const HALL_BACK = -10500;
const HALL_FRONT = 13500;
const CEIL = FLOOR_Y + 12500;
const BALCONY = FLOOR_Y + 4600; // уровень второго этажа

/* ---------------------------- служебное ---------------------------- */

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
    const list = ['italic 900 40px Roboto', 'italic 700 40px Roboto', '700 40px Roboto', '500 40px Roboto', '800 40px "Exo 2"', '700 40px "Exo 2"', '800 40px "JetBrains Mono"'];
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

/** Картинка (data URL или адрес) как Image; null, пока не готова. */
function useImage(src) {
  const [img, setImg] = useState(null);
  // картинки нет (например, папки brand/) — просто пустое место
  useEffect(() => {
    if (!src) {
      setImg(null);
      return undefined;
    }
    let alive = true;
    const i = new Image();
    i.onload = () => alive && setImg(i);
    i.onerror = () => alive && setImg(null);
    i.src = src;
    return () => {
      alive = false;
    };
  }, [src]);
  return img;
}

/** Текстура из готовой картинки (баннеры команды и турнира). */
function imageTexture(img) {
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** PBR-материал из набора текстур с нужным повтором. */
function usePbr(set, repeat, props) {
  const mat = useMemo(() => {
    const t = withRepeat(set(), ...repeat);
    return new THREE.MeshStandardMaterial({ ...t, ...props });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set, repeat[0], repeat[1]]);
  useEffect(() => () => mat.dispose(), [mat]);
  return mat;
}

/* ------------------------------ Зал ------------------------------ */

function Floor({ quality }) {
  const size = 60000;
  const tiles = useMemo(() => withRepeat(marble(), size / 2400, size / 2400), []);
  const reflect = rank(quality) >= 3; // отражение — это второй рендер всей сцены
  return (
    <mesh rotation-x={-Math.PI / 2} position={[CX, FLOOR_Y, 0]} receiveShadow>
      <planeGeometry args={[size, size]} />
      {reflect ? (
        <MeshReflectorMaterial
          {...tiles}
          resolution={1024}
          blur={[300, 80]}
          mixBlur={0.9}
          mixStrength={1.6}
          mixContrast={1}
          mirror={0.35}
          depthScale={0}
          roughness={1}
          metalness={0}
          normalScale={[0.3, 0.3]}
        />
      ) : (
        <meshStandardMaterial {...tiles} roughness={1} />
      )}
    </mesh>
  );
}

/** Стены, балкон второго этажа с цветным остеклением (зелёный и фиолетовый), потолок со световыми фонарями. */
function Hall() {
  const wall = usePbr(concrete, [8, 3], { color: '#f2f0ec', roughness: 1 });
  const slab = usePbr(concrete, [12, 1], { color: '#e9e6e1', roughness: 1 });
  const glassGreen = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#2fa84f', roughness: 0.15, transmission: 0, metalness: 0, clearcoat: 1, opacity: 0.92, transparent: true }), []);
  const glassPurple = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#5b3591', roughness: 0.15, clearcoat: 1, opacity: 0.92, transparent: true }), []);
  const rail = usePbr(metal, [20, 1], { metalness: 1, roughness: 1, color: '#d4d8dc' });
  const hallW = HALL_X * 2;
  const depth = HALL_FRONT - HALL_BACK;
  const midZ = (HALL_FRONT + HALL_BACK) / 2;
  const h = CEIL - FLOOR_Y;

  // балкон по задней и боковым стенам
  const sides = [
    { pos: [CX, BALCONY, HALL_BACK + 1100], size: [hallW, 2200], rot: 0 },
    { pos: [CX - HALL_X + 1100, BALCONY, midZ], size: [depth, 2200], rot: Math.PI / 2 },
    { pos: [CX + HALL_X - 1100, BALCONY, midZ], size: [depth, 2200], rot: -Math.PI / 2 },
  ];
  return (
    <group>
      {/* стены */}
      <mesh position={[CX, FLOOR_Y + h / 2, HALL_BACK]} material={wall} receiveShadow>
        <planeGeometry args={[hallW, h]} />
      </mesh>
      <mesh position={[CX, FLOOR_Y + h / 2, HALL_FRONT]} rotation-y={Math.PI} material={wall}>
        <planeGeometry args={[hallW, h]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[CX + s * HALL_X, FLOOR_Y + h / 2, midZ]} rotation-y={(-s * Math.PI) / 2} material={wall}>
          <planeGeometry args={[depth, h]} />
        </mesh>
      ))}
      {/* потолок и световые фонари */}
      <mesh position={[CX, CEIL, midZ]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[hallW, depth]} />
        <meshStandardMaterial color="#dcdad6" roughness={0.9} />
      </mesh>
      {Array.from({ length: 4 }, (_, i) =>
        Array.from({ length: 3 }, (_, j) => (
          <mesh key={`${i}${j}`} position={[CX - 8000 + i * 5333, CEIL - 5, HALL_BACK + 3500 + j * 6500]} rotation-x={Math.PI / 2}>
            <planeGeometry args={[3200, 3200]} />
            <meshBasicMaterial color={glow('#f4f7ff', 1.05)} toneMapped={false} />
          </mesh>
        )),
      )}
      {/* балкон: плита, остекление, поручень */}
      {sides.map((b, i) => (
        <group key={i} position={b.pos} rotation-y={b.rot}>
          <mesh material={slab} position-y={-150} castShadow>
            <boxGeometry args={[b.size[0], 300, b.size[1]]} />
          </mesh>
          {Array.from({ length: Math.floor(b.size[0] / 1600) }, (_, k) => (
            <mesh key={k} position={[-b.size[0] / 2 + 800 + k * 1600, 500, b.size[1] / 2]} material={k % 3 === 0 ? glassPurple : glassGreen}>
              <boxGeometry args={[1560, 1000, 20]} />
            </mesh>
          ))}
          <mesh position={[0, 1030, b.size[1] / 2]} rotation-z={Math.PI / 2} material={rail}>
            <cylinderGeometry args={[25, 25, b.size[0], 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------ Столы ------------------------------ */

/** Ткань с вертикальными складками: глубже у пола, где ткань ложится. */
function clothGeometry(width, height) {
  const segX = Math.max(8, Math.round(width / 25));
  const g = new THREE.PlaneGeometry(width, height, segX, 12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const y = p.getY(i);
    const down = (height / 2 - y) / height; // 0 сверху, 1 у пола
    const fold = Math.sin(x / 55) * 9 + Math.sin(x / 23 + 1.3) * 3;
    p.setZ(i, fold * (0.35 + down * 0.9) + down * down * 22);
  }
  g.computeVertexNormals();
  return g;
}

/** Красная ткань вокруг двойного стола — до самого пола, как на фото турнира. */
function RedCloth() {
  const nap = useMemo(() => withRepeat(velvet(), 6, 2), []);
  const mat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#9e0f1c',
        roughness: 1,
        roughnessMap: nap.roughnessMap,
        normalMap: nap.normalMap,
        normalScale: new THREE.Vector2(0.8, 0.8),
        sheen: 1,
        sheenColor: new THREE.Color('#e0283c'),
        sheenRoughness: 0.6,
        side: THREE.DoubleSide,
      }),
    [nap],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const top = -24;
  const hgt = top - FLOOR_Y;
  const pad = 40;
  const x0 = CX - TABLE_W / 2 - pad;
  const x1 = CX + TABLE_W / 2 + pad;
  const z0 = BACK_Z - pad;
  const z1 = FRONT_Z + pad;
  const geoW = useMemo(() => clothGeometry(x1 - x0, hgt), [x0, x1, hgt]);
  const geoD = useMemo(() => clothGeometry(z1 - z0, hgt), [z0, z1, hgt]);
  useEffect(() => () => (geoW.dispose(), geoD.dispose()), [geoW, geoD]);
  const y = FLOOR_Y + hgt / 2;
  return (
    <group>
      <mesh geometry={geoW} material={mat} position={[CX, y, z1]} castShadow receiveShadow />
      <mesh geometry={geoW} material={mat} position={[CX, y, z0]} rotation-y={Math.PI} castShadow receiveShadow />
      <mesh geometry={geoD} material={mat} position={[x1, y, MID_Z]} rotation-y={Math.PI / 2} castShadow receiveShadow />
      <mesh geometry={geoD} material={mat} position={[x0, y, MID_Z]} rotation-y={-Math.PI / 2} castShadow receiveShadow />
      {/* ткань сверху, под краем стола */}
      <mesh position={[CX, top + 2, MID_Z]} rotation-x={-Math.PI / 2} material={mat}>
        <planeGeometry args={[x1 - x0, z1 - z0]} />
      </mesh>
    </group>
  );
}

/** Соседний стол: мат без моделей, развёрнут к нам дальним бортом; борта из фанеры. */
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
      t.anisotropy = 8;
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
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[TABLE.width, H]} />
        <meshStandardMaterial color="#c9cdd1" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={3} receiveShadow>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial key={map ? 'map' : 'plain'} map={map} color={map ? '#ffffff' : '#3d6b4f'} roughness={0.9} />
      </mesh>
      {[
        [0, H / 2 + T / 2, TABLE_W, T],
        [0, -H / 2 - T / 2, TABLE_W, T],
        [TABLE.width / 2 + T / 2, 0, T, H],
        [-TABLE.width / 2 - T / 2, 0, T, H],
      ].map(([x, z, sx, sz], i) => (
        <mesh key={i} position={[x, h / 2, z]} material={woodMaterial(Math.max(sx, sz), h)} castShadow receiveShadow>
          <boxGeometry args={[sx, h, sz]} />
        </mesh>
      ))}
    </group>
  );
}

/** Монитор на стойке у стола — дублирует табло, как на фото регионала. */
function TableMonitor({ tv }) {
  return (
    <group position={[CX + TABLE_W / 2 + 650, FLOOR_Y, FRONT_Z - 300]} rotation-y={-0.5}>
      <mesh position-y={20}>
        <cylinderGeometry args={[300, 340, 40, 32]} />
        <meshStandardMaterial color="#1a1c1f" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position-y={800}>
        <cylinderGeometry args={[40, 40, 1600, 16]} />
        <meshStandardMaterial color="#2a2d31" metalness={0.8} roughness={0.3} />
      </mesh>
      <group position-y={1550}>
        <mesh>
          <boxGeometry args={[1260, 730, 60]} />
          <meshStandardMaterial color="#0c0d0f" metalness={0.4} roughness={0.35} />
        </mesh>
        <mesh position-z={31}>
          <planeGeometry args={[1210, 680]} />
          <meshBasicMaterial map={tv} color={SCREEN} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function Tables({ mapImageUrl, tv }) {
  return (
    <group>
      <RedCloth />
      <SecondTable mapImageUrl={mapImageUrl} />
      <TableMonitor tv={tv} />
    </group>
  );
}

/* ------------------------- Пресс-волл и баннеры ------------------------- */

/** Растение в белом кашпо (как у пресс-волла на фото). Листья чуть колышутся. */
function Plant({ position, seed = 0 }) {
  const leaves = useRef(null);
  const blades = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2 + seed;
        const tilt = 0.35 + ((i * 7 + seed * 13) % 10) / 22;
        return { a, tilt, len: 520 + ((i * 53) % 260) };
      }),
    [seed],
  );
  useFrame(({ clock }) => {
    if (leaves.current) leaves.current.rotation.z = Math.sin(clock.elapsedTime * 0.7 + seed) * 0.02;
  });
  return (
    <group position={position}>
      <mesh position-y={300} castShadow>
        <cylinderGeometry args={[230, 170, 600, 28]} />
        <meshPhysicalMaterial color="#f4f4f2" roughness={0.25} clearcoat={0.6} />
      </mesh>
      <group ref={leaves} position-y={600}>
        {blades.map((b, i) => (
          <mesh key={i} rotation={[b.tilt * Math.cos(b.a), b.a, b.tilt * Math.sin(b.a)]} position-y={b.len / 2 - 40} castShadow>
            <boxGeometry args={[46, b.len, 6]} />
            <meshStandardMaterial color={i % 3 ? '#2f6b2a' : '#3f8a35'} roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Backdrop({ banners }) {
  const event = useImage(banners.event);
  const s1 = useImage(banners.sponsor1);
  const s2 = useImage(banners.sponsor2);
  const team = useImage(banners.team);
  const sponsors = useImage(BRAND.sponsors);
  const logos = [event, s1, s2, team].filter(Boolean);
  const art = useTexture(() => backdropArt(logos, sponsors), [event, s1, s2, team, sponsors]);
  const w = 8400;
  const h = 4200;
  const z = BACK_Z - 2600;
  return (
    <group position={[CX, FLOOR_Y, z]}>
      <mesh position-y={h / 2 + 40} castShadow receiveShadow>
        <boxGeometry args={[w + 60, h + 60, 80]} />
        <meshStandardMaterial color="#cfd5da" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, h / 2 + 40, 41]} receiveShadow>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={art} roughness={0.85} />
      </mesh>
      <Plant position={[-w / 2 - 500, 0, 300]} seed={1} />
      <Plant position={[w / 2 + 500, 0, 300]} seed={2} />
    </group>
  );
}

/** Подвесной баннер с лёгким колыханием ткани. */
function HangingBanner({ map, size, position, rotationY = 0, phase = 0 }) {
  const ref = useRef(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = rotationY + Math.sin(clock.elapsedTime * 0.4 + phase) * 0.015;
  });
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(size[0], size[1], 12, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) p.setZ(i, Math.sin((p.getX(i) / size[0]) * Math.PI * 3) * 14);
    g.computeVertexNormals();
    return g;
  }, [size]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group ref={ref} position={position} rotation-y={rotationY}>
      <mesh geometry={geo} position-y={-size[1] / 2} castShadow>
        <meshStandardMaterial map={map} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position-y={10} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[18, 18, size[0] + 120, 10]} />
        <meshStandardMaterial color="#c0c4c8" metalness={0.9} roughness={0.3} />
      </mesh>
    </group>
  );
}

function Banners({ banners }) {
  const top = useImage(banners.event);
  const bottom = useImage(banners.sponsor1);
  const think = useTexture(() => sloganBanner(['THINK', 'CREATE', 'INNOVATE'], { top, bottom }), [top, bottom]);
  const learn = useTexture(() => sloganBanner(["IT'S NOT", 'ABOUT', 'WINNING,', "IT'S ABOUT", 'LEARNING.'], { top, bottom }), [top, bottom]);
  const discover = useTexture(() => sloganBanner(['DISCOVER', 'INNOVATE', 'IMPACT'], { top, bottom }), [top, bottom]);
  const orn = useTexture(ornamentBanner, []);
  const ustemImg = useImage(BRAND.ustem);
  const ustem = useTexture(() => ustemImg && imageTexture(ustemImg), [ustemImg]);
  const welcome = useTexture(welcomeBanner, []);
  const y = BALCONY + 1000;
  const z = HALL_BACK + 2250;
  const slogan = [2000, 5000];
  const thin = [800, 4000];
  return (
    <group>
      <HangingBanner map={orn} size={thin} position={[CX - 7600, y, z]} phase={0.3} />
      <HangingBanner map={think} size={slogan} position={[CX - 5400, y, z]} phase={1} />
      {ustem ? (
        <>
          <HangingBanner map={ustem} size={[1700, 3400]} position={[CX - 3300, y, z]} phase={2} />
          <HangingBanner map={ustem} size={[1700, 3400]} position={[CX + 3300, y, z]} phase={2.5} />
        </>
      ) : (
        <>
          <HangingBanner map={orn} size={thin} position={[CX - 3300, y, z]} phase={2} />
          <HangingBanner map={orn} size={thin} position={[CX + 3300, y, z]} phase={2.5} />
        </>
      )}
      <HangingBanner map={learn} size={slogan} position={[CX + 5400, y, z]} phase={3} />
      <HangingBanner map={orn} size={thin} position={[CX + 7600, y, z]} phase={4} />
      {/* по краям: Welcome и ещё один слоган, чуть развёрнуты к залу */}
      <HangingBanner map={welcome} size={slogan} position={[CX - 10000, y, z + 300]} rotationY={0.35} phase={5} />
      <HangingBanner map={discover} size={slogan} position={[CX + 10000, y, z + 300]} rotationY={-0.35} phase={6} />
    </group>
  );
}

/* ------------------------------ Флаги ------------------------------ */

function Flag({ code, position, phase = 0, size = [1200, 600], pole = 4200 }) {
  const tex = useTexture(() => flagTexture(code), [code]);
  const geo = useMemo(() => new THREE.PlaneGeometry(size[0], size[1], 24, 2), [size]);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(({ clock }) => {
    const p = geo.attributes.position;
    const t = clock.elapsedTime * 1.6 + phase;
    for (let i = 0; i < p.count; i += 1) {
      const x = base[i * 3] + size[0] / 2;
      p.setZ(i, Math.sin(t - x * 0.006) * x * 0.05);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
  });
  return (
    <group position={position}>
      <mesh position-y={FLOOR_Y + 20}>
        <cylinderGeometry args={[180, 200, 40, 24]} />
        <meshStandardMaterial color="#2a2d31" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position-y={FLOOR_Y + pole / 2}>
        <cylinderGeometry args={[18, 22, pole, 12]} />
        <meshStandardMaterial color="#d0d3d7" metalness={1} roughness={0.25} />
      </mesh>
      <mesh position-y={FLOOR_Y + pole + 30}>
        <sphereGeometry args={[40, 16, 12]} />
        <meshStandardMaterial color="#e3c26b" metalness={1} roughness={0.2} />
      </mesh>
      <mesh geometry={geo} position={[size[0] / 2 + 20, FLOOR_Y + pole - size[1] / 2 - 40, 0]} castShadow>
        <meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.85} />
      </mesh>
    </group>
  );
}

function Flags() {
  // вдоль задней стены, за боковыми трибунами — по обе стороны от пресс-волла
  const codes = ['kz', 'uz', 'kg', 'tj', 'tm', 'kz'];
  const z = HALL_BACK + 3100;
  return codes.map((c, i) => {
    const left = i < 3;
    const k = left ? i : i - 3;
    const x = left ? CX - 5800 - k * 1700 : CX + 5800 + k * 1700;
    return <Flag key={`${c}${i}`} code={c} phase={i} position={[x, 0, z]} />;
  });
}

/* ------------------------- Ферма и прожекторы ------------------------- */

/** Решётчатая ферма: 4 трубы и диагонали, одним InstancedMesh. */
function Truss({ from, to, size = 290 }) {
  const ref = useRef(null);
  const items = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const up = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const list = [];
    const s = size / 2;
    const corners = [
      [s, s],
      [s, -s],
      [-s, s],
      [-s, -s],
    ];
    corners.forEach(([u, v]) => {
      const c = a.clone().addScaledVector(dir, len / 2).addScaledVector(side, u).addScaledVector(up, v);
      list.push({ pos: c, quat: q, len, r: 24 });
    });
    const steps = Math.floor(len / size);
    for (let i = 0; i < steps; i += 1) {
      corners.forEach(([u, v], k) => {
        const [u2, v2] = corners[(k + 1) % 4 === 2 ? 3 : (k + 1) % 4];
        const p1 = a.clone().addScaledVector(dir, i * size).addScaledVector(side, u).addScaledVector(up, v);
        const p2 = a.clone().addScaledVector(dir, (i + 1) * size).addScaledVector(side, u2).addScaledVector(up, v2);
        const d = p2.clone().sub(p1);
        list.push({ pos: p1.clone().addScaledVector(d, 0.5), quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), len: d.length(), r: 12 });
      });
    }
    return list;
  }, [from, to, size]);
  const mat = useMemo(() => {
    const t = withRepeat(metal(), 1, 4);
    return new THREE.MeshStandardMaterial({ ...t, color: '#e2e5e8', metalness: 1, roughness: 1 });
  }, []);
  useEffect(() => {
    const m = new THREE.Matrix4();
    items.forEach((it, i) => {
      m.compose(it.pos, it.quat, new THREE.Vector3(it.r / 24, it.len, it.r / 24));
      ref.current.setMatrixAt(i, m);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, mat, items.length]} castShadow>
      <cylinderGeometry args={[24, 24, 1, 8]} />
    </instancedMesh>
  );
}

/** Луч прожектора: яркий у фонаря, тающий к полу (только high и выше). */
const beamFade = (() => {
  let t = null;
  return () => {
    if (t) return t;
    t = canvasTexture(4, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.6, '#3a3a3a');
      gr.addColorStop(1, '#000000');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };
})();

function Spotlight({ position, target, color = '#fff4e6', intensity = 1.1, angle = 0.32, beams, real = true }) {
  const group = useRef(null);
  const tgt = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(...target);
    return o;
  }, [target]);
  const len = useMemo(() => new THREE.Vector3(...position).distanceTo(new THREE.Vector3(...target)), [position, target]);
  const cone = useMemo(() => {
    const g = new THREE.ConeGeometry(Math.tan(angle) * len * 0.8, len, 32, 1, true);
    g.translate(0, -len / 2, 0);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [len, angle]);
  useEffect(() => () => cone.dispose(), [cone]);
  useEffect(() => {
    group.current?.lookAt(tgt.position);
  }, [tgt]);
  return (
    <>
      <primitive object={tgt} />
      <group ref={group} position={position}>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[120, 160, 300, 20]} />
          <meshStandardMaterial color="#141619" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position-z={152}>
          <circleGeometry args={[120, 24]} />
          <meshBasicMaterial color={glow(color, 4)} toneMapped={false} />
        </mesh>
        {beams && (
          <mesh geometry={cone}>
            <meshBasicMaterial color={color} alphaMap={beamFade()} transparent opacity={0.07} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}
      </group>
      {/* каждый настоящий источник — расчёт в каждом пикселе каждого материала;
          на низком и среднем качестве часть прожекторов только светится */}
      {real && <spotLight position={position} target={tgt} color={color} intensity={intensity} angle={angle} penumbra={0.55} decay={0} distance={0} />}
    </>
  );
}

function LightRig({ quality }) {
  const y = FLOOR_Y + 6200;
  const x0 = CX - TABLE_W / 2 - 1400;
  const x1 = CX + TABLE_W / 2 + 1400;
  const z0 = BACK_Z - 1200;
  const z1 = FRONT_Z + 1800;
  const level = rank(quality);
  const beams = level >= 2;
  const realSpots = [1, 2, 3, 7][level];
  const boost = [1.6, 1.3, 1.15, 1][level]; // меньше прожекторов — оставшиеся ярче
  const spots = [
    { pos: [x0 + 600, y - 200, z1], at: [CX - 300, 0, -H * 0.5] },
    { pos: [x1 - 600, y - 200, z1], at: [CX + 300, 0, -H * 0.5] },
    { pos: [CX, y - 200, z1], at: [CX, 0, -H * 0.3], intensity: 0.8 },
    { pos: [x0 + 600, y - 200, z0], at: [CX - 300, 0, Z2] },
    { pos: [x1 - 600, y - 200, z0], at: [CX + 300, 0, Z2] },
    { pos: [CX - 3500, y - 200, z0 - 800], at: [CX, FLOOR_Y + 2000, BACK_Z - 2600], color: '#e8f4ff', intensity: 0.7, angle: 0.45 },
    { pos: [CX + 3500, y - 200, z0 - 800], at: [CX, FLOOR_Y + 2000, BACK_Z - 2600], color: '#e8f4ff', intensity: 0.7, angle: 0.45 },
  ];
  return (
    <group>
      <Truss from={[x0, y, z0]} to={[x1, y, z0]} />
      <Truss from={[x0, y, z1]} to={[x1, y, z1]} />
      <Truss from={[x0, y, z0]} to={[x0, y, z1]} />
      <Truss from={[x1, y, z0]} to={[x1, y, z1]} />
      {/* тросы к потолку */}
      {[
        [x0, z0],
        [x1, z0],
        [x0, z1],
        [x1, z1],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, (y + CEIL) / 2, z]}>
          <cylinderGeometry args={[5, 5, CEIL - y, 6]} />
          <meshStandardMaterial color="#555" metalness={1} roughness={0.4} />
        </mesh>
      ))}
      {spots.map((s, i) => (
        <Spotlight key={i} position={s.pos} target={s.at} color={s.color} intensity={(s.intensity ?? 1.1) * boost} angle={s.angle} beams={beams} real={i < realSpots} />
      ))}
      {beams && <Sparkles count={120} scale={[TABLE_W + 2000, 5000, -BACK_Z + 2000]} position={[CX, FLOOR_Y + 3000, MID_Z]} size={3} speed={0.12} opacity={0.35} color="#fff6e0" noise={1} />}
    </group>
  );
}

/* ------------------------------ Трибуны ------------------------------ */

const SEAT_COLORS = ['#1f5fbf', '#1f5fbf', '#2a70d6', '#6b2f8f'];

/** Кресло-ракушка: сиденье и спинка одной геометрией. */
function seatGeometry() {
  const seat = new THREE.BoxGeometry(440, 60, 400);
  seat.translate(0, 420, 40);
  const back = new THREE.BoxGeometry(440, 420, 50);
  back.rotateX(-0.12);
  back.translate(0, 640, -170);
  const leg = new THREE.BoxGeometry(60, 400, 60);
  leg.translate(0, 200, 0);
  const g = mergeGeometries([seat, back, leg]);
  seat.dispose();
  back.dispose();
  leg.dispose();
  return g;
}

/**
 * Трибуна: ступени из бетона, кресла (InstancedMesh), проходы с подсветкой ступеней,
 * перила вдоль проходов и стеклянное ограждение спереди. Ряды уходят по локальной −Z.
 */
function Bleacher({ position, rotationY = 0, width = 9000, rows = 10, aisles = 3, banner }) {
  const seats = useRef(null);
  const riser = usePbr(concrete, [width / 3000, 0.4], { color: '#8b9096', roughness: 1 });
  const rail = usePbr(metal, [1, 6], { color: '#d4d8dc', metalness: 1, roughness: 1 });
  const geo = useMemo(seatGeometry, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const seatMat = useMemo(() => new THREE.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.3 }), []);
  const depth = 800;
  const rise = 420;
  const aisle = 1100;
  const blocks = aisles + 1;
  const blockW = (width - aisles * aisle) / blocks;
  const perRow = Math.floor(blockW / 500);
  const layout = useMemo(() => {
    const list = [];
    for (let r = 0; r < rows; r += 1) {
      for (let b = 0; b < blocks; b += 1) {
        const bx = -width / 2 + b * (blockW + aisle);
        for (let s = 0; s < perRow; s += 1) {
          list.push({ x: bx + 250 + s * 500, y: FLOOR_Y + 250 + r * rise, z: -r * depth, color: SEAT_COLORS[(b + (r > rows / 2 ? 1 : 0)) % SEAT_COLORS.length] });
        }
      }
    }
    return list;
  }, [rows, blocks, blockW, perRow, width]);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    layout.forEach((it, i) => {
      m.makeTranslation(it.x, it.y, it.z);
      seats.current.setMatrixAt(i, m);
      seats.current.setColorAt(i, c.set(it.color));
    });
    seats.current.instanceMatrix.needsUpdate = true;
    seats.current.instanceColor.needsUpdate = true;
    seats.current.computeBoundingSphere();
  }, [layout]);
  return (
    <group position={position} rotation-y={rotationY}>
      {Array.from({ length: rows }, (_, r) => (
        <mesh key={r} position={[0, FLOOR_Y + (250 + r * rise) / 2, -r * depth]} material={riser} castShadow receiveShadow>
          <boxGeometry args={[width, 250 + r * rise, depth]} />
        </mesh>
      ))}
      <instancedMesh ref={seats} args={[geo, seatMat, layout.length]} castShadow receiveShadow />
      {/* проходы: полоски на ступенях и перила */}
      {Array.from({ length: aisles }, (_, a) => {
        const x = -width / 2 + (a + 1) * blockW + a * aisle + aisle / 2;
        const run = rows * depth;
        const climb = rows * rise;
        const angle = Math.atan2(climb, run);
        return (
          <group key={a}>
            {Array.from({ length: rows }, (_, r) => (
              <mesh key={r} position={[x, FLOOR_Y + 250 + r * rise + 2, -r * depth + depth / 2 - 30]}>
                <boxGeometry args={[aisle - 200, 4, 40]} />
                <meshBasicMaterial color={glow('#ffd84a', 1.4)} toneMapped={false} />
              </mesh>
            ))}
            <mesh position={[x, FLOOR_Y + 250 + climb / 2 + 900, -run / 2 + depth / 2]} rotation-x={Math.PI / 2 - angle} material={rail}>
              <cylinderGeometry args={[22, 22, Math.hypot(run, climb), 10]} />
            </mesh>
          </group>
        );
      })}
      {/* стеклянное ограждение и баннер */}
      <mesh position={[0, FLOOR_Y + 550, depth / 2 + 30]}>
        <boxGeometry args={[width, 1100, 20]} />
        <meshPhysicalMaterial color="#cfe8f0" roughness={0.05} transparent opacity={0.25} clearcoat={1} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 1110, depth / 2 + 30]} rotation-z={Math.PI / 2} material={rail}>
        <cylinderGeometry args={[25, 25, width, 10]} />
      </mesh>
      {banner && (
        <mesh position={[0, FLOOR_Y + 520, depth / 2 + 50]}>
          <planeGeometry args={[Math.min(width - 600, 6000), 600]} />
          <meshStandardMaterial map={banner} roughness={0.9} />
        </mesh>
      )}
    </group>
  );
}

function Stands({ team, teamLogo }) {
  const logo = useImage(teamLogo);
  const banner = useTexture(
    () =>
      canvasTexture(2048, 205, (g, w, h) => {
        g.fillStyle = EVENT.blue;
        g.fillRect(0, 0, w, h);
        if (logo) {
          const k = Math.min(300 / logo.naturalWidth, 160 / logo.naturalHeight);
          g.fillStyle = '#fff';
          g.fillRect(30, 15, 340, 175);
          g.drawImage(logo, 200 - (logo.naturalWidth * k) / 2, 102 - (logo.naturalHeight * k) / 2, logo.naturalWidth * k, logo.naturalHeight * k);
        }
        g.fillStyle = '#fff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = 'italic 900 100px Roboto, sans-serif';
        g.fillText(`GO ${team.toUpperCase()}!`, w / 2 + (logo ? 150 : 0), h / 2 + 6, w - 500);
      }),
    [team, logo],
  );
  const side = TABLE_W / 2 + 4300;
  return (
    <group>
      <Bleacher position={[CX, 0, FRONT_Z + 6200]} rotationY={Math.PI} width={14000} rows={9} aisles={4} banner={banner} />
      <Bleacher position={[CX - side, 0, MID_Z - 600]} rotationY={Math.PI / 2} width={9000} rows={8} aisles={2} banner={banner} />
      <Bleacher position={[CX + side, 0, MID_Z - 600]} rotationY={-Math.PI / 2} width={9000} rows={8} aisles={2} banner={banner} />
    </group>
  );
}

/* ------------------- Базовые ценности на стенах зала ------------------- */

const CORE_VALUES = ['DISCOVERY', 'INNOVATION', 'IMPACT', 'INCLUSION', 'TEAMWORK', 'FUN'];
const CV_COLORS = ['#3fe3cf', '#f0e973', '#9be15d', '#d59cd6', '#5ea8ff', '#ff9a5c'];

function CoreValuesBanner() {
  const tex = useTexture(
    () =>
      canvasTexture(4096, 300, (g, w, h) => {
        g.fillStyle = EVENT.blue;
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffffff';
        g.fillRect(0, h - 18, w, 18);
        g.textBaseline = 'middle';
        g.font = 'italic 900 64px Roboto, sans-serif';
        g.fillStyle = '#ffffff';
        g.textAlign = 'left';
        g.fillText('CORE VALUES', 60, h / 2);
        const x0 = 620;
        const step = (w - x0 - 40) / CORE_VALUES.length;
        CORE_VALUES.forEach((v, i) => {
          const x = x0 + i * step;
          g.fillStyle = CV_COLORS[i];
          g.beginPath();
          g.arc(x + 34, h / 2, 26, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#ffffff';
          g.font = '800 70px Roboto, sans-serif';
          g.fillText(v, x + 80, h / 2 + 4, step - 100);
        });
      }),
    [],
  );
  const w = 14000;
  const h = w * (300 / 4096);
  const y = FLOOR_Y + 3000;
  return (
    <group>
      <mesh position={[CX - HALL_X + 40, y, MID_Z + 1500]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} roughness={0.85} />
      </mesh>
      <mesh position={[CX + HALL_X - 40, y, MID_Z + 1500]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} roughness={0.85} />
      </mesh>
    </group>
  );
}

/* ------------------------- Стенды команды ------------------------- */

/** Ролл-ап (X-баннер) на стойке: картинка, рамка и растяжки. */
function RollUp({ map, size, position, rotationY = 0 }) {
  const [w, h] = size;
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position-y={h / 2 + 120} castShadow>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={map} roughness={0.75} side={THREE.DoubleSide} userData={{ noMicro: true }} />
      </mesh>
      <mesh position={[0, 60, -10]} castShadow>
        <boxGeometry args={[w + 80, 120, 160]} />
        <meshStandardMaterial color="#9aa1a8" metalness={0.8} roughness={0.35} />
      </mesh>
      <mesh position={[0, h + 130, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[14, 14, w + 40, 8]} />
        <meshStandardMaterial color="#c0c4c8" metalness={0.9} roughness={0.3} />
      </mesh>
      <mesh position={[0, h / 2 + 120, -30]}>
        <cylinderGeometry args={[12, 12, h + 40, 8]} />
        <meshStandardMaterial color="#c0c4c8" metalness={0.9} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Баннеры команды: два X-баннера у столов и квадратный стенд партнёров у пресс-волла. */
function TeamStands() {
  const xImg = useImage(BRAND.teamXBanner);
  const sideImg = useImage(BRAND.teamSide);
  const x = useTexture(() => xImg && imageTexture(xImg), [xImg]);
  const side = useTexture(() => sideImg && imageTexture(sideImg), [sideImg]);
  const edge = TABLE_W / 2 + 2600;
  return (
    <group position-y={FLOOR_Y}>
      {x && (
        <>
          <RollUp map={x} size={[800, 1800]} position={[CX - edge, 0, BACK_Z + 400]} rotationY={0.25} />
          <RollUp map={x} size={[800, 1800]} position={[CX + edge, 0, BACK_Z + 400]} rotationY={-0.25} />
        </>
      )}
      {side && (
        <>
          <RollUp map={side} size={[2000, 2000]} position={[CX - 7000, 0, BACK_Z - 2200]} rotationY={0.3} />
          <RollUp map={side} size={[2000, 2000]} position={[CX + 7000, 0, BACK_Z - 2200]} rotationY={-0.3} />
        </>
      )}
    </group>
  );
}

/* ------------------------- Ограждение и судьи ------------------------- */

/** Столбики с лентой вокруг игровой зоны. */
function Stanchions() {
  const x0 = CX - TABLE_W / 2 - 1600;
  const x1 = CX + TABLE_W / 2 + 1600;
  const z0 = BACK_Z - 900;
  const z1 = FRONT_Z + 2600;
  const posts = [];
  const step = 1800;
  const pushLine = (ax, az, bx, bz) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    for (let i = 0; i < n; i += 1) posts.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, ax + ((bx - ax) * (i + 1)) / n, az + ((bz - az) * (i + 1)) / n]);
  };
  pushLine(x0, z1, x1, z1);
  pushLine(x0, z0, x0, z1);
  pushLine(x1, z0, x1, z1);
  return posts.map(([ax, az, bx, bz], i) => {
    const len = Math.hypot(bx - ax, bz - az);
    return (
      <group key={i}>
        <group position={[ax, FLOOR_Y, az]}>
          <mesh position-y={15}>
            <cylinderGeometry args={[160, 170, 30, 24]} />
            <meshStandardMaterial color="#2a2c30" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position-y={480}>
            <cylinderGeometry args={[30, 30, 940, 14]} />
            <meshStandardMaterial color="#d8dadc" metalness={1} roughness={0.2} />
          </mesh>
        </group>
        <mesh position={[(ax + bx) / 2, FLOOR_Y + 900, (az + bz) / 2]} rotation-y={-Math.atan2(bz - az, bx - ax)}>
          <boxGeometry args={[len, 50, 3]} />
          <meshStandardMaterial color={EVENT.blue} roughness={0.7} />
        </mesh>
      </group>
    );
  });
}

function RefereeDesk() {
  const sign = useTexture(() => plaque('REFEREE', 'Robot Game'), []);
  return (
    <group position={[CX - TABLE_W / 2 - 1200, FLOOR_Y, FRONT_Z + 400]} rotation-y={Math.PI / 2}>
      <mesh position-y={370} castShadow receiveShadow>
        <boxGeometry args={[1600, 740, 700]} />
        <meshStandardMaterial color="#f0f1f2" roughness={0.6} />
      </mesh>
      <mesh position={[0, 370, 352]}>
        <planeGeometry args={[1400, 440]} />
        <meshStandardMaterial map={sign} roughness={0.6} />
      </mesh>
      <mesh position={[-300, 752, 0]}>
        <boxGeometry args={[340, 16, 240]} />
        <meshStandardMaterial color="#9aa0a6" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[-300, 870, -115]} rotation-x={-0.25}>
        <boxGeometry args={[340, 230, 10]} />
        <meshStandardMaterial color="#9aa0a6" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[-300, 870, -109]} rotation-x={-0.25}>
        <planeGeometry args={[320, 200]} />
        <meshBasicMaterial color={glow('#cfe6ff', 0.9)} toneMapped={false} />
      </mesh>
      <mesh position={[350, 760, 80]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[210, 297]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </mesh>
    </group>
  );
}

/* ------------------------------ Экран ------------------------------ */

/** Большой экран над пресс-воллом на тросах. Текстура общая с монитором у стола. */
function Screen({ tv }) {
  const sw = 6000;
  const sh = 3000;
  const y = FLOOR_Y + 7300;
  const z = BACK_Z - 2400;
  return (
    <group position={[CX, y, z]}>
      <mesh position-z={-60} castShadow>
        <boxGeometry args={[sw + 200, sh + 200, 120]} />
        <meshStandardMaterial color="#0b0c0e" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh>
        <planeGeometry args={[sw, sh]} />
        <meshBasicMaterial map={tv} color={SCREEN} toneMapped={false} />
      </mesh>
      {[-sw / 2 + 400, sw / 2 - 400].map((x) => (
        <mesh key={x} position={[x, (CEIL - y) / 2 + sh / 4, -60]}>
          <cylinderGeometry args={[6, 6, CEIL - y - sh / 2, 6]} />
          <meshStandardMaterial color="#666" metalness={1} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

/** Таблички «TABLE 1» и «TABLE 2» на стойках у столов. */
function TableSigns() {
  const one = useTexture(() => plaque('TABLE 1'), []);
  const two = useTexture(() => plaque('TABLE 2'), []);
  return [
    [one, -H / 2, -1],
    [two, Z2, 1],
  ].map(([map, z, s], i) => (
    <group key={i} position={[CX + s * (TABLE_W / 2 + 500), FLOOR_Y, z]} rotation-y={-s * 0.6}>
      <mesh position-y={700}>
        <cylinderGeometry args={[20, 20, 1400, 10]} />
        <meshStandardMaterial color="#c8cbce" metalness={1} roughness={0.25} />
      </mesh>
      <mesh position-y={15}>
        <cylinderGeometry args={[180, 190, 30, 20]} />
        <meshStandardMaterial color="#2a2c30" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position-y={1520}>
        <boxGeometry args={[800, 250, 12]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {[7, -7].map((zz) => (
        <mesh key={zz} position={[0, 1520, zz]} rotation-y={zz > 0 ? 0 : Math.PI}>
          <planeGeometry args={[780, 240]} />
          <meshStandardMaterial map={map} roughness={0.5} />
        </mesh>
      ))}
    </group>
  ));
}

/* ------------------------------ Сборка ------------------------------ */

/** Латиница для табло: кириллические названия команд и роботов — транслитом. */
const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', қ: 'q', л: 'l', м: 'm', н: 'n', ң: 'ng', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'u', ү: 'u', ф: 'f', х: 'kh', һ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', і: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ә: 'a' };
export function latin(text = '') {
  if (text.trim().toLowerCase() === 'альфа') return 'Alpha';
  return [...text]
    .map((ch) => {
      const lo = ch.toLowerCase();
      if (!(lo in LAT)) return ch;
      const t = LAT[lo];
      return ch === lo ? t : t.charAt(0).toUpperCase() + t.slice(1);
    })
    .join('');
}

export default function Arena({ tvRef, mapImageUrl, quality = 'high' }) {
  const fonts = useFontsReady();
  const banners = withBrand(useSettings().banners);
  const team = latin(tvRef?.current?.team ?? 'Team');
  const app = useImage(LOGO_URL);
  const teamImg = useImage(banners.team);
  const eventImg = useImage(banners.event);
  const tv = useTexture(() => canvasTexture(1600, 800, () => {}), []);
  const last = useRef('');

  // табло: перерисовка только при изменении данных
  useFrame(() => {
    const raw = tvRef?.current ?? {};
    const d = { ...raw, team: latin(raw.team), robot: latin(raw.robot) };
    const key = JSON.stringify([d.countdown, Math.ceil(d.remaining ?? 150), d.score, d.status, d.team, d.robot, d.missions?.length, !!app, !!teamImg, !!eventImg, fonts]);
    if (key === last.current) return;
    last.current = key;
    const c = tv.userData.canvas;
    drawTv(c.getContext('2d'), d, c.width, c.height, { app, team: teamImg, event: eventImg });
    tv.needsUpdate = true;
  });

  return (
    <group>
      <fogExp2 attach="fog" args={['#aeb5bd', 0.000022]} />
      <Floor quality={quality} />
      {/* неподвижное — склеивается в несколько мешей (StaticBatch) */}
      <StaticBatch version={`${fonts}|${quality}`}>
        <Hall />
        <Tables mapImageUrl={mapImageUrl} tv={tv} />
        <TableSigns key={`n${fonts}`} />
        <Backdrop key={`d${fonts}`} banners={banners} />
        <LightRig quality={quality} />
        <Stands key={`s${fonts}`} team={team} teamLogo={banners.team} />
        <Stanchions />
        <TeamStands />
        <CoreValuesBanner key={`cv${fonts}`} />
        <RefereeDesk key={`r${fonts}`} />
        <Screen tv={tv} />
      </StaticBatch>
      <Banners key={`b${fonts}`} banners={banners} />
      <Flags />
    </group>
  );
}
