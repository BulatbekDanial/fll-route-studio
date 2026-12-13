/**
 * Склейка разобранной LDraw-модели для быстрой отрисовки.
 * LDrawLoader выдаёт по мешу и по набору линий на каждую деталь (у робота — сотни объектов,
 * сотни вызовов отрисовки и столько же в карте теней). Здесь всё сливается по материалам:
 * один меш на цвет и одни линии рёбер на цвет. Условные линии (контур по силуэту) убираются —
 * их шейдер считает каждую вершину каждый кадр, а на вид они почти ничего не дают.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js';

/**
 * Упрощение сетки: детали из Studio идут в высоком разрешении (штифт — 1500 треугольников,
 * а их в роботе десятки и они спрятаны в балках). Схлопываем рёбра с ошибкой меньше
 * ~0.5 % размера модели — на столе разница не видна, треугольников в 4–6 раз меньше.
 */
async function simplify(geometry) {
  // вершины сливаем только по положению: иначе каждый острый угол — шов, и схлопывать нечего
  geometry.deleteAttribute('normal');
  const indexed = mergeVertices(geometry, 0.01);
  geometry.dispose();
  const index = indexed.index.array;
  if (index.length >= 3000) {
    try {
      await MeshoptSimplifier.ready;
      MeshoptSimplifier.useExperimentalFeatures = true; // нужен для Prune
      const positions = indexed.getAttribute('position').array;
      const [out, error] = MeshoptSimplifier.simplify(
        Uint32Array.from(index),
        positions instanceof Float32Array ? positions : Float32Array.from(positions),
        3,
        Math.floor((index.length * 0.15) / 3) * 3,
        0.004,
        ['Prune'],
      );
      indexed.setIndex(new THREE.BufferAttribute(out, 1));
      indexed.userData.simplifyError = error;
    } catch (e) {
      console.warn('упрощение модели пропущено', e);
    }
  }
  // нормали заново: гладко внутри грани, резко на рёбрах острее 40°
  const result = toCreasedNormals(indexed, THREE.MathUtils.degToRad(40));
  indexed.dispose();
  return result;
}

/** Рёбра короче min (LDU) — мелкие кольца шипов и штифтов высокого разрешения — убираем. */
function pruneLines(geometry, min = 2.5) {
  const pos = geometry.getAttribute('position').array;
  const keep = [];
  for (let i = 0; i + 5 < pos.length; i += 6) {
    const dx = pos[i] - pos[i + 3];
    const dy = pos[i + 1] - pos[i + 4];
    const dz = pos[i + 2] - pos[i + 5];
    if (dx * dx + dy * dy + dz * dz >= min * min) for (let k = 0; k < 6; k += 1) keep.push(pos[i + k]);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  geometry.dispose();
  return out;
}

/** Кусок геометрии [start, start + count) без индексов, только нужные атрибуты. */
function slice(geometry, start, count, names) {
  const src = geometry.index ? geometry.toNonIndexed() : geometry;
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const attr = src.getAttribute(name);
    const size = attr.itemSize;
    const end = Math.min(attr.count, start + count);
    const array = new Float32Array((end - start) * size);
    for (let i = start, j = 0; i < end; i += 1) {
      for (let k = 0; k < size; k += 1, j += 1) array[j] = attr.getComponent(i, k);
    }
    out.setAttribute(name, new THREE.BufferAttribute(array, size));
  }
  if (src !== geometry) src.dispose();
  return out;
}

function collect(buckets, object, names) {
  const geo = object.geometry;
  if (!geo?.getAttribute('position')) return;
  if (names.includes('normal') && !geo.getAttribute('normal')) geo.computeVertexNormals();
  const materials = [].concat(object.material);
  const groups = Array.isArray(object.material) && geo.groups.length ? geo.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
  for (const group of groups) {
    const material = materials[group.materialIndex ?? 0];
    if (!material) continue;
    const total = (geo.index ?? geo.getAttribute('position')).count;
    const part = slice(geo, group.start, Math.min(group.count, total - group.start), names);
    part.applyMatrix4(object.matrixWorld);
    if (!buckets.has(material)) buckets.set(material, []);
    buckets.get(material).push(part);
  }
}

export async function mergeLDraw(root) {
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const meshes = new Map();
  const lines = new Map();
  root.traverse((o) => {
    if (o.isConditionalLine) return;
    if (o.isMesh) collect(meshes, o, ['position', 'normal']);
    else if (o.isLineSegments) collect(lines, o, ['position']);
  });

  const out = new THREE.Group();
  out.name = root.name;
  out.userData = { ...root.userData };
  const build = async (buckets, make, post) => {
    for (const [material, parts] of buckets) {
      let geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
      if (parts.length > 1) parts.forEach((p) => p.dispose());
      if (!geometry) continue;
      geometry = await post(geometry);
      geometry.applyMatrix4(inverse);
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
      out.add(make(geometry, material));
    }
  };
  await build(
    meshes,
    (g, m) => {
      // глянец LDraw (шероховатость 0.3) под HDRI даёт пересвет белых деталей — пластик LEGO матовее
      if (!m.userData.frsTuned) {
        m.roughness = Math.max(m.roughness ?? 0.5, 0.5);
        m.envMapIntensity = 0.8;
        m.userData.frsTuned = true;
      }
      return new THREE.Mesh(g, m);
    },
    simplify,
  );
  await build(
    lines,
    (g, m) => {
      const l = new THREE.LineSegments(g, m);
      l.userData.noShadow = true;
      l.userData.ldrawEdges = true;
      return l;
    },
    async (g) => pruneLines(g),
  );
  return out;
}
