/**
 * Робот по умолчанию — «Альфа»: коробчатая база на SPIKE Prime (15 × 17 модулей, хаб сверху
 * сзади, колёса внутри корпуса) и быстросъёмная насадка на переднем доке.
 *
 * Корпус собран из настоящих по форме балок Technic: скруглённые концы, сквозные отверстия
 * через каждые 8 мм, пластик с лаковым бликом, штифты в отверстиях, кабели от хаба.
 * Для физики есть простые хитбоксы (корпус, хаб, насадка), весь декор помечен noCollide.
 * Подвижные части насадки регистрируются в attachmentRegistry:
 *   порт C — подъёмная стрела (ось Z), порт D — боковой рычаг (ось Y).
 * Начало координат — середина оси колёс на полу, перед смотрит вдоль +X.
 */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { DEFAULT_ROBOT } from '../config/fieldConfig.js';

const C = {
  black: '#1b1d20',
  azure: '#2fb3c6',
  yellow: '#f5cd2f',
  magenta: '#c2398f',
  gray: '#a6acaf',
  dark: '#5b6168',
  white: '#f2f3f2',
  red: '#c9292d',
  blue: '#1f5fbf',
  tan: '#d8c99b',
  tyre: '#151617',
  core: '#16181b',
};

// Слои балок снизу вверх; на каждой стороне цвета идут кусками, стороны сдвинуты
const LAYERS = [
  ['black'],
  ['azure', 'black', 'azure'],
  ['black', 'black', 'yellow'],
  ['yellow', 'black'],
  ['magenta', 'azure'],
  ['black', 'yellow', 'black'],
  ['azure', 'azure', 'black'],
  ['black', 'magenta'],
  ['azure', 'black'],
];

const STUD = 8;
const NO = { noCollide: true };
// хитбокс без картинки: материал невидим, сам меш видим для сборщика коллайдеров
const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });

/* ---------------------- общие материалы и геометрии ---------------------- */

const materials = new Map();
/** Пластик LEGO: лёгкий лак, мягкий блик. */
function plastic(color, opts = {}) {
  const key = `${color}|${JSON.stringify(opts)}`;
  if (!materials.has(key)) {
    materials.set(
      key,
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.3, ...opts }),
    );
  }
  return materials.get(key);
}

const beamGeos = new Map();
/** Балка Technic на n отверстий: контур со скруглёнными концами, отверстия насквозь. */
function beamGeometry(n) {
  if (beamGeos.has(n)) return beamGeos.get(n);
  const r = 3.6;
  const len = (n - 1) * STUD;
  const s = new THREE.Shape();
  s.moveTo(0, -r);
  s.lineTo(len, -r);
  s.absarc(len, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(0, r);
  s.absarc(0, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  for (let i = 0; i < n; i += 1) {
    const h = new THREE.Path();
    h.absarc(i * STUD, 0, 2.45, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 7.2, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.3, bevelSegments: 2, curveSegments: 14 });
  g.translate(-len / 2, 0, -3.6); // центр балки в начале координат
  beamGeos.set(n, g);
  return g;
}

const gearGeos = new Map();
/** Шестерня: зубья по окружности, отверстие под крестовую ось. */
function gearGeometry(teeth, radius, depth = 4) {
  const key = `${teeth}|${radius}`;
  if (gearGeos.has(key)) return gearGeos.get(key);
  const s = new THREE.Shape();
  const inner = radius - 1.8;
  for (let i = 0; i < teeth; i += 1) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = ((i + 0.25) / teeth) * Math.PI * 2;
    const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
    const a3 = ((i + 0.75) / teeth) * Math.PI * 2;
    const pts = [
      [inner, a0],
      [radius, a1],
      [radius, a2],
      [inner, a3],
    ];
    pts.forEach(([rr, a], k) => (i === 0 && k === 0 ? s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)));
  }
  s.closePath();
  const hole = new THREE.Path();
  const w = 0.9;
  const l = 2.4;
  [
    [w, l],
    [w, w],
    [l, w],
    [l, -w],
    [w, -w],
    [w, -l],
    [-w, -l],
    [-w, -w],
    [-l, -w],
    [-l, w],
    [-w, w],
    [-w, l],
  ].forEach(([x, y], i) => (i ? hole.lineTo(x, y) : hole.moveTo(x, y)));
  hole.closePath();
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.25, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  gearGeos.set(key, g);
  return g;
}

/** Шина 62.4 × 20: профиль вращения со скруглёнными краями и протектором. */
function tyreGeometry(r, width) {
  const pts = [];
  const rin = r * 0.7;
  const e = 3.5;
  pts.push(new THREE.Vector2(rin, -width / 2));
  for (let i = 0; i <= 8; i += 1) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, -width / 2 + e + Math.sin(a) * e));
  }
  for (let i = 1; i < 6; i += 1) {
    const y = -width / 2 + e + ((width - 2 * e) * i) / 6;
    pts.push(new THREE.Vector2(i % 2 ? r - 1.2 : r, y));
  }
  for (let i = 0; i <= 8; i += 1) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - e + Math.cos(a) * e, width / 2 - e + Math.sin(a) * e));
  }
  pts.push(new THREE.Vector2(rin, width / 2));
  return new THREE.LatheGeometry(pts, 48);
}

/* ------------------------------ детали ------------------------------ */

/** Балка на n отверстий; along: 'x' — вдоль корпуса, 'z' — поперёк; holes: куда смотрят отверстия. */
function Beam({ n, color, position, along = 'x', holes = 'side', collide = false, rotation }) {
  // базовая геометрия: длина по X, отверстия по Z
  let rot = rotation;
  if (!rot) {
    if (along === 'x') rot = holes === 'side' ? [0, 0, 0] : [Math.PI / 2, 0, 0];
    else rot = holes === 'side' ? [0, Math.PI / 2, 0] : [Math.PI / 2, 0, Math.PI / 2];
  }
  return (
    <mesh geometry={beamGeometry(n)} material={plastic(C[color] ?? color)} position={position} rotation={rot} userData={collide ? {} : NO} castShadow receiveShadow />
  );
}

function Box({ size, position, color, collide = false, rotation, material }) {
  return (
    <mesh position={position} rotation={rotation} userData={collide ? {} : NO} material={material ?? plastic(C[color] ?? color)} castShadow receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  );
}

function Cyl({ r, h, position, rotation, color, collide = false, segments = 24, material }) {
  return (
    <mesh position={position} rotation={rotation} userData={collide ? {} : NO} material={material ?? plastic(C[color] ?? color)} castShadow>
      <cylinderGeometry args={[r, r, h, segments]} />
    </mesh>
  );
}

/** Невидимый хитбокс. */
function Hitbox({ size, position }) {
  return (
    <mesh position={position} material={HIDDEN}>
      <boxGeometry args={size} />
    </mesh>
  );
}

/** Разбить n модулей на k кусков (целые модули, сумма — n). */
function split(n, k) {
  const base = Math.floor(n / k);
  return Array.from({ length: k }, (_, i) => base + (i < n % k ? 1 : 0));
}

/** Стенки корпуса: слои балок по периметру, отверстиями наружу. */
function Walls({ L, Wd, y0, top }) {
  const out = [];
  const pins = [];
  const nx = Math.floor(L / STUD);
  const nz = Math.floor((Wd - 16) / STUD); // торцы — между боковыми стенками
  const count = Math.min(LAYERS.length, Math.floor((top - y0) / STUD));
  for (let i = 0; i < count; i += 1) {
    const y = y0 + i * STUD + STUD / 2;
    [
      { along: 'x', n: nx, fixed: Wd / 2 - 3.6 },
      { along: 'z', n: nz, fixed: L / 2 - 3.6 },
      { along: 'x', n: nx, fixed: -Wd / 2 + 3.6 },
      { along: 'z', n: nz, fixed: -L / 2 + 3.6 },
    ].forEach((side, s) => {
      const pattern = LAYERS[i].map((_, k) => LAYERS[i][(k + s) % LAYERS[i].length]);
      const parts = split(side.n, pattern.length);
      let c = (-side.n * STUD) / 2;
      parts.forEach((n, k) => {
        const mid = c + (n * STUD) / 2;
        c += n * STUD;
        const pos = side.along === 'x' ? [mid, y, side.fixed] : [side.fixed, y, mid];
        out.push(<Beam key={`${i}-${s}-${k}`} n={n} color={pattern[k]} along={side.along} position={pos} />);
        // штифты: в каждом третьем слое, в отверстии у стыка
        if (i % 3 === 1 && n > 2) {
          const px = mid - ((n - 1) * STUD) / 2 + STUD;
          const out3 = side.along === 'x' ? [px, y, side.fixed + Math.sign(side.fixed) * 4.2] : [side.fixed + Math.sign(side.fixed) * 4.2, y, px];
          pins.push({ pos: out3, along: side.along, blue: (i + k + s) % 2 === 0 });
        }
      });
    });
  }
  return (
    <>
      {out}
      {pins.map((p, i) => (
        <group key={`p${i}`} position={p.pos} rotation={p.along === 'x' ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]}>
          <Cyl r={2.5} h={1.6} color={p.blue ? 'blue' : 'black'} segments={14} />
          <Cyl r={3.1} h={0.6} position={[0, -0.9, 0]} color={p.blue ? 'blue' : 'black'} segments={14} />
        </group>
      ))}
    </>
  );
}

/** Хаб SPIKE Prime: жёлтое основание, белая крышка, кнопка с подсветкой, матрица 5 × 5, порты. */
function Hub({ position }) {
  const lit = [1, 3, 5, 9, 10, 14, 16, 18, 22];
  const pixel = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffe0b0', emissiveIntensity: 2.2, toneMapped: false }), []);
  const off = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a2d31', roughness: 0.6 }), []);
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#0c0d0f', roughness: 0.1, clearcoat: 1 }), []);
  const ring = useMemo(() => new THREE.MeshStandardMaterial({ color: '#36aebf', emissive: '#22d8c2', emissiveIntensity: 1.6, toneMapped: false }), []);
  return (
    <group position={position}>
      <RoundedBox args={[56, 21, 88]} radius={4} smoothness={3} position={[0, 10.5, 0]} material={plastic(C.yellow)} userData={NO} castShadow />
      <RoundedBox args={[56, 13, 88]} radius={4} smoothness={3} position={[0, 25.5, 0]} material={plastic(C.white, { clearcoat: 0.8 })} userData={NO} castShadow />
      <Hitbox size={[56, 32, 88]} position={[0, 16, 0]} />
      {/* матрица под стеклом */}
      <mesh position={[8, 32.1, 0]} rotation-x={-Math.PI / 2} material={glass} userData={NO}>
        <planeGeometry args={[27, 27]} />
      </mesh>
      {Array.from({ length: 25 }, (_, i) => (
        <mesh key={i} position={[8 + (Math.floor(i / 5) - 2) * 5, 32.3, ((i % 5) - 2) * 5]} rotation-x={-Math.PI / 2} material={lit.includes(i) ? pixel : off} userData={NO}>
          <planeGeometry args={[3.4, 3.4]} />
        </mesh>
      ))}
      {/* кнопка: кольцо подсветки и сама кнопка */}
      <mesh position={[-16, 32.2, 0]} rotation-x={-Math.PI / 2} material={ring} userData={NO}>
        <ringGeometry args={[6.2, 7.8, 32]} />
      </mesh>
      <Cyl r={6} h={1.6} position={[-16, 32.6, 0]} color="white" />
      {/* малые кнопки и порты по бокам */}
      {[-14, 14].map((z) => (
        <mesh key={z} position={[-16, 32.15, z]} rotation-x={-Math.PI / 2} material={plastic(C.white)} userData={NO}>
          <circleGeometry args={[3.2, 20]} />
        </mesh>
      ))}
      {[-1, 1].flatMap((side) =>
        [-28, 0, 28].map((z) => (
          <group key={`${side}${z}`} position={[side * 28.3, 9, z]}>
            <Box size={[1.2, 8, 12]} position={[0, 0, 0]} color="#2a2d31" />
            <Box size={[0.6, 2, 8]} position={[side * 0.4, 0, 0]} color="#111" />
          </group>
        )),
      )}
    </group>
  );
}

/** Кабель от порта хаба: трубка по плавной кривой. */
function Cable({ points }) {
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, 1.6, 8, false), [points]);
  useLayoutEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={plastic('#121314', { roughness: 0.6, clearcoat: 0.2 })} userData={NO} />;
}

function Wheel({ r, side, axleTrack }) {
  const tyre = useMemo(() => tyreGeometry(r, 20), [r]);
  useLayoutEffect(() => () => tyre.dispose(), [tyre]);
  return (
    <group position={[0, r, (side * axleTrack) / 2]} rotation-x={Math.PI / 2}>
      <mesh geometry={tyre} material={plastic(C.tyre, { roughness: 0.85, clearcoat: 0 })} userData={NO} castShadow />
      <Cyl r={r} h={20} collide material={HIDDEN} />
      <Cyl r={r * 0.7} h={19} color="gray" />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return <Cyl key={i} r={2.4} h={19.6} position={[Math.cos(a) * r * 0.42, 0, Math.sin(a) * r * 0.42]} color="#3a3f45" segments={12} />;
      })}
      <Cyl r={2.6} h={20.2} color="#3a3f45" segments={12} />
    </group>
  );
}

/* ------------------------------ робот ------------------------------ */

export default function AlphaRobot({ robot = DEFAULT_ROBOT, attachmentRegistry, idle = false, showAttachment = true }) {
  const { length: L, width: Wd, height: Ht, wheelDiameter, axleTrack, pivotOffset = 0 } = { ...DEFAULT_ROBOT, ...robot };
  const clr = 8;
  const hubH = 32;
  const top = Math.max(48, Ht - hubH); // крыша корпуса — на ней хаб и док насадки
  const r = wheelDiameter / 2;
  const hubX = -L / 2 + 28 + 4;
  const dockX0 = hubX + 28 + 4;
  const dockLen = L / 2 + 4 - dockX0;
  const nx = Math.floor(L / STUD);

  const arm = useRef(null);
  const sweeper = useRef(null);
  const gears = useRef([]);

  // Подвижные части насадки — в реестр для анимации и физики
  useLayoutEffect(() => {
    if (!attachmentRegistry || !showAttachment) return undefined;
    const list = [
      { port: 'C', ratio: 1, axis: new THREE.Vector3(0, 0, 1), group: arm.current },
      { port: 'D', ratio: 1, axis: new THREE.Vector3(0, 1, 0), group: sweeper.current },
    ].filter((a) => a.group);
    attachmentRegistry.current = list;
    return () => {
      if (attachmentRegistry.current === list) attachmentRegistry.current = [];
    };
  }, [attachmentRegistry, showAttachment, L, Wd, Ht]);

  // Шестерни дока крутятся вслед за стрелой и рычагом; в витрине — сами
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (idle) {
      if (arm.current) arm.current.rotation.z = (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.9;
      if (sweeper.current) sweeper.current.rotation.y = Math.sin(t * 0.7) * 0.6;
    }
    const a = arm.current ? new THREE.Euler().setFromQuaternion(arm.current.quaternion).z : 0;
    const b = sweeper.current ? new THREE.Euler().setFromQuaternion(sweeper.current.quaternion).y : 0;
    if (gears.current[0]) gears.current[0].rotation.z = a * 3;
    if (gears.current[1]) gears.current[1].rotation.z = -b * 3;
  });

  const armLen = 15; // модулей
  const armY = top + 16 + 20;
  const armX = L / 2 - 8;
  const span = Math.min(96, Wd - 24);

  const cables = useMemo(
    () =>
      [-1, 1].flatMap((side) => [
        [
          [hubX - 10, top + 9, side * 44.5],
          [hubX - 14, top + 6, side * 52],
          [hubX - 24, top - 2, side * 56],
          [hubX - 30, top - 14, side * 54],
        ],
        [
          [hubX + 14, top + 9, side * 44.5],
          [hubX + 20, top + 8, side * 52],
          [dockX0 + 6, top + 2, side * 54],
          [dockX0 + 14, top - 12, side * 54],
        ],
      ]),
    [hubX, top, dockX0],
  );

  return (
    <group>
      <group position-x={-pivotOffset}>
        {/* хитбокс корпуса и тёмное нутро, которое видно в отверстиях */}
        <Box size={[L - 8, top - clr, Wd - 8]} position={[0, (clr + top) / 2, 0]} color="core" collide />
        <Walls L={L} Wd={Wd} y0={clr} top={top} />
        {/* крыша: продольные балки по краям, красные штифты на доке */}
        {[-1, 1].map((sz) => (
          <Beam key={sz} n={nx} color="black" holes="up" position={[0, top + 3.6, sz * (Wd / 2 - 4)]} />
        ))}
        {[-1, 1].flatMap((sz) =>
          [dockX0 + 8, L / 2 - 8].map((x) => <Cyl key={`${sz}${x}`} r={2.4} h={8} position={[x, top + 10, sz * (Wd / 2 - 4)]} color="red" segments={12} />),
        )}
        <Hub position={[hubX, top, 0]} />
        {cables.map((pts, i) => (
          <Cable key={i} points={pts} />
        ))}
        {/* датчик цвета под передом */}
        <RoundedBox args={[16, 10, 16]} radius={2} position={[L / 2 - 20, clr + 1, 0]} material={plastic(C.white)} userData={NO} />
        <mesh position={[L / 2 - 20, clr - 4.1, 0]} rotation-x={Math.PI / 2} userData={NO}>
          <circleGeometry args={[4, 20]} />
          <meshStandardMaterial color="#fff" emissive="#ffffff" emissiveIntensity={1.5} toneMapped={false} />
        </mesh>
      </group>

      {[1, -1].map((side) => (
        <Wheel key={side} r={r} side={side} axleTrack={axleTrack} />
      ))}

      {showAttachment && (
        <group position-x={-pivotOffset}>
          {/* насадка: серое основание из балок, башни с шестернями */}
          <Box size={[dockLen, 14, Wd - 18]} position={[dockX0 + dockLen / 2, top + 13, 0]} color="#8f969b" collide />
          {[-1, 0, 1].map((k) => (
            <Beam
              key={k}
              n={Math.max(2, Math.floor(dockLen / STUD))}
              color="gray"
              holes="side"
              position={[dockX0 + dockLen / 2, top + 13, k * ((Wd - 18) / 2 - 3.6)]}
            />
          ))}
          {[-1, 1].map((sz, i) => (
            <group key={sz} position={[dockX0 + dockLen * 0.4, top + 20, sz * 30]}>
              <Beam n={4} color="gray" rotation={[0, 0, Math.PI / 2]} position={[0, 13, 0]} />
              <Box size={[14, 26, 10]} position={[0, 13, 0]} color="#8f969b" collide />
              <mesh
                ref={(el) => {
                  gears.current[i] = el;
                }}
                geometry={gearGeometry(24, 12)}
                material={plastic(C.tan)}
                position={[0, 30, 0]}
                rotation-x={-Math.PI / 2}
                userData={NO}
                castShadow
              />
            </group>
          ))}
          {/* стойки стрелы и ось */}
          {[-1, 1].map((sz) => (
            <Beam key={sz} n={4} color="gray" rotation={[0, 0, Math.PI / 2]} position={[armX, top + 20 + 14, (sz * span) / 2]} collide />
          ))}
          <Cyl r={2.3} h={span + 16} position={[armX, armY, 0]} rotation={[Math.PI / 2, 0, 0]} color="#3a3f45" />

          {/* порт C: стрела из балок, в покое опущена вперёд */}
          <group ref={arm} position={[armX, armY, 0]}>
            <group rotation-z={-0.42}>
              {[-1, 1].map((sz) => (
                <Beam key={sz} n={armLen} color="gray" position={[((armLen - 1) * STUD) / 2, 0, (sz * (span - 8)) / 2]} collide />
              ))}
              <Beam n={Math.round(span / STUD)} color="azure" along="z" position={[(armLen - 1) * STUD, 0, 0]} collide />
              <RoundedBox args={[6, 36, span - 10]} radius={2} position={[(armLen - 1) * STUD + 5, -20, 0]} material={plastic(C.black)} castShadow />
              <RoundedBox args={[10, 6, span - 10]} radius={2} position={[(armLen - 1) * STUD + 8, -38, 0]} material={plastic(C.yellow)} castShadow />
            </group>
          </group>

          {/* порт D: боковой рычаг */}
          <group ref={sweeper} position={[L / 2 - 12, top + 10, Wd / 2 + 6]}>
            <Cyl r={3.2} h={14} color="#3a3f45" />
            <Beam n={9} color="black" position={[32, 0, 0]} collide />
            <RoundedBox args={[10, 16, 10]} radius={2} position={[68, -4, 0]} material={plastic(C.magenta)} castShadow />
          </group>
        </group>
      )}
    </group>
  );
}
