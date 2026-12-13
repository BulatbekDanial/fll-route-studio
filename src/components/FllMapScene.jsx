/**
 * FllMapScene — 3D-сцена стола FLL.
 *
 *  • стол 2362 × 1143 мм, мат BIOGLOW 2019 × 1143 мм по центру, по бокам полосы дома;
 *  • клик по столу ставит точку маршрута, маркеры можно перетаскивать;
 *  • путь из плана (прямые и дуги, пунктир — задний ход), другие заезды — бледно;
 *  • отметки найденных проблем (касания моделей, борта, проскальзывание);
 *  • линейка: два клика — расстояние и угол;
 *  • эллипсы разброса: где робот окажется в 95 % заездов;
 *  • робот (children) в позе выбранной точки или в момент времени прогона (ползунок),
 *    насадки поворачиваются по командам моторов;
 *  • extras — дополнительные слои (модели миссий), их строит App;
 *  • physics — физическая симуляция (PhysicsRig): пока она идёт, робот и подвижные
 *    части моделей стоят там, где их тела в мире Rapier.
 *
 * Связь координат: поле (x, y) мм → мир three.js (x, 0, −y). Курс θ → rotation.y = θ.
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { BOUNDS, LAUNCH_AREAS, MAT, TABLE } from '../config/fieldConfig.js';
import { motorAnglesAt, poseAt } from '../lib/pathPlanner.js';
import PhysicsRig from './PhysicsRig.jsx';
import { PostFX, SceneEnvironment, SceneUpgrade, Shadows, rank } from './Graphics.jsx';
import { useSettings } from '../state/settingsStore.js';
import Arena from './Arena.jsx';
import { woodMaterial } from '../lib/pbrTextures.js';

const DEG = Math.PI / 180;
const W = MAT.width;
const H = MAT.height;
const FIELD_CENTER = new THREE.Vector3(W / 2, 0, -H / 2);

const COLORS = {
  start: '#f2cd37',
  point: '#36aebf',
  selected: '#d0569c',
  route: '#36aebf',
  reverse: '#d0569c',
  other: '#9ba2aa',
  footprint: '#36aebf',
};

const ISSUE_COLORS = { collision: '#f08a2c', wall: '#e5322d', slip: '#e5322d', speed: '#e5322d', launch: '#f2cd37' };

const toWorld = (x, y, h = 0) => [x, h, -y];
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export default function FllMapScene({ children, extras, onSelectWaypoint, arena = false, tvRef, ...props }) {
  const missionRootRef = useRef(null);
  const { quality } = useSettings();
  const level = rank(quality);
  const fx = level > 0;
  const [dpr, setDpr] = useState(1.5);
  const shadowSize = level >= 3 ? 4096 : 2048;
  return (
    <Canvas
      key={quality}
      dpr={fx ? dpr : [1, 2]}
      shadows={fx}
      gl={{ antialias: !fx, powerPreference: 'high-performance' }}
      camera={{ position: [W / 2, 1500, 1250], fov: 45, near: 5, far: 40000 }}
      onPointerMissed={() => onSelectWaypoint?.(null)}
    >
      {/* частота кадров проседает — снижаем разрешение рендера, растёт — возвращаем */}
      {fx && <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(Math.min(2, window.devicePixelRatio || 1.5))} flipflops={3} onFallback={() => setDpr(1)} />}
      <color attach="background" args={[arena ? '#d9dde1' : '#1d2023']} />
      {arena && <Arena tvRef={tvRef} mapImageUrl={props.mapImageUrl} quality={quality} />}
      {fx && <SceneEnvironment hdri={arena ? 'hall' : 'lobby'} intensity={arena ? 0.42 : 0.55} rotation={[0, Math.PI / 3, 0]} />}
      <SceneUpgrade quality={quality} />
      <Shadows quality={quality} />
      <hemisphereLight args={['#fff8ee', '#5a4f45', fx ? (arena ? 0.18 : 0.5) : 1.15]} />
      {/* «солнце» через световой фонарь крыши: тёплое, сверху сбоку */}
      <directionalLight
        position={[W * 0.3 - 900, 3200, 1400]}
        color={fx ? '#fff1dc' : '#ffffff'}
        intensity={fx ? (arena ? 0.95 : 1.2) : 1.5}
        castShadow={fx}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.00025}
        shadow-normalBias={1.2}
        shadow-radius={4}
        shadow-camera-left={-2200}
        shadow-camera-right={2200}
        shadow-camera-top={2200}
        shadow-camera-bottom={-2200}
        shadow-camera-near={100}
        shadow-camera-far={8000}
      >
        <object3D attach="target" position={[W / 2, 0, -H / 2]} />
      </directionalLight>
      <directionalLight position={[W, 1200, -H - 600]} intensity={fx ? 0.25 : 0.45} color="#dfe8ff" />
      <Table wood={fx} />
      <group ref={missionRootRef}>{extras}</group>
      <SceneContents onSelectWaypoint={onSelectWaypoint} missionRootRef={missionRootRef} {...props}>
        {children}
      </SceneContents>
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2 - 0.05} minDistance={150} maxDistance={arena ? 16000 : 6000} />
      <PostFX quality={quality} arena={arena} />
    </Canvas>
  );
}

function SceneContents({
  mapImageUrl,
  onMapError,
  waypoints,
  plan,
  segments,
  otherSegments,
  issues,
  spread,
  selectedId,
  mode,
  onAddWaypoint,
  onSelectWaypoint,
  onMoveWaypoint,
  onDragStart,
  robotPose,
  robotFootprint,
  playback,
  timeRef,
  timeUi,
  staticTime,
  triggerTimes,
  onTriggerIndex,
  attachmentRegistry,
  onPlaybackStep,
  onPlaybackEnd,
  view,
  follow,
  cursorRef,
  physics,
  missionRootRef,
  children,
}) {
  const controls = useThree((s) => s.controls);
  const robotContentRef = useRef(null);
  const dragId = useRef(null);
  const suppressClick = useRef(false);
  const ghostRef = useRef(null);
  const measureRef = useRef(null);
  const robotRef = useRef(null);

  // Конец перетаскивания — где бы ни отпустили кнопку мыши
  useEffect(() => {
    const endDrag = () => {
      if (!dragId.current) return;
      dragId.current = null;
      if (controls) controls.enabled = true;
      setTimeout(() => {
        suppressClick.current = false;
      }, 0);
    };
    window.addEventListener('pointerup', endDrag);
    return () => window.removeEventListener('pointerup', endDrag);
  }, [controls]);

  useEffect(() => {
    if (mode !== 'measure') measureRef.current?.clear();
    if (ghostRef.current) ghostRef.current.visible = false;
  }, [mode]);

  const toField = (e) => ({
    x: Math.round(clamp(e.point.x, BOUNDS.minX, BOUNDS.maxX)),
    y: Math.round(clamp(-e.point.z, BOUNDS.minY, BOUNDS.maxY)),
  });

  const handleMove = (e) => {
    const p = toField(e);
    if (cursorRef?.current) cursorRef.current.textContent = `X ${p.x} мм, Y ${p.y} мм`;
    if (dragId.current) {
      onMoveWaypoint(dragId.current, p);
      return;
    }
    if (mode === 'measure') measureRef.current?.move(p);
    if (ghostRef.current) {
      ghostRef.current.visible = mode === 'add';
      ghostRef.current.position.set(p.x, 0, -p.y);
    }
  };

  const handleOut = () => {
    if (ghostRef.current) ghostRef.current.visible = false;
    if (cursorRef?.current) cursorRef.current.textContent = '';
  };

  const handleClick = (e) => {
    // e.delta — сколько пикселей мышь прошла между нажатием и отпусканием: это был поворот камеры
    if (suppressClick.current || e.delta > 4) return;
    e.stopPropagation();
    const p = toField(e);
    if (mode === 'add') onAddWaypoint(p);
    else if (mode === 'measure') measureRef.current?.click(p);
    else onSelectWaypoint(null);
  };

  const startDrag = (id) => (e) => {
    if (e.nativeEvent.button !== 0 || mode === 'measure') return;
    e.stopPropagation();
    onSelectWaypoint(id);
    onDragStart?.(id);
    dragId.current = id;
    suppressClick.current = true;
    // выключаем камеру синхронно, до того как OrbitControls получит это же нажатие
    if (controls) controls.enabled = false;
  };

  return (
    <>
      <TableFloor onPointerMove={handleMove} onPointerOut={handleOut} onClick={handleClick} />
      <FieldMat imageUrl={mapImageUrl} onMapError={onMapError} />
      <GhostMarker ref={ghostRef} />
      <PathLines segments={otherSegments} color={COLORS.other} opacity={0.55} width={2} />
      <PathLines segments={segments} color={COLORS.route} width={3} />
      {waypoints.map((wp, i) => (
        <WaypointMarker
          key={wp.id}
          wp={wp}
          index={i}
          heading={plan.poses[i]?.heading ?? 90}
          selected={wp.id === selectedId}
          onPointerDown={startDrag(wp.id)}
        />
      ))}
      <IssueMarkers issues={issues} />
      <SpreadEllipses spread={spread} />
      <MeasureTool ref={measureRef} />
      <RobotRig
        ref={robotRef}
        plan={plan}
        staticPose={robotPose}
        staticTime={staticTime}
        playback={playback}
        timeRef={timeRef}
        timeUi={timeUi}
        triggerTimes={triggerTimes}
        onTriggerIndex={onTriggerIndex}
        attachmentRegistry={attachmentRegistry}
        footprint={robotFootprint}
        onStep={onPlaybackStep}
        onEnd={onPlaybackEnd}
        playerRef={physics?.playerRef}
        contentRef={robotContentRef}
      >
        {children}
      </RobotRig>
      {physics && (
        <PhysicsRig
          session={physics.session}
          playing={physics.playing}
          seek={physics.seek}
          rate={playback.rate}
          missionRootRef={missionRootRef}
          robotRootRef={robotRef}
          robotContentRef={robotContentRef}
          attachmentRegistry={attachmentRegistry}
          playerRef={physics.playerRef}
          onUpdate={physics.onUpdate}
          onError={physics.onError}
        />
      )}
      <CameraRig view={view} follow={follow} robotRef={robotRef} />
    </>
  );
}

/* ------------------------------ Стол и мат ------------------------------ */

/** Процедурная текстура мата: сетка 50/100/500 мм, подписи, зоны запуска. */
function createGridTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = W; // 1 пиксель = 1 мм
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.fillStyle = '#eef0ec';
  g.fillRect(0, 0, W, H);

  const strokeFor = (v) => {
    if (v % 500 === 0) return ['rgba(35,55,65,0.5)', 3];
    if (v % 100 === 0) return ['rgba(35,55,65,0.22)', 1.5];
    return ['rgba(35,55,65,0.08)', 1];
  };
  for (let x = 0; x <= W; x += 50) {
    const [color, width] = strokeFor(x);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  for (let y = 0; y <= H; y += 50) {
    const [color, width] = strokeFor(y);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(0, H - y); // верх холста — дальний борт (большие Y)
    g.lineTo(W, H - y);
    g.stroke();
  }

  LAUNCH_AREAS.forEach((a) => {
    g.strokeStyle = a.color;
    g.lineWidth = 8;
    g.beginPath();
    g.arc(a.cx, H - a.cy, a.r, Math.PI, 2 * Math.PI);
    g.stroke();
  });

  g.fillStyle = 'rgba(30,45,55,0.75)';
  g.font = '600 28px "Exo 2", sans-serif';
  g.fillText('0', 10, H - 12);
  for (let x = 500; x < W; x += 500) g.fillText(String(x), x + 8, H - 12);
  for (let y = 500; y < H; y += 500) g.fillText(String(y), 10, H - y - 10);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Пол стола целиком (мат + полосы дома). Он же принимает клики и движения мыши. */
function TableFloor(handlers) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[(BOUNDS.minX + BOUNDS.maxX) / 2, 0, -H / 2]} {...handlers}>
      <planeGeometry args={[TABLE.width, H]} />
      <meshStandardMaterial color="#c9cdd1" roughness={0.95} />
    </mesh>
  );
}

function FieldMat({ imageUrl, onMapError }) {
  const gl = useThree((s) => s.gl);
  const gridTexture = useMemo(createGridTexture, []);
  const [imageTexture, setImageTexture] = useState(null);
  const onMapErrorRef = useRef(onMapError);

  useEffect(() => {
    onMapErrorRef.current = onMapError;
  });

  useEffect(() => {
    if (!imageUrl) {
      setImageTexture(null);
      return undefined;
    }
    let cancelled = false;
    new THREE.TextureLoader().load(
      imageUrl,
      (texture) => {
        if (cancelled) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = gl.capabilities.getMaxAnisotropy();
        setImageTexture(texture);
      },
      undefined,
      () => {
        if (cancelled) return;
        setImageTexture(null);
        onMapErrorRef.current?.(`Не удалось загрузить ${imageUrl}. Положите файл в public${imageUrl} или загрузите изображение вручную.`);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [imageUrl, gl]);

  useEffect(() => () => imageTexture?.dispose(), [imageTexture]);

  return (
    <mesh rotation-x={-Math.PI / 2} position={[W / 2, 0.4, -H / 2]}>
      <planeGeometry args={[W, H]} />
      <meshStandardMaterial map={imageTexture ?? gridTexture} roughness={0.95} />
    </mesh>
  );
}

function Table({ wood = false }) {
  const { wallHeight: h, wallThickness: t } = TABLE;
  const cx = (BOUNDS.minX + BOUNDS.maxX) / 2;
  const walls = [
    { position: [cx, h / 2, t / 2], size: [TABLE.width + 2 * t, h, t] },
    { position: [cx, h / 2, -H - t / 2], size: [TABLE.width + 2 * t, h, t] },
    { position: [BOUNDS.minX - t / 2, h / 2, -H / 2], size: [t, h, H] },
    { position: [BOUNDS.maxX + t / 2, h / 2, -H / 2], size: [t, h, H] },
  ];
  return (
    <group>
      {walls.map((wall, i) =>
        wood ? (
          // борта из берёзовой фанеры, как на настоящих столах
          <mesh key={i} position={wall.position} material={woodMaterial(Math.max(wall.size[0], wall.size[2]), h)}>
            <boxGeometry args={wall.size} />
          </mesh>
        ) : (
          <mesh key={i} position={wall.position}>
            <boxGeometry args={wall.size} />
            <meshStandardMaterial color="#2b2e33" roughness={0.7} />
          </mesh>
        ),
      )}
      <mesh position={[cx, -12, -H / 2]}>
        <boxGeometry args={[TABLE.width + 2 * t + 120, 22, H + 2 * t + 120]} />
        <meshStandardMaterial color="#24272b" roughness={0.9} />
      </mesh>
    </group>
  );
}

/* --------------------------- Маршрут --------------------------- */

/** Маркер-«шпилька» LEGO: основание, стад сверху и стрелка курса. */
function WaypointMarker({ wp, index, heading, selected, onPointerDown }) {
  const color = selected ? COLORS.selected : index === 0 ? COLORS.start : COLORS.point;
  return (
    <group position={toWorld(wp.x, wp.y)} onPointerDown={onPointerDown} onClick={(e) => e.stopPropagation()}>
      <mesh position-y={4}>
        <cylinderGeometry args={[18, 18, 8, 32]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      <mesh position-y={11}>
        <cylinderGeometry args={[10, 10, 6, 24]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      <group rotation-y={heading * DEG}>
        <mesh position={[36, 4, 0]} rotation-z={-Math.PI / 2}>
          <coneGeometry args={[8, 18, 16]} />
          <meshStandardMaterial color={color} roughness={0.35} />
        </mesh>
      </group>
      <Html position={[0, 34, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div className="wp-label">{index + 1}</div>
      </Html>
    </group>
  );
}

const GhostMarker = forwardRef(function GhostMarker(_, ref) {
  return (
    <group ref={ref} visible={false}>
      <mesh position-y={4} raycast={() => null}>
        <cylinderGeometry args={[18, 18, 8, 32]} />
        <meshStandardMaterial color={COLORS.point} transparent opacity={0.45} />
      </mesh>
    </group>
  );
});

function PathLines({ segments = [], color, width, opacity = 1 }) {
  return segments.map((seg, i) => (
    <Line
      key={i}
      points={seg.points.map(([x, y]) => toWorld(x, y, 3))}
      color={seg.reverse && opacity === 1 ? COLORS.reverse : color}
      lineWidth={width}
      dashed={seg.reverse}
      dashSize={24}
      gapSize={14}
      transparent={opacity < 1}
      opacity={opacity}
    />
  ));
}

function IssueMarkers({ issues = [] }) {
  return issues.map((issue, i) => (
    <mesh key={i} position={toWorld(issue.x, issue.y, 2.5)} rotation-x={-Math.PI / 2} raycast={() => null}>
      <ringGeometry args={[16, 24, 32]} />
      <meshBasicMaterial color={ISSUE_COLORS[issue.kind] ?? '#e5322d'} transparent opacity={0.85} />
    </mesh>
  ));
}

/** Линейка: первый клик — начало, второй — конец, третий начинает заново. Esc сбрасывает. */
const MeasureTool = forwardRef(function MeasureTool(_, ref) {
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [fixed, setFixed] = useState(false);

  useImperativeHandle(ref, () => ({
    click(p) {
      if (!a || fixed) {
        setA(p);
        setB(p);
        setFixed(false);
      } else {
        setB(p);
        setFixed(true);
      }
    },
    move(p) {
      if (a && !fixed) setB(p);
    },
    clear() {
      setA(null);
      setB(null);
      setFixed(false);
    },
  }));

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setA(null);
        setB(null);
        setFixed(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!a || !b) return null;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return (
    <group>
      <Line points={[toWorld(a.x, a.y, 5), toWorld(b.x, b.y, 5)]} color="#f2cd37" lineWidth={3} />
      <mesh position={toWorld(a.x, a.y, 5)}>
        <sphereGeometry args={[6, 12, 8]} />
        <meshBasicMaterial color="#f2cd37" />
      </mesh>
      <mesh position={toWorld(b.x, b.y, 5)}>
        <sphereGeometry args={[6, 12, 8]} />
        <meshBasicMaterial color="#f2cd37" />
      </mesh>
      {length > 1 && (
        <Html position={toWorld((a.x + b.x) / 2, (a.y + b.y) / 2, 20)} center zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
          <div className="measure-label">
            {Math.round(length)} мм · {Math.round(angle)}°
          </div>
        </Html>
      )}
    </group>
  );
});

/* ---------------------------- Робот ---------------------------- */

/** Контур робота на мате и стрелка, показывающая его перед. */
function Footprint({ length, width, offset = 0 }) {
  const { outline, arrow } = useMemo(() => {
    const y = 1.5;
    const x0 = offset - length / 2;
    const x1 = offset + length / 2;
    const z = width / 2;
    return {
      outline: [[x0, y, -z], [x1, y, -z], [x1, y, z], [x0, y, z], [x0, y, -z]],
      arrow: [[x1 - 22, y, -14], [x1 + 10, y, 0], [x1 - 22, y, 14]],
    };
  }, [length, width, offset]);
  return (
    <>
      <Line points={outline} color={COLORS.footprint} lineWidth={1.5} />
      <Line points={arrow} color={COLORS.footprint} lineWidth={2.5} />
    </>
  );
}

const formatTime = (t) => `${t.toFixed(1)} с`;

/**
 * Группа робота. Позу ставим напрямую в useFrame, без ре-рендеров React.
 * playback.mode: 'static' — поза выбранной точки; 'timeline' — момент timeRef.current
 * (идёт сам при playing, двигается ползунком на паузе). Ползунок и подпись времени
 * обновляются прямо в DOM, а React узнаёт только о смене команды и об автосчёте.
 */
const RobotRig = forwardRef(function RobotRig(
  {
    plan,
    staticPose,
    staticTime,
    playback,
    timeRef,
    timeUi,
    triggerTimes,
    onTriggerIndex,
    attachmentRegistry,
    footprint,
    onStep,
    onEnd,
    playerRef,
    contentRef,
    children,
  },
  ref,
) {
  const group = useRef(null);
  const lastIndex = useRef(-1);
  const lastTrigger = useRef(-1);
  const ended = useRef(false);

  useImperativeHandle(ref, () => group.current);

  useEffect(() => {
    lastIndex.current = -1;
    ended.current = false;
  }, [playback.nonce]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;

    // Физика: поза и углы насадок — из симуляции
    const player = playerRef?.current;
    if (player) {
      const p = player.pose;
      g.position.set(p.x, 0, -p.y);
      g.rotation.y = p.heading * DEG;
      attachmentRegistry?.current?.forEach((a, i) => a.group.quaternion.setFromAxisAngle(a.axis, (player.motors[i] ?? 0) * a.ratio * DEG));
      return;
    }

    let pose = staticPose;
    let time = staticTime;
    const live = playback.mode === 'timeline' && plan.commands.length > 0;

    if (live) {
      if (playback.playing) timeRef.current = Math.min(plan.totalTime, timeRef.current + Math.min(dt, 0.1) * playback.rate);
      time = timeRef.current;
      const p = poseAt(plan, time);
      if (p) {
        pose = p;
        if (p.index !== lastIndex.current) {
          lastIndex.current = p.index;
          onStep?.(p.index);
        }
        if (playback.playing && p.done && !ended.current) {
          ended.current = true;
          onEnd?.();
        }
      }
      if (playback.playing && timeUi?.slider.current) {
        timeUi.slider.current.value = String(time);
        if (timeUi.label.current) timeUi.label.current.textContent = formatTime(time);
      }
      let k = 0;
      while (k < triggerTimes.length && triggerTimes[k] <= time) k += 1;
      if (k !== lastTrigger.current) {
        lastTrigger.current = k;
        onTriggerIndex?.(k);
      }
    } else {
      lastTrigger.current = -1;
    }

    g.position.set(pose.x, 0, -pose.y);
    g.rotation.y = pose.heading * DEG;

    const attachments = attachmentRegistry?.current;
    if (attachments?.length) {
      const angles = motorAnglesAt(plan, time);
      attachments.forEach((a) => a.group.quaternion.setFromAxisAngle(a.axis, (angles[a.port] ?? 0) * a.ratio * DEG));
    }
  });

  return (
    <group ref={group}>
      <group ref={contentRef}>{children}</group>
      <Footprint {...footprint} />
    </group>
  );
});

/** Эллипсы разброса: в 95 % заездов центр оси колёс окажется внутри. */
function SpreadEllipses({ spread = [] }) {
  return spread.map((e, i) => {
    if (!(e.rx > 2)) return null;
    const a = e.angle * DEG;
    const points = [];
    for (let k = 0; k <= 40; k += 1) {
      const t = (k / 40) * Math.PI * 2;
      const lx = Math.cos(t) * e.rx;
      const ly = Math.sin(t) * Math.max(e.ry, 1);
      points.push(toWorld(e.x + lx * Math.cos(a) - ly * Math.sin(a), e.y + lx * Math.sin(a) + ly * Math.cos(a), 2.2));
    }
    return <Line key={i} points={points} color="#f2cd37" lineWidth={2} transparent opacity={0.85} />;
  });
}

/* ---------------------------- Камера ---------------------------- */

const VIEWS = {
  perspective: [W / 2, 1500, 1250],
  top: [W / 2, 2600, -H / 2 + 1],
  front: [W / 2, 420, 1500],
  side: [-1700, 700, -H / 2],
  // трансляция: из-за ближней трибуны, за столом виден экран с таймером
  arena: [W / 2, 1700, 4800],
};

function CameraRig({ view, follow, robotRef }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (!controls) return;
    camera.position.set(...(VIEWS[view.type] ?? VIEWS.perspective));
    controls.target.copy(FIELD_CENTER);
    controls.update();
  }, [view.type, view.nonce, controls, camera]);

  // Слежение: цель камеры плавно идёт за роботом, камера сдвигается вместе с ней
  useFrame(() => {
    if (!follow || !controls || !robotRef.current) return;
    tmp.copy(robotRef.current.position).sub(controls.target).multiplyScalar(0.08);
    controls.target.add(tmp);
    camera.position.add(tmp);
    controls.update();
  });

  return null;
}
