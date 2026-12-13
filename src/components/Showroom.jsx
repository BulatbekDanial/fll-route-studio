/**
 * Витрина робота: подиум с подсветкой сезона, студийный свет с отражениями, искры,
 * медленный облёт камеры и постобработка по уровню графики. Меню и гараж.
 */
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, MeshReflectorMaterial, OrbitControls, Sparkles } from '@react-three/drei';
import { useRef } from 'react';
import * as THREE from 'three';
import { FpsGuard, ShadowThrottle, PostFX, SceneEnvironment, SceneUpgrade, Shadows, dprFor, rank, shadowSizeFor } from './Graphics.jsx';
import { useSettings } from '../state/settingsStore.js';

const TEAL = '#22d8c2';
const LIME = '#c6de94';
const ORCHID = '#d59cd6';
const glow = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const up = new THREE.Vector3(0, 1, 0);
const tmpDir = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpLook = new THREE.Vector3();

function Turntable({ spin, children }) {
  const g = useRef(null);
  useFrame((_, dt) => {
    if (spin && g.current) g.current.rotation.y += dt * 0.3;
  });
  return <group ref={g}>{children}</group>;
}

/** Медленный облёт камеры вокруг подиума (для меню). shift сдвигает робота вправо по кадру. */
function Orbit({ radius, height, target, shift = 0 }) {
  useFrame(({ camera, clock }) => {
    const a = 0.8 + Math.sin(clock.elapsedTime * 0.08) * 0.5;
    camera.position.set(Math.cos(a) * radius, height + Math.sin(clock.elapsedTime * 0.2) * 20, Math.sin(a) * radius);
    tmpLook.set(...target);
    tmpDir.subVectors(tmpLook, camera.position).normalize();
    tmpRight.crossVectors(tmpDir, up).normalize();
    camera.lookAt(tmpLook.addScaledVector(tmpRight, -shift));
  });
  return null;
}

function Podium({ reflect, floor = true }) {
  return (
    <group>
      <mesh position-y={-9} receiveShadow>
        <cylinderGeometry args={[200, 215, 18, 96]} />
        <meshStandardMaterial color="#121a17" roughness={0.3} metalness={0.6} userData={{ noMicro: true }} />
      </mesh>
      <mesh position-y={0.4} rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[192, 96]} />
        {reflect ? (
          <MeshReflectorMaterial resolution={512} blur={[200, 60]} mixBlur={0.8} mixStrength={3} mirror={0.5} color="#0e1513" roughness={0.5} metalness={0.5} userData={{ noMicro: true }} />
        ) : (
          <meshStandardMaterial color="#0e1513" roughness={0.4} metalness={0.4} userData={{ noMicro: true }} />
        )}
      </mesh>
      <mesh position-y={0.8} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[192, 199, 96]} />
        <meshBasicMaterial color={glow(TEAL, 2.2)} toneMapped={false} />
      </mesh>
      <mesh position-y={-17.5} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[215, 232, 96]} />
        <meshBasicMaterial color={glow(LIME, 1.6)} transparent opacity={0.55} toneMapped={false} />
      </mesh>
      {/* пол студии (без него за подиумом видно фото раздела) */}
      {floor && (
        <mesh position-y={-18} rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[3000, 64]} />
          <meshStandardMaterial color="#070b0a" roughness={0.6} />
        </mesh>
      )}
    </group>
  );
}

export default function Showroom({
  children,
  spin = true,
  controls = true,
  orbit = false,
  shift = 0,
  camera = [330, 230, 330],
  target = [0, 55, 0],
  className = '',
  floor = true,
}) {
  const { quality } = useSettings();
  const level = rank(quality);
  const fx = level > 0;
  return (
    <div className={className}>
      <Canvas key={quality} shadows={fx} dpr={dprFor(quality)} camera={{ position: camera, fov: 36, near: 1, far: 12000 }} gl={{ alpha: true, antialias: !fx }}>
        {floor && <fog attach="fog" args={['#070b0a', 900, 3200]} />}
        {fx && <SceneEnvironment hdri="lobby" intensity={0.5} />}
        <SceneUpgrade quality={quality} />
        <Shadows quality={quality} />
        <hemisphereLight args={['#e8fff6', '#141c19', fx ? 0.5 : 0.9]} />
        <FpsGuard quality={quality} />
      <ShadowThrottle quality={quality} />
        <directionalLight position={[300, 520, 260]} intensity={2} castShadow shadow-mapSize={[shadowSizeFor(quality), shadowSizeFor(quality)]} shadow-bias={-0.0003} shadow-camera-left={-300} shadow-camera-right={300} shadow-camera-top={300} shadow-camera-bottom={-300} />
        <pointLight position={[-280, 180, -220]} intensity={70000} color={TEAL} />
        <pointLight position={[280, 140, -240]} intensity={60000} color={ORCHID} />
        <spotLight position={[0, 650, 0]} angle={0.42} penumbra={0.8} intensity={260000} color="#ffffff" />
        <Turntable spin={spin}>{children}</Turntable>
        <Podium reflect={level >= 3} floor={floor} />
        {!fx && <ContactShadows position={[0, 0.9, 0]} opacity={0.6} scale={500} blur={2.4} far={160} />}
        <Sparkles count={80} scale={[700, 400, 700]} position={[0, 180, 0]} size={5} speed={0.25} color={LIME} />
        {orbit && <Orbit radius={Math.hypot(camera[0], camera[2])} height={camera[1]} target={target} shift={shift} />}
        {controls && !orbit && <OrbitControls makeDefault target={target} enablePan={false} minDistance={180} maxDistance={900} maxPolarAngle={1.45} />}
        <PostFX quality={quality} />
      </Canvas>
    </div>
  );
}
