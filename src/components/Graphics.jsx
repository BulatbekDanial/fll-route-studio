/**
 * Графический конвейер сцены по уровню качества:
 *  low    — как раньше, без эффектов;
 *  medium — свечение ярких экранов и LED, сглаживание SMAA, виньетка, тени;
 *  high   — плюс затенение в углах (SSAO) и отражающий пол на арене (см. Arena).
 * Окружение для отражений собрано из светящихся панелей (Lightformer) — без HDR-файлов,
 * поэтому работает без интернета.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useRef } from 'react';

/** Мягкий студийный свет для отражений на пластике, металле и столе. */
export function StudioEnvironment({ arena = false }) {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={[arena ? '#05080c' : '#202428']} />
      <Lightformer form="rect" intensity={arena ? 0.9 : 2.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 6, 1]} />
      <Lightformer form="rect" intensity={1.2} color="#22d8c2" position={[-6, 2, -4]} rotation-y={Math.PI / 3} scale={[6, 2, 1]} />
      <Lightformer form="rect" intensity={1.0} color="#d59cd6" position={[6, 2, -4]} rotation-y={-Math.PI / 3} scale={[6, 2, 1]} />
      <Lightformer form="ring" intensity={1.4} color="#f0e973" position={[0, 3, 6]} scale={3} />
    </Environment>
  );
}

const seen = new WeakSet(); // меши, которым уже настроили тени (userData бывает общим или замороженным)

/** Включает тени у всех мешей сцены, кроме прозрачных и помеченных noShadow. */
export function ShadowSetup({ enabled }) {
  const scene = useThree((s) => s.scene);
  const tick = useRef(0);
  useFrame(() => {
    if (!enabled) return;
    tick.current += 1;
    if (tick.current % 45 !== 1) return; // новые модели (робот, миссии) подхватываются раз в ~0.7 с
    scene.traverse((o) => {
      if (!o.isMesh || seen.has(o)) return;
      seen.add(o);
      const transparent = [].concat(o.material).some((m) => m?.transparent || m?.blending > 1);
      if (transparent || o.userData.noShadow) return;
      o.castShadow = true;
      o.receiveShadow = true;
    });
  });
  return null;
}

export function PostFX({ quality, arena = false }) {
  if (quality === 'low') return null;
  return (
    <EffectComposer multisampling={0} enableNormalPass={quality === 'high'}>
      {quality === 'high' ? <N8AO aoRadius={60} distanceFalloff={1} intensity={2.2} quality="medium" halfRes /> : null}
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.15} intensity={arena ? 1.1 : 0.8} radius={0.75} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.25} darkness={arena ? 0.6 : 0.35} />
      <SMAA />
    </EffectComposer>
  );
}
