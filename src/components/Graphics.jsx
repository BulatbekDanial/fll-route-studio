/**
 * Графический конвейер по уровню качества (settingsStore.QUALITY):
 *  low    — без эффектов, простой свет;
 *  medium — HDRI-освещение, тени, свечение ярких бликов, ACES, SMAA;
 *  high   — плюс SSAO (N8AO), отражающий пол, микрорельеф материалов;
 *  ultra  — плюс мягкие тени PCSS 4096, размытие краёв кадра, лёгкие зерно и аберрация.
 *
 * Освещение от окружения — HDRI-панорамы CC0 из @pmndrs/assets (вшиты base64, работают
 * без интернета). Туман по высоте — lib/heightFog.js.
 */
import { Suspense, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, SoftShadows } from '@react-three/drei';
import { Bloom, ChromaticAberration, EffectComposer, N8AO, Noise, SMAA, TiltShift2, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { suspend } from 'suspend-react';
import * as THREE from 'three';
import { plastic } from '../lib/pbrTextures.js';

const HDRI = {
  hall: () => import('@pmndrs/assets/hdri/hall.exr.js').then((m) => m.default),
  lobby: () => import('@pmndrs/assets/hdri/lobby.exr.js').then((m) => m.default),
  warehouse: () => import('@pmndrs/assets/hdri/warehouse.exr.js').then((m) => m.default),
};

export const rank = (q) => ({ low: 0, medium: 1, high: 2, ultra: 3 })[q] ?? 2;

function Hdri({ name, intensity, rotation }) {
  const url = suspend(HDRI[name], ['hdri', name]);
  return <Environment files={url} environmentIntensity={intensity} environmentRotation={rotation} />;
}

/**
 * Освещение от окружения. HDRI зала + несколько светящихся панелей для бликов.
 * Пока панорама грузится (доли секунды), работают панели.
 */
export function SceneEnvironment({ hdri = 'hall', intensity = 1, rotation = [0, 0, 0] }) {
  return (
    <Suspense
      fallback={
        <Environment resolution={128} frames={1} environmentIntensity={intensity}>
          <Lightformer form="rect" intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 6, 1]} />
        </Environment>
      }
    >
      <Hdri name={hdri} intensity={intensity} rotation={rotation} />
    </Suspense>
  );
}

const seenMesh = new WeakSet(); // меши с настроенными тенями
const seenMat = new WeakSet(); // материалы, получившие микрорельеф

function isPlainStandard(m) {
  return (
    m &&
    (m.type === 'MeshStandardMaterial' || m.type === 'MeshPhysicalMaterial') &&
    !m.map &&
    !m.normalMap &&
    !m.roughnessMap &&
    m.toneMapped !== false &&
    !m.transparent &&
    !m.userData?.noMicro
  );
}

/**
 * Раз в ~0.7 с обходит сцену: включает тени новым мешам и (от high) добавляет
 * однотонным материалам микрорельеф — царапины, отпечатки, пыль, — чтобы пластик
 * и краска не выглядели идеально ровными.
 */
export function SceneUpgrade({ quality }) {
  const scene = useThree((s) => s.scene);
  const tick = useRef(0);
  const level = rank(quality);
  useFrame(() => {
    if (level < 1) return;
    tick.current += 1;
    if (tick.current % 45 !== 1) return;
    const micro = level >= 2 ? plastic() : null;
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (!seenMesh.has(o)) {
        seenMesh.add(o);
        const transparent = [].concat(o.material).some((m) => m?.transparent || m?.blending > 1);
        if (!transparent && !o.userData.noShadow) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      }
      if (!micro) return;
      // большие плоскости (пол, потолок, стены) не трогаем: царапины на них вышли бы гигантскими
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if ((o.geometry.boundingSphere?.radius ?? 0) * o.scale.x > 1500) return;
      for (const m of [].concat(o.material)) {
        if (seenMat.has(m) || !isPlainStandard(m)) continue;
        seenMat.add(m);
        m.roughnessMap = micro.roughnessMap;
        m.normalMap = micro.normalMap;
        m.normalScale = new THREE.Vector2(0.25, 0.25);
        // карта задаёт 0.28–0.75, поэтому множитель подбираем так, чтобы среднее не ушло
        m.roughness = Math.min(1, (m.roughness ?? 0.5) * 1.6);
        m.needsUpdate = true;
      }
    });
  });
  return null;
}

/** Мягкие тени PCSS (ультра): полутень шире, чем дальше предмет от тени. */
export function Shadows({ quality }) {
  return rank(quality) >= 3 ? <SoftShadows size={18} samples={12} focus={0.6} /> : null;
}

export function PostFX({ quality, arena = false }) {
  const level = rank(quality);
  const gl = useThree((st) => st.gl);
  // контекст WebGL потерян (сброс видеокарты) — без постобработки, иначе композитор падает
  if (level === 0 || !gl.getContextAttributes()) return null;
  return (
    <EffectComposer multisampling={0} enableNormalPass={level >= 2}>
      {level >= 2 ? <N8AO aoRadius={50} distanceFalloff={1} intensity={2.4} quality={level >= 3 ? 'high' : 'medium'} halfRes={level < 3} /> : null}
      {/* глубина резкости как у камеры трансляции: резкая полоса по центру кадра, края мягко размыты.
          Классический DepthOfField по буферу глубины конфликтует с SSAO (петля кадра в WebGL). */}
      {level >= 3 ? <TiltShift2 blur={0.12} taper={0.55} start={[0.5, 0.0]} end={[0.5, 1.0]} samples={8} /> : null}
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.1} intensity={arena ? 0.55 : 0.6} radius={0.65} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {level >= 3 ? <ChromaticAberration offset={[0.0005, 0.0004]} radialModulation modulationOffset={0.4} /> : null}
      {level >= 3 ? <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.35} /> : null}
      <Vignette offset={0.3} darkness={0.45} />
      <SMAA />
    </EffectComposer>
  );
}
