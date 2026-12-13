/**
 * LDrawLoaderComponent — 3D-модель робота из Studio 2.0 / LDraw.
 *
 * Форматы:
 *   .ldr / .mpd — LDraw (в Studio: File → Export As → LDraw). Самый надёжный путь.
 *   .io         — проект Studio. Это zip-архив с model.ldr внутри; читается, только если
 *                 архив не зашифрован (новые версии Studio шифруют .io).
 *
 * Геометрию деталей LDrawLoader берёт из библиотеки LDraw (папка с LDConfig.ldr, parts/, p/),
 * поэтому её нужно положить в public/ldraw/ — см. public/ldraw/README.txt.
 *
 * Модель приводится к системе сцены: 1 единица = 1 мм, ось Y вверх,
 * центр габаритов в начале координат по X/Z, низ модели на Y = 0.
 *
 * Дополнительно:
 *   • подмодели-насадки грузятся отдельно и вращаются вокруг своей оси по командам мотора
 *     (RobotRig в сцене поворачивает их через attachmentRegistry);
 *   • по шинам в модели находятся колея, диаметр колёс и положение оси.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import JSZip from 'jszip';
import { LDrawLoader } from 'three/examples/jsm/loaders/LDrawLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { mergeLDraw } from '../lib/mergeLDraw.js';
import { useSettings } from '../state/settingsStore.js';
import { LDrawConditionalLineMaterial } from 'three/examples/jsm/materials/LDrawConditionalLineMaterial.js';
import {
  collectParts,
  describeTyre,
  LDU_TO_MM,
  normName,
  parseMpd,
  pickDriveWheels,
  splitModel,
  submodelNames,
  uniqueModelText,
} from '../lib/ldraw.js';

const withSlash = (path) => (path.endsWith('/') ? path : `${path}/`);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

/** Проверяет, что по пути действительно лежит библиотека LDraw. */
export async function checkLDrawLibrary(libraryPath, colorsOnly = false) {
  const path = withSlash(libraryPath);
  try {
    const config = await fetch(`${path}LDConfig.ldr`);
    const text = config.ok ? await config.text() : '';
    if (!config.ok || text.trimStart().startsWith('<')) {
      return {
        ok: false,
        message: `Библиотека LDraw не найдена: нет файла ${path}LDConfig.ldr. Распакуйте complete.zip с library.ldraw.org в папку public/.`,
      };
    }
    if (colorsOnly) return { ok: true, message: 'Детали встроены в модель.' };
    const part = await fetch(`${path}parts/3001.dat`);
    if (!part.ok) return { ok: false, message: `LDConfig.ldr найден, но нет папки ${path}parts/.` };
    return { ok: true, message: 'Библиотека LDraw подключена.' };
  } catch (error) {
    return { ok: false, message: `Не удалось обратиться к ${path}: ${error.message}` };
  }
}

// Один загрузчик на путь библиотеки: материалы и уже загруженные детали кэшируются.
const loaders = new Map();

function getLoader(libraryPath) {
  const path = withSlash(libraryPath);
  if (!loaders.has(path)) {
    const ready = (async () => {
      const loader = new LDrawLoader();
      loader.setConditionalLineMaterial(LDrawConditionalLineMaterial);
      loader.setPartsLibraryPath(path);
      loader.smoothNormals = true;
      await loader.preloadMaterials(`${path}LDConfig.ldr`); // цвета LEGO
      return loader;
    })();
    ready.catch(() => loaders.delete(path)); // при ошибке попробуем заново в следующий раз
    loaders.set(path, ready);
  }
  return loaders.get(path);
}

// Описания деталей библиотеки (первая строка файла) — для поиска шин
const descriptions = new Map();
// Описания деталей, встроенных в модель Studio (не нужна библиотека)
const embedded = new Map();

export async function partDescription(libraryPath, file) {
  const own = embedded.get(file.toLowerCase());
  if (own != null) return own;
  const key = `${withSlash(libraryPath)}|${file}`;
  if (!descriptions.has(key)) {
    descriptions.set(
      key,
      fetch(`${withSlash(libraryPath)}parts/${file}`)
        .then((r) => (r.ok ? r.text() : ''))
        .then((text) => (text.trimStart().startsWith('<') ? '' : (text.match(/^\s*0\s+(.*)$/m)?.[1] ?? '').trim()))
        .catch(() => ''),
    );
  }
  return descriptions.get(key);
}

const IO_ERROR =
  'Этот .io-файл зашифрован или повреждён, браузер не может его прочитать. ' +
  'В Studio выберите File → Export As → LDraw и загрузите полученный .ldr.';

/* ---------- модели Studio со встроенными деталями (model2.ldr внутри .io) ---------- */

/** Библиотека из одного LDConfig.ldr — для моделей, где все детали внутри файла. */
export const BUILTIN_LIBRARY = `${import.meta.env.BASE_URL}ldconfig/`;

// Studio пишет в model2.ldr цвета по номерам BrickLink; переводим в коды LDraw
const BRICKLINK_TO_LDRAW = {
  '-1': 16, '-2': 24, '-11': 0, 1: 15, 2: 19, 3: 14, 4: 25, 5: 4, 6: 2, 7: 1, 8: 6, 9: 7, 10: 8, 11: 0, 12: 47, 17: 36,
  21: 334, 22: 383, 23: 13, 24: 22, 34: 27, 36: 10, 37: 74, 42: 73, 47: 5, 59: 320, 63: 272, 69: 28, 71: 26, 80: 288,
  85: 72, 86: 71, 88: 70, 95: 179, 103: 226, 105: 191, 150: 84, 152: 323, 153: 321, 154: 31, 156: 322, 157: 30,
};

// Примитивы, которых Studio иногда не кладёт в файл
const EXTRA_PRIMITIVES = {
  '1-16cyli.dat': '0 Cylinder 0.0625\n4 16 1 1 0 0.9239 1 0.3827 0.9239 0 0.3827 1 0 0',
  '1-16edge.dat': '0 Circle 0.0625\n2 24 1 0 0 0.9239 0 0.3827',
};

// Загрузчик сам дописывает к ссылкам «s/…» папку parts/, к «48/…» — p/; встроенные файлы называем так же
const canonical = (name) => {
  const n = name.trim().toLowerCase().replace(/\\/g, '/');
  if (n.startsWith('s/')) return `parts/${n}`;
  if (n.startsWith('48/')) return `p/${n}`;
  return n;
};
const refName = (parts) => canonical(parts.slice(14).join(' '));

/** Цвета BrickLink → LDraw, недостающие примитивы, описания деталей. Возвращает самодостаточный MPD. */
export function studioToLDraw(text) {
  const files = new Set();
  let current = null;
  const out = [];
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    const file = line.match(/^0\s+FILE\s+(.+)$/i);
    if (file) {
      current = canonical(file[1]);
      files.add(current);
      out.push(files.size === 1 ? line : `0 FILE ${current}`);
      continue;
    }
    const parts = line.split(/\s+/);
    if (/^[1-5]$/.test(parts[0]) && parts.length > 2) {
      const mapped = BRICKLINK_TO_LDRAW[parts[1]];
      parts[1] = String(mapped ?? (Number(parts[1]) >= 0 ? 71 : 16));
      // имя файла в ссылке — как у встроенной секции
      if (parts[0] === '1' && parts.length >= 15) out.push([...parts.slice(0, 14), refName(parts)].join(' '));
      else out.push(parts.join(' '));
      continue;
    }
    // первая строка-комментарий детали — её описание (для поиска шин и разбора в гараже)
    if (current && line.startsWith('0 ') && !embedded.has(current) && !/^0\s+(Name|Author|!|BFC|STEP|NOFILE)/i.test(line)) {
      embedded.set(current, line.slice(2).trim());
    }
    out.push(line);
  }
  // недостающие файлы: известные примитивы дописываем, ссылки на остальные убираем
  const missing = new Set();
  for (const line of out) {
    const parts = line.split(/\s+/);
    if (parts[0] === '1' && parts.length >= 15) {
      const name = refName(parts);
      if (!files.has(name)) missing.add(name);
    }
  }
  const extra = [];
  for (const name of missing) {
    if (EXTRA_PRIMITIVES[name]) {
      extra.push(`0 FILE ${name}`, EXTRA_PRIMITIVES[name], '0 NOFILE');
      missing.delete(name);
    }
  }
  const body = missing.size ? out.filter((l) => !(l.startsWith('1 ') && missing.has(refName(l.split(/\s+/))))) : out;
  // Тип файлов: детали из основной модели — Part (каждая станет одним мешем), всё внутри них —
  // Primitive (склеивается в деталь). Без этого загрузчик строит десятки тысяч мелких мешей.
  const mainName = [...files][0];
  const topParts = new Set();
  let inMain = false;
  for (const line of body) {
    const f = line.match(/^0\s+FILE\s+(.+)$/i);
    if (f) inMain = canonical(f[1]) === mainName;
    else if (inMain && line.startsWith('1 ')) topParts.add(refName(line.split(/\s+/)));
  }
  const typed = [];
  for (const line of [...body, ...extra]) {
    typed.push(line);
    const f = line.match(/^0\s+FILE\s+(.+)$/i);
    if (!f) continue;
    const name = canonical(f[1]);
    if (name === mainName) continue;
    typed.push(topParts.has(name) ? '0 !LDRAW_ORG Part' : '0 !LDRAW_ORG Primitive');
  }
  return typed.join('\n');
}

/** Все ли детали модели лежат внутри файла (тогда библиотека LDraw не нужна). */
export function isSelfContained(text) {
  const files = new Set([...text.matchAll(/^0\s+FILE\s+(.+)$/gim)].map((m) => canonical(m[1])));
  if (files.size < 5) return false;
  for (const m of text.matchAll(/^1\s+(?:\S+\s+){13}(.+)$/gm)) {
    if (!files.has(canonical(m[1]))) return false;
  }
  return true;
}

/** Достаёт текст LDraw-модели из .ldr / .mpd / .io. */
export async function readModelText(file) {
  if (!file.name.toLowerCase().endsWith('.io')) return file.text();

  let entries;
  try {
    const zip = await JSZip.loadAsync(file);
    entries = Object.values(zip.files).filter((f) => !f.dir && /\.(ldr|mpd)$/i.test(f.name));
  } catch {
    throw new Error(IO_ERROR);
  }
  // model2.ldr — та же модель со всеми деталями внутри: с ним библиотека LDraw не нужна
  const full = entries.find((f) => /(^|\/)model2\.ldr$/i.test(f.name));
  if (full) {
    try {
      return studioToLDraw(await full.async('string'));
    } catch {
      /* не вышло — читаем обычный model.ldr */
    }
  }
  const entry = entries.find((f) => /(^|\/)model\.ldr$/i.test(f.name)) ?? entries[0];
  if (!entry) throw new Error('Внутри .io нет LDraw-модели. Экспортируйте модель из Studio в .ldr.');
  try {
    return await entry.async('string');
  } catch {
    throw new Error(IO_ERROR);
  }
}

const MESH_FORMATS = /\.(glb|gltf|stl|obj|3mf)$/i;
export const isMeshModel = (file) => Boolean(file && MESH_FORMATS.test(file.name));

/**
 * Модель из CAD (GLB / glTF / STL / OBJ / 3MF) → группа в мм, ось Y вверх.
 * STL, OBJ и 3MF обычно в мм и с осью Z вверх (так их выдают CAD-программы); glTF — в метрах и Y вверх.
 * Если модель меньше 2 единиц, это метры — переводим в мм. Цельные меши помечаются voxelize:
 * хитбоксы для них строятся вокселями по поверхности (physics/colliders.js).
 */
async function loadMeshModel(file) {
  const ext = file.name.toLowerCase().split('.').pop();
  const buffer = await file.arrayBuffer();
  let root;
  let zUp = true;
  if (ext === 'glb' || ext === 'gltf') {
    const gltf = await new GLTFLoader().parseAsync(ext === 'gltf' ? new TextDecoder().decode(buffer) : buffer, '');
    root = gltf.scene;
    zUp = false;
  } else if (ext === 'stl') {
    const geometry = new STLLoader().parse(buffer);
    geometry.computeVertexNormals();
    root = new THREE.Group();
    root.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#9aa4b2', roughness: 0.6, metalness: 0.1 })));
  } else if (ext === 'obj') {
    root = new OBJLoader().parse(new TextDecoder().decode(buffer));
  } else {
    root = new ThreeMFLoader().parse(buffer);
  }
  if (zUp) root.rotation.x = -Math.PI / 2;
  root.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  if (Math.max(size.x, size.y, size.z) < 2) root.scale.multiplyScalar(1000);
  root.traverse((o) => {
    if (o.isMesh) {
      o.userData.voxelize = true;
      if (!o.material || Array.isArray(o.material)) o.material = new THREE.MeshStandardMaterial({ color: '#9aa4b2' });
    }
  });
  return root;
}

function parseLDraw(loader, text) {
  return new Promise((resolve, reject) => loader.parse(text, resolve, reject));
}

/** Габариты с учётом поворота модели: длина — вдоль хода робота (+X). */
function dimensionsFor(size, yawDeg) {
  const quarter = ((Math.round(yawDeg / 90) % 4) + 4) % 4;
  const swap = quarter % 2 === 1;
  return {
    length: Math.round(swap ? size.z : size.x),
    width: Math.round(swap ? size.x : size.z),
    height: Math.round(size.y),
  };
}

function disposeObject(root) {
  // геометрию разобранных моделей держит кэш — её не освобождаем
  root.traverse((o) => {
    if (!o.geometry?.userData?.ldrawCached) o.geometry?.dispose?.();
  });
}

// Разобранные модели: один и тот же файл (робот по умолчанию, робот из гаража) открывается
// на нескольких экранах — разбор LDraw дорогой, поэтому храним результат и отдаём копии.
const parsedModels = new Map();

function parseCached(key, make) {
  if (!parsedModels.has(key)) {
    const p = make().then(async (parsed) => {
      // сотни деталей → несколько упрощённых мешей (по цвету): в разы меньше вызовов и треугольников
      const groups = [];
      for (const g of parsed) {
        groups.push(await mergeLDraw(g));
        disposeObject(g);
      }
      groups.forEach((g) => g.traverse((o) => o.geometry && (o.geometry.userData.ldrawCached = true)));
      return groups;
    });
    p.catch(() => parsedModels.delete(key));
    parsedModels.set(key, p);
    // держим в памяти не больше четырёх моделей
    if (parsedModels.size > 4) parsedModels.delete(parsedModels.keys().next().value);
  }
  return parsedModels.get(key).then((groups) => groups.map((g) => g.clone(true)));
}

/** Вектор из системы робота (вперёд, вверх, влево) в систему модели до поворота на yaw. */
function robotToModel(forward, up, left, yawDeg) {
  return new THREE.Vector3(forward, up, -left).applyAxisAngle(Y_AXIS, -THREE.MathUtils.degToRad(yawDeg));
}

/**
 * @param {File|null} file          файл модели
 * @param {string} libraryPath      путь к библиотеке LDraw
 * @param {number} yawOffsetDeg     поворот модели вокруг вертикали (кратно 90°)
 * @param {number} pivotOffset      мм: насколько ось колёс впереди центра габаритов
 * @param {Array} attachments       [{ submodel, port, axis, ratio, pivot: { x, y, z } }]
 * @param {{current}} attachmentRegistry сюда записываются группы насадок для анимации
 * @param {(status) => void} onStatus { state, message, dimensions, submodels, wheels }
 */
export default function LDrawLoaderComponent({
  file,
  libraryPath = '/ldraw/',
  yawOffsetDeg = 0,
  pivotOffset = 0,
  attachments = [],
  attachmentRegistry,
  onStatus,
}) {
  const [model, setModel] = useState(null);
  const onStatusRef = useRef(onStatus);
  const statusRef = useRef(null);

  useEffect(() => {
    onStatusRef.current = onStatus;
  });

  const report = (status) => {
    statusRef.current = status;
    onStatusRef.current?.(status);
  };

  // Какие подмодели грузить отдельно: от этого зависит разбор, остальное — только позиции
  const attachmentKeys = [...new Set(attachments.map((a) => normName(a.submodel ?? '')).filter(Boolean))].sort().join('|');

  // Загрузка при смене файла, библиотеки или набора насадок
  useEffect(() => {
    setModel(null);
    if (!file) return undefined;

    let cancelled = false;
    const say = (status) => {
      if (!cancelled) report(status);
    };

    (async () => {
      try {
        say({ state: 'loading', message: `Читаю ${file.name}…` });
        if (isMeshModel(file)) {
          // CAD-модель: одна цельная деталь, без подмоделей и поиска шин
          const root = await loadMeshModel(file);
          if (cancelled) return disposeObject(root);
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const center = box.getCenter(new THREE.Vector3());
          const offset = new THREE.Vector3(-center.x, -box.min.y, -center.z);
          const holder = new THREE.Group();
          holder.position.copy(offset);
          holder.add(root);
          const container = new THREE.Group();
          container.add(holder);
          setModel({ container, atts: [], offset, size: box.getSize(new THREE.Vector3()), mpd: null, submodels: [] });
          return undefined;
        }
        const text = await readModelText(file);
        // все детали внутри файла — хватает встроенной таблицы цветов
        const libPath = isSelfContained(text) ? BUILTIN_LIBRARY : libraryPath;
        const library = await checkLDrawLibrary(libPath, libPath === BUILTIN_LIBRARY);
        if (!library.ok) throw new Error(library.message);
        const mpd = parseMpd(text);
        const keys = attachmentKeys.split('|').filter((k) => k && k !== mpd.main && mpd.files.has(k));

        say({ state: 'loading', message: 'Загружаю детали из библиотеки LDraw…' });
        const loader = await getLoader(libPath);
        const split = keys.length ? splitModel(mpd, keys) : { bodyText: uniqueModelText(mpd), attachments: [] };
        const cacheKey = `${file.name}|${file.size}|${file.lastModified}|${attachmentKeys}`;
        const [body, ...attGroups] = await parseCached(cacheKey, () =>
          Promise.all([parseLDraw(loader, split.bodyText), ...split.attachments.map((a) => parseLDraw(loader, a.text))]),
        );
        if (cancelled) {
          [body, ...attGroups].forEach(disposeObject);
          return;
        }

        // В LDraw ось Y направлена вниз; 1 LDU = 0.4 мм. Общие габариты — корпус вместе с насадками
        const box = new THREE.Box3();
        [body, ...attGroups].forEach((g) => {
          g.rotation.x = Math.PI;
          g.scale.setScalar(LDU_TO_MM);
          g.updateMatrixWorld(true);
          box.expandByObject(g);
        });
        const center = box.getCenter(new THREE.Vector3());
        const offset = new THREE.Vector3(-center.x, -box.min.y, -center.z);

        const container = new THREE.Group();
        body.position.copy(offset);
        container.add(body);
        const atts = attGroups.map((group, i) => {
          group.position.copy(offset);
          group.updateMatrixWorld(true);
          const attCenter = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
          const pivot = new THREE.Group();
          pivot.add(group);
          container.add(pivot);
          return { key: keys[i], pivot, inner: group, center: attCenter, count: split.attachments[i].count };
        });

        setModel({ container, atts, offset, size: box.getSize(new THREE.Vector3()), mpd, submodels: submodelNames(mpd) });
      } catch (error) {
        console.error(error);
        say({ state: 'error', message: error?.message ?? String(error) });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [file, libraryPath, attachmentKeys]);

  // Габариты зависят от поворота модели
  useEffect(() => {
    if (!model) return;
    report({
      state: 'ready',
      message: 'Модель загружена',
      dimensions: dimensionsFor(model.size, yawOffsetDeg),
      submodels: model.submodels,
      wheels: statusRef.current?.wheels, // undefined — шины ещё ищутся
    });
  }, [model, yawOffsetDeg]);

  // Шины в модели → колея, диаметр, ось колёс
  useEffect(() => {
    if (!model) return undefined;
    if (!model.mpd) {
      // CAD-модель: шин в ней не найти — колёса задаются вручную на вкладке «Робот»
      if (statusRef.current?.state === 'ready') report({ ...statusRef.current, wheels: null });
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const parts = collectParts(model.mpd);
      const files = [...new Set(parts.map((p) => p.file))].filter((f) => f.endsWith('.dat'));
      const info = new Map();
      await Promise.all(files.map(async (f) => info.set(f, describeTyre(await partDescription(libraryPath, f)))));
      const yaw = THREE.MathUtils.degToRad(yawOffsetDeg);
      const items = parts
        .filter((p) => info.get(p.file))
        .map((p) => {
          const q = new THREE.Vector3(p.t[0] * LDU_TO_MM, -p.t[1] * LDU_TO_MM, -p.t[2] * LDU_TO_MM).add(model.offset).applyAxisAngle(Y_AXIS, yaw);
          return { file: p.file, ...info.get(p.file), forward: q.x, lateral: -q.z };
        });
      const wheels = pickDriveWheels(items);
      if (!cancelled && statusRef.current?.state === 'ready') report({ ...statusRef.current, wheels });
    })();
    return () => {
      cancelled = true;
    };
  }, [model, yawOffsetDeg, libraryPath]);

  // Оси и точки вращения насадок; регистрируем их для анимации
  useLayoutEffect(() => {
    if (!attachmentRegistry || !model) return undefined;
    const list = model.atts.map((att) => {
      const cfg = attachments.find((a) => normName(a.submodel ?? '') === att.key) ?? {};
      const p = cfg.pivot ?? { x: 0, y: 0, z: 0 };
      const pivotPoint = att.center.clone().add(robotToModel(p.x, p.y, p.z, yawOffsetDeg));
      att.pivot.position.copy(pivotPoint);
      att.inner.position.copy(model.offset).sub(pivotPoint);
      const axis = AXES[cfg.axis ?? 'z'].clone().applyAxisAngle(Y_AXIS, -THREE.MathUtils.degToRad(yawOffsetDeg));
      return { port: cfg.port, ratio: cfg.ratio ?? 1, axis, group: att.pivot };
    });
    attachmentRegistry.current = list;
    // пока модели нет, реестр заполняет робот по умолчанию
    return () => {
      if (attachmentRegistry.current === list) attachmentRegistry.current = [];
    };
  }, [model, attachments, yawOffsetDeg, attachmentRegistry]);

  // Рёбра деталей — только от среднего качества: на слабой графике это лишняя нагрузка
  const { quality } = useSettings();
  useEffect(() => {
    model?.container.traverse((o) => {
      if (o.userData.ldrawEdges) o.visible = quality !== 'low';
    });
  }, [model, quality]);

  // Освобождаем геометрию прошлой модели
  useEffect(() => () => model && disposeObject(model.container), [model]);

  if (!model) return null;

  return (
    <group position-x={-pivotOffset}>
      <group rotation-y={THREE.MathUtils.degToRad(yawOffsetDeg)}>
        <primitive object={model.container} />
      </group>
    </group>
  );
}
