/**
 * Хитбоксы из того, что нарисовано.
 *
 * Обходим объект three.js и для каждого меша строим простую форму в системе координат
 * тела (frame): кирпич → параллелепипед, цилиндр → цилиндр, шар → шар, трубка → цепочка
 * капсул, всё остальное (детали LDraw, листья) → ориентированный габарит меша.
 * Поэтому хитбокс совпадает с видимой моделью без ручной разметки.
 *
 * Метки в userData меша:
 *   noCollide — декоративная деталь, хитбокс не нужен;
 *   shape: 'box' — считать габаритом, даже если это цилиндр или шар;
 *   chain: { pts, rad, closed } — трубка по точкам (в координатах меша);
 *   voxelize — цельный меш из CAD (STL, GLB): хитбоксы — вокселы по его поверхности.
 * Группа с userData.body — отдельное физическое тело: обход в неё не заходит.
 *
 * Все размеры здесь в мм; в метры переводит PhysicsSim.
 */
import * as THREE from 'three';

const rel = new THREE.Matrix4();
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const scl = new THREE.Vector3();
const tmp = new THREE.Vector3();
const MIN_HALF = 0.6; // мм — тоньше хитбокс не бывает

const isLineLike = (o) => o.isLine || o.isLineSegments || o.isLine2 || o.isLineSegments2 || o.isPoints || o.isSprite;

/**
 * Формы мешей поддерева root в системе координат с обратной матрицей frameInv.
 * stop(obj) → true: не заходить в этот объект (другое тело, насадка).
 */
export function collectShapes(root, frameInv, stop = () => false) {
  root.updateWorldMatrix(true, true);
  const shapes = [];
  const walk = (obj) => {
    if (obj !== root && stop(obj)) return;
    if (!obj.visible) return;
    if (obj.isMesh && !obj.isInstancedMesh && !isLineLike(obj) && !obj.userData.noCollide) {
      const s = meshShapes(obj, frameInv);
      for (const shape of s) shapes.push(shape);
    }
    for (const child of obj.children) walk(child);
  };
  walk(root);
  return shapes;
}

function meshShapes(mesh, frameInv) {
  const g = mesh.geometry;
  if (!g) return [];
  rel.multiplyMatrices(frameInv, mesh.matrixWorld);
  rel.decompose(pos, quat, scl);
  const sx = Math.abs(scl.x);
  const sy = Math.abs(scl.y);
  const sz = Math.abs(scl.z);
  const q = [quat.x, quat.y, quat.z, quat.w];
  const ud = mesh.userData;

  if (ud.chain) return chainShapes(ud.chain, rel, Math.max(sx, sy, sz));
  if (ud.voxelize) return voxelShapes(g, rel.clone());

  const type = g.type;
  const p = g.parameters ?? {};
  if (ud.shape !== 'box') {
    if (type === 'BoxGeometry') {
      return [cuboid([(p.width * sx) / 2, (p.height * sy) / 2, (p.depth * sz) / 2], [pos.x, pos.y, pos.z], q)];
    }
    if (type === 'CylinderGeometry' && Math.abs(sx - sz) < 1e-3 * Math.max(sx, 1)) {
      const r = Math.max(p.radiusTop, p.radiusBottom) * sx;
      return [{ kind: 'cylinder', halfHeight: Math.max(MIN_HALF, (p.height * sy) / 2), r: Math.max(MIN_HALF, r), pos: [pos.x, pos.y, pos.z], quat: q }];
    }
    if (type === 'SphereGeometry' && Math.abs(sx - sy) < 1e-3 * sx && Math.abs(sx - sz) < 1e-3 * sx) {
      return [{ kind: 'ball', r: Math.max(MIN_HALF, p.radius * sx), pos: [pos.x, pos.y, pos.z] }];
    }
  }

  // Ориентированный габарит меша
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox;
  if (!box || box.isEmpty()) return [];
  box.getCenter(tmp).applyMatrix4(rel);
  const size = box.getSize(new THREE.Vector3());
  return [cuboid([(size.x * sx) / 2, (size.y * sy) / 2, (size.z * sz) / 2], [tmp.x, tmp.y, tmp.z], q)];
}

function cuboid(half, p, q) {
  return { kind: 'cuboid', half: half.map((h) => Math.max(MIN_HALF, h)), pos: p, quat: q };
}

/** Трубка → капсулы между соседними точками. */
function chainShapes({ pts, rad, closed }, m, scale) {
  const world = pts.map((p) => new THREE.Vector3(...p).applyMatrix4(m));
  const r = Math.max(MIN_HALF, rad * scale);
  const out = [];
  const n = closed ? world.length : world.length - 1;
  for (let i = 0; i < n; i += 1) {
    const a = world[i];
    const b = world[(i + 1) % world.length];
    if (a.distanceTo(b) < 0.5) continue;
    out.push({ kind: 'capsule', a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], r });
  }
  return out;
}

const VOXEL_MM = 12;
const MAX_CELLS = 48; // по длинной стороне

/**
 * Поверхность меша → кубики сетки (в осях тела), соседние по X и Z сливаются в параллелепипеды.
 * Так цельная модель робота из CAD сталкивается своей формой, а не одним габаритным ящиком.
 */
function voxelShapes(geometry, m) {
  const pos = geometry.attributes.position;
  if (!pos) return [];
  const pts = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i).applyMatrix4(m);
    pts.set([v.x, v.y, v.z], i * 3);
    min.min(v);
    max.max(v);
  }
  const span = max.clone().sub(min);
  const cell = Math.max(VOXEL_MM, Math.max(span.x, span.y, span.z) / MAX_CELLS);
  const nx = Math.max(1, Math.ceil(span.x / cell));
  const ny = Math.max(1, Math.ceil(span.y / cell));
  const nz = Math.max(1, Math.ceil(span.z / cell));
  const filled = new Uint8Array(nx * ny * nz);
  const mark = (x, y, z) => {
    const ix = Math.min(nx - 1, Math.floor((x - min.x) / cell));
    const iy = Math.min(ny - 1, Math.floor((y - min.y) / cell));
    const iz = Math.min(nz - 1, Math.floor((z - min.z) / cell));
    filled[(iy * nz + iz) * nx + ix] = 1;
  };
  const index = geometry.index;
  const triCount = index ? index.count / 3 : pos.count / 3;
  const at = (t, k) => (index ? index.getX(t * 3 + k) : t * 3 + k) * 3;
  for (let t = 0; t < triCount; t += 1) {
    const a = at(t, 0);
    const b = at(t, 1);
    const c = at(t, 2);
    const edge = Math.max(
      Math.hypot(pts[a] - pts[b], pts[a + 1] - pts[b + 1], pts[a + 2] - pts[b + 2]),
      Math.hypot(pts[a] - pts[c], pts[a + 1] - pts[c + 1], pts[a + 2] - pts[c + 2]),
    );
    const n = Math.max(1, Math.ceil(edge / (cell / 2)));
    for (let i = 0; i <= n; i += 1) {
      for (let j = 0; j <= n - i; j += 1) {
        const u = i / n;
        const w = j / n;
        mark(
          pts[a] + (pts[b] - pts[a]) * u + (pts[c] - pts[a]) * w,
          pts[a + 1] + (pts[b + 1] - pts[a + 1]) * u + (pts[c + 1] - pts[a + 1]) * w,
          pts[a + 2] + (pts[b + 2] - pts[a + 2]) * u + (pts[c + 2] - pts[a + 2]) * w,
        );
      }
    }
  }
  // отрезки по X в каждом ряду, затем одинаковые отрезки соседних рядов по Z — в один ящик
  const shapes = [];
  for (let iy = 0; iy < ny; iy += 1) {
    const open = new Map(); // "x0-x1" → { z0, z1 }
    const flush = (key, run) => {
      const [x0, x1] = key.split('-').map(Number);
      shapes.push(
        cuboid(
          [((x1 - x0 + 1) * cell) / 2, cell / 2, ((run.z1 - run.z0 + 1) * cell) / 2],
          [min.x + ((x0 + x1 + 1) * cell) / 2, min.y + (iy + 0.5) * cell, min.z + ((run.z0 + run.z1 + 1) * cell) / 2],
          [0, 0, 0, 1],
        ),
      );
    };
    for (let iz = 0; iz < nz; iz += 1) {
      const runs = [];
      let start = -1;
      for (let ix = 0; ix <= nx; ix += 1) {
        const on = ix < nx && filled[(iy * nz + iz) * nx + ix];
        if (on && start < 0) start = ix;
        if (!on && start >= 0) {
          runs.push(`${start}-${ix - 1}`);
          start = -1;
        }
      }
      const seen = new Set(runs);
      open.forEach((run, key) => {
        if (!seen.has(key)) {
          flush(key, run);
          open.delete(key);
        }
      });
      runs.forEach((key) => {
        const run = open.get(key);
        if (run) run.z1 = iz;
        else open.set(key, { z0: iz, z1: iz });
      });
    }
    open.forEach((run, key) => flush(key, run));
  }
  return shapes;
}

/** Габарит набора форм (мм) — центр тела и проверка, что хитбоксы есть. */
export function shapesBounds(shapes) {
  const box = new THREE.Box3();
  shapes.forEach((s) => {
    if (s.kind === 'capsule') {
      box.expandByPoint(tmp.set(...s.a));
      box.expandByPoint(tmp.set(...s.b));
    } else {
      const r = s.kind === 'cuboid' ? Math.hypot(...s.half) : s.kind === 'cylinder' ? Math.hypot(s.r, s.halfHeight) : s.r;
      box.expandByPoint(tmp.set(s.pos[0] - r, s.pos[1] - r, s.pos[2] - r));
      box.expandByPoint(tmp.set(s.pos[0] + r, s.pos[1] + r, s.pos[2] + r));
    }
  });
  return box;
}

/** Сдвигает формы так, чтобы точка origin стала началом координат. */
export function shiftShapes(shapes, origin) {
  const [ox, oy, oz] = origin;
  return shapes.map((s) =>
    s.kind === 'capsule'
      ? { ...s, a: [s.a[0] - ox, s.a[1] - oy, s.a[2] - oz], b: [s.b[0] - ox, s.b[1] - oy, s.b[2] - oz] }
      : { ...s, pos: [s.pos[0] - ox, s.pos[1] - oy, s.pos[2] - oz] },
  );
}
