/**
 * Мост между сценой three.js (главный поток) и физикой (фоновый поток).
 *
 * extractScene собирает из видимых моделей всё, что нужно миру Rapier, в виде простых
 * данных (их можно передать в Worker): хитбоксы неподвижных частей, подвижные тела с
 * шарнирами, робот и насадки. Ссылки на группы three.js остаются здесь, в visuals —
 * по ним applyBodyPoses ставит модели в позы из записанного прогона.
 */
import * as THREE from 'three';
import { collectShapes, shapesBounds, shiftShapes } from './colliders.js';

const identity = new THREE.Matrix4();
const isBody = (o) => Boolean(o.userData.body);

/** Простая копия части поля для правил подсчёта (без функций и ссылок). */
const plainPart = (p) => ({ key: p.key, model: p.model, x: p.x, y: p.y, rot: p.rot, w: p.w, d: p.d, mission: p.mission });

export function extractScene({ missionRoot, robotRoot, robotContent, attachments = [] }) {
  const parts = [];
  const bodies = [];
  const visuals = [];

  if (missionRoot) {
    missionRoot.updateWorldMatrix(true, true);
    const partRoots = [];
    missionRoot.traverse((o) => {
      if (o.userData.part) partRoots.push(o);
    });
    partRoots.forEach((partRoot) => {
      const part = partRoot.userData.part;
      parts.push({ part: plainPart(part), shapes: collectShapes(partRoot, identity, isBody) });
      const groups = [];
      partRoot.traverse((o) => {
        if (o !== partRoot && isBody(o)) groups.push(o);
      });
      groups.forEach((group) => {
        const spec = group.userData.body;
        const shapesWorld = collectShapes(group, identity, isBody);
        if (!shapesWorld.length) return;
        const center = shapesBounds(shapesWorld).getCenter(new THREE.Vector3());
        const groupQuat = group.getWorldQuaternion(new THREE.Quaternion());
        const body = {
          partKey: part.key,
          name: spec.name,
          tag: spec.tag ?? null,
          spec: JSON.parse(JSON.stringify(spec)),
          center: center.toArray(),
          shapes: shiftShapes(shapesWorld, center.toArray()),
          anchor: null,
          axis: null,
        };
        if (spec.type === 'revolute' || spec.type === 'prismatic') {
          body.anchor = group.localToWorld(new THREE.Vector3(...(spec.anchor ?? [0, 0, 0]))).toArray();
          body.axis = new THREE.Vector3(...spec.axis).applyQuaternion(groupQuat).normalize().toArray();
        }
        bodies.push(body);

        // мир группы = тело × исходный поворот группы × сдвиг начала группы от центра тела
        const offset = new THREE.Matrix4().makeRotationFromQuaternion(groupQuat);
        const origin = new THREE.Vector3().setFromMatrixPosition(group.matrixWorld);
        const shift = new THREE.Matrix4().makeTranslation(origin.sub(center).applyMatrix4(offset.clone().invert()));
        visuals.push({ group, parentInv: group.parent.matrixWorld.clone().invert(), tail: offset.multiply(shift) });
      });
    });
  }

  // Робот: хитбоксы в осях робота (начало — середина оси колёс на полу)
  robotRoot.updateWorldMatrix(true, true);
  const rootInv = robotRoot.matrixWorld.clone().invert();
  const pivots = new Set(attachments.map((a) => a.group));
  const robot = {
    shapes: robotContent ? collectShapes(robotContent, rootInv, (o) => pivots.has(o)) : [],
    attachments: attachments.map((a) => {
      const pivot = a.group;
      const rest = new THREE.Matrix4().multiplyMatrices(rootInv, pivot.parent.matrixWorld).multiply(new THREE.Matrix4().makeTranslation(pivot.position));
      return {
        port: a.port ?? null,
        ratio: a.ratio ?? 1,
        axis: a.axis.toArray(),
        rest: rest.toArray(),
        shapes: collectShapes(pivot, pivot.matrixWorld.clone().invert()),
      };
    }),
  };

  return { data: { parts, bodies, robot }, visuals };
}

const m = new THREE.Matrix4();
const p = new THREE.Vector3();
const q = new THREE.Quaternion();
const one = new THREE.Vector3(1, 1, 1);

/** Ставит подвижные части моделей в позы из кадра: 7 чисел на тело (x, y, z мм; кватернион). */
export function applyBodyPoses(visuals, poses) {
  visuals.forEach((v, i) => {
    const o = i * 7;
    p.set(poses[o], poses[o + 1], poses[o + 2]);
    q.set(poses[o + 3], poses[o + 4], poses[o + 5], poses[o + 6]);
    m.compose(p, q, one).multiply(v.tail);
    v.group.matrixAutoUpdate = false;
    v.group.matrix.multiplyMatrices(v.parentInv, m);
    v.group.matrixWorldNeedsUpdate = true;
  });
}

/** Возвращает модели в вид, заданный их props. */
export function restoreVisuals(visuals) {
  visuals.forEach((v) => {
    v.group.matrixAutoUpdate = true;
    v.group.updateMatrix();
  });
}

/**
 * Мат для датчика цвета: картинка поля, ужатая до ~4 мм на пиксель.
 * Возвращает { width, height, pixels: Uint8ClampedArray RGBA } или null.
 */
export async function matPixels(url, matSize, mmPerPixel = 4) {
  if (!url) return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    await img.decode();
    const width = Math.round(matSize.width / mmPerPixel);
    const height = Math.round(matSize.height / mmPerPixel);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);
    return { width, height, pixels: ctx.getImageData(0, 0, width, height).data };
  } catch {
    return null;
  }
}
