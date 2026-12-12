/**
 * Примитивы для упрощённых моделей миссий: кирпичи, балки Technic, рамы, шары, гибкие трубки.
 * Единицы — мм, ось Y вверх. Геометрии и материалы общие, поэтому сцена остаётся лёгкой.
 *
 * Физика (src/physics) строит хитбоксы прямо из этих мешей. nc — деталь без хитбокса
 * (декор), shape="box" — считать габаритом. <Body> выделяет подвижную часть модели.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

export const C = {
  lime: '#a4c639',
  green: '#2c9f4b',
  darkGreen: '#1f6b3a',
  brown: '#6b3a22',
  darkBrown: '#4b2a1a',
  tan: '#d9bb7b',
  darkTan: '#a8875a',
  lightGrey: '#a5a9ad',
  darkGrey: '#5b6066',
  black: '#2a2d31',
  white: '#eef0ef',
  red: '#c9292d',
  yellow: '#f2cd37',
  orange: '#ef8a2c',
  blue: '#1e66c8',
  azure: '#36aebf',
  magenta: '#c4458f',
  lavender: '#b9a4dd',
  transBlue: '#a8e4ea',
  transGreen: '#7fe08a',
  flesh: '#f6c08f',
};

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 20);
const SPHERE = new THREE.SphereGeometry(1, 18, 12);

/** Освобождает собственную геометрию компонента при её замене или размонтировании. */
function useDispose(geometry) {
  useEffect(() => () => geometry.dispose(), [geometry]);
}

const materials = new Map();
export function getMaterial(color, opacity = 1) {
  const key = `${color}:${opacity}`;
  if (!materials.has(key)) {
    materials.set(
      key,
      new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.02, transparent: opacity < 1, opacity }),
    );
  }
  return materials.get(key);
}

const NO_DATA = Object.freeze({});
const physicsData = (nc, shape) => (nc || shape ? { noCollide: Boolean(nc), shape } : NO_DATA);

/** Прямоугольный блок: s — [ширина, высота, глубина], p — центр, r — повороты. */
export function Box({ s, p = [0, 0, 0], r = [0, 0, 0], c, o = 1, nc }) {
  return <mesh geometry={BOX} material={getMaterial(c, o)} scale={s} position={p} rotation={r} userData={physicsData(nc)} />;
}

/** Цилиндр вдоль оси Y модели (поверните r, чтобы положить). */
export function Cyl({ rad, h, p = [0, 0, 0], r = [0, 0, 0], c, o = 1, nc, shape }) {
  return <mesh geometry={CYL} material={getMaterial(c, o)} scale={[rad, h, rad]} position={p} rotation={r} userData={physicsData(nc, shape)} />;
}

export function Ball({ rad, p = [0, 0, 0], c, s = [1, 1, 1], nc }) {
  return <mesh geometry={SPHERE} material={getMaterial(c)} scale={[rad * s[0], rad * s[1], rad * s[2]]} position={p} userData={physicsData(nc)} />;
}

/**
 * Подвижная часть модели — отдельное физическое тело. joint:
 *   { type: 'free' }                         свободная деталь (семя, домик, карта);
 *   { type: 'revolute', anchor, axis }       шарнир: anchor — точка на оси, axis — ось (в осях группы);
 *   { type: 'prismatic', axis }              ползун вдоль axis;
 *   limits: [min, max]                       рад или мм от исходного положения;
 *   spring: { rest, k, d }                   пружина держит координату rest;
 *   latch: { at, rest, by }                  защёлка: после at пружина держит rest;
 *                                            by — имя рычага той же модели, который её снимает;
 *   friction                                 вязкое трение ползуна или шарнира;
 *   tag: 'seed'                              метка для правил подсчёта.
 * Вне физики группа просто рисует детей; её position / rotation — анимация «выполнено».
 */
export function Body({ name, joint = { type: 'free' }, tag, density, children, ...group }) {
  return (
    <group name={name} userData={{ body: { name, tag, density, ...joint } }} {...group}>
      {children}
    </group>
  );
}

/** Балка Technic длиной n модулей (8 мм) вдоль оси X. */
export function Beam({ n, p, r = [0, 0, 0], c }) {
  return <Box s={[n * 8, 7.4, 7.4]} p={p} r={r} c={c} />;
}

/** Вертикальная стойка высотой h. */
export function Post({ h, p, r = [0, 0, 0], c, t = 7.4 }) {
  return <Box s={[t, h, t]} p={p} r={r} c={c} />;
}

/** Открытая рама Technic в плоскости XY (стоячая) шириной w и высотой h, повёрнутая на ry. */
export function FrameXY({ w, h, p = [0, 0, 0], ry = 0, c, t = 7.4 }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box s={[w, t, t]} p={[0, h / 2 - t / 2, 0]} c={c} />
      <Box s={[w, t, t]} p={[0, -h / 2 + t / 2, 0]} c={c} />
      <Box s={[t, h, t]} p={[w / 2 - t / 2, 0, 0]} c={c} />
      <Box s={[t, h, t]} p={[-w / 2 + t / 2, 0, 0]} c={c} />
    </group>
  );
}

/** Рама, лежащая на мате: w по X, d по Z. */
export function FrameFlat({ w, d, p = [0, 0, 0], c, t = 7.4 }) {
  return (
    <group position={p}>
      <Box s={[w, t, t]} p={[0, 0, d / 2 - t / 2]} c={c} />
      <Box s={[w, t, t]} p={[0, 0, -d / 2 + t / 2]} c={c} />
      <Box s={[t, t, d]} p={[w / 2 - t / 2, 0, 0]} c={c} />
      <Box s={[t, t, d]} p={[-w / 2 + t / 2, 0, 0]} c={c} />
    </group>
  );
}

/** Шипы LEGO на пластине nx × nz, p — центр верхней грани. */
export function Studs({ nx, nz, p = [0, 0, 0], c }) {
  const ref = useRef(null);
  const count = nx * nz;
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    let i = 0;
    for (let a = 0; a < nx; a += 1) {
      for (let b = 0; b < nz; b += 1) {
        m.makeScale(2.4, 1.8, 2.4);
        m.setPosition((a - (nx - 1) / 2) * 8, 0.9, (b - (nz - 1) / 2) * 8);
        ref.current.setMatrixAt(i, m);
        i += 1;
      }
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, [nx, nz]);
  return <instancedMesh ref={ref} args={[CYL, getMaterial(c), count]} position={p} />;
}

/** Пластина с шипами: nx × nz модулей, p — центр нижней грани. */
export function Plate({ nx, nz, p = [0, 0, 0], c, h = 3.2, studs = true }) {
  return (
    <group position={p}>
      <Box s={[nx * 8, h, nz * 8]} p={[0, h / 2, 0]} c={c} />
      {studs && <Studs nx={nx} nz={nz} p={[0, h, 0]} c={c} />}
    </group>
  );
}

/** Гибкая трубка или цепочка по точкам. Хитбокс — цепочка капсул вдоль кривой. */
export function Tube({ pts, rad = 3, c, closed = false, nc }) {
  const key = JSON.stringify(pts);
  const { geometry, chain } = useMemo(() => {
    const points = JSON.parse(key).map((q) => new THREE.Vector3(...q));
    const curve = new THREE.CatmullRomCurve3(points, closed);
    const samples = curve.getPoints(Math.max(4, points.length * 3)).map((v) => [v.x, v.y, v.z]);
    return {
      geometry: new THREE.TubeGeometry(curve, Math.max(24, points.length * 12), rad, 8, closed),
      chain: { pts: samples, rad, closed },
    };
  }, [key, rad, closed]);
  useDispose(geometry);
  return <mesh geometry={geometry} material={getMaterial(c)} userData={nc ? { noCollide: true } : { chain }} />;
}

export function Ring({ rad, t, p, r = [0, 0, 0], c, nc }) {
  const { geometry, chain } = useMemo(() => {
    const pts = [];
    for (let i = 0; i < 12; i += 1) pts.push([Math.cos((i / 12) * Math.PI * 2) * rad, Math.sin((i / 12) * Math.PI * 2) * rad, 0]);
    return { geometry: new THREE.TorusGeometry(rad, t, 10, 36), chain: { pts, rad: t, closed: true } };
  }, [rad, t]);
  useDispose(geometry);
  return <mesh geometry={geometry} material={getMaterial(c)} position={p} rotation={r} userData={nc ? { noCollide: true } : { chain }} />;
}

/** Лист-клин: основание шириной wid, кончик на расстоянии len вдоль +Z. */
export function Leaf({ len, wid, p, ry = 0, c, t = 5 }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-wid / 2, 0);
    shape.lineTo(wid / 2, 0);
    shape.quadraticCurveTo(wid * 0.35, len * 0.6, 0, len);
    shape.quadraticCurveTo(-wid * 0.35, len * 0.6, -wid / 2, 0);
    return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  }, [len, wid, t]);
  useDispose(geometry);
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <mesh geometry={geometry} material={getMaterial(c)} rotation={[Math.PI / 2, 0, 0]} position={[0, t, 0]} />
    </group>
  );
}

/** Минифигурка ~40 мм. */
export function Minifig({ p, ry = 0, torso = C.green, legs = C.darkTan, hat = null }) {
  return (
    <group position={p} rotation={[0, ry, 0]}>
      <Box s={[8, 12, 6]} p={[0, 6, 0]} c={legs} />
      <Box s={[10, 12, 6]} p={[0, 18, 0]} c={torso} />
      <Cyl rad={4} h={8} p={[0, 28, 0]} c={C.yellow} />
      {hat && <Cyl rad={6} h={3} p={[0, 33, 0]} c={hat} />}
    </group>
  );
}
