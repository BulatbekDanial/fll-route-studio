/**
 * Склейка неподвижной части сцены. Зал, трибуны, стойки и столы — сотни отдельных мешей,
 * а каждый меш — отдельный вызов отрисовки. Через мгновение после появления все неподвижные
 * меши внутри сливаются по материалу в несколько больших; исходные скрываются (ими по-прежнему
 * владеет React). Анимированные части сюда не кладём; InstancedMesh и прозрачное не трогаем.
 * version — меняется, когда содержимое пересоздаётся (например, после загрузки шрифтов).
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function signature(geometry) {
  const names = Object.keys(geometry.attributes).sort().join(',');
  return `${names}|${geometry.index ? 'i' : 'n'}`;
}

const hex = (c) => (c ? c.getHexString() : '');
const id = (t) => t?.uuid ?? '';

/** Ключ по свойствам: в JSX у каждого меша свой экземпляр материала, даже одинаковый. */
function materialKey(m) {
  return [
    m.type,
    hex(m.color),
    hex(m.emissive),
    m.emissiveIntensity,
    m.roughness,
    m.metalness,
    m.envMapIntensity,
    m.side,
    m.toneMapped,
    m.flatShading,
    m.vertexColors,
    m.opacity,
    m.alphaTest,
    m.sheen,
    m.clearcoat,
    id(m.map),
    id(m.normalMap),
    id(m.roughnessMap),
    id(m.metalnessMap),
    id(m.emissiveMap),
    id(m.alphaMap),
    id(m.aoMap),
  ].join('/');
}

export default function StaticBatch({ children, version = 0, delay = 1200 }) {
  const ref = useRef(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const merged = [];
    const hidden = [];
    const timer = setTimeout(() => {
      root.updateMatrixWorld(true);
      const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const buckets = new Map();
      root.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || o.userData.batched) return;
        if (Array.isArray(o.material) || o.material.transparent || o.userData.dynamic) return;
        const geo = o.geometry;
        if (!geo?.attributes.position || geo.morphAttributes.position) return;
        const key = `${materialKey(o.material)}|${signature(geo)}|${o.receiveShadow ? 1 : 0}`;
        if (!buckets.has(key)) buckets.set(key, { material: o.material, receive: o.receiveShadow, items: [] });
        buckets.get(key).items.push(o);
      });
      for (const { material, receive, items } of buckets.values()) {
        if (items.length < 2) continue;
        const parts = items.map((o) => {
          const g = o.geometry.clone();
          g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
          g.clearGroups();
          return g;
        });
        const geometry = mergeGeometries(parts, false);
        parts.forEach((g) => g.dispose());
        if (!geometry) continue;
        const mesh = new THREE.Mesh(geometry, material);
        mesh.receiveShadow = receive;
        mesh.userData.batched = true;
        mesh.userData.noShadow = true; // большие склейки в карту теней не рисуем
        root.add(mesh);
        merged.push(mesh);
        items.forEach((o) => {
          o.visible = false;
          hidden.push(o);
        });
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      merged.forEach((m) => {
        root.remove(m);
        m.geometry.dispose();
      });
      hidden.forEach((o) => {
        o.visible = true;
      });
    };
  }, [version, delay]);
  return <group ref={ref}>{children}</group>;
}
