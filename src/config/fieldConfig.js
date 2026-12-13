/**
 * Геометрия стола, карты и параметры по умолчанию.
 * Единицы: миллиметры и градусы. 1 единица сцены three.js = 1 мм.
 *
 * Система координат поля: начало — левый ближний угол МАТА (не стола),
 * X — вправо вдоль длинной стороны, Y — от ближнего борта к дальнему.
 * С сезона BIOGLOW мат уже стола: слева и справа от него полосы «дома»
 * по ~171 мм (правило 9), поэтому X бывает отрицательным или больше ширины мата.
 */

// Внутренний размер стола: 93″ × 45″
export const TABLE = { width: 2362, height: 1143, wallHeight: 76, wallThickness: 38 };

// Мат BIOGLOW: стол минус две полосы хранения по 6.75″ (171 мм)
export const MAT = { width: 2019, height: 1143 };

export const STRIP = (TABLE.width - MAT.width) / 2;

// Где может находиться центр оси робота
export const BOUNDS = { minX: -STRIP, maxX: MAT.width + STRIP, minY: 0, maxY: MAT.height };

// Зоны запуска — четверти круга в ближних углах мата (радиус снят с карты правил)
export const LAUNCH_AREAS = [
  { id: 'left', name: 'Левая зона запуска', cx: 0, cy: 0, r: 490, color: '#e5322d' },
  { id: 'right', name: 'Правая зона запуска', cx: MAT.width, cy: 0, r: 490, color: '#2f6fdc' },
];

export const FLL_LIMITS = { maxRobotHeight: 305, matchSeconds: 150 };

// Встроенные карты. Изображение мата натягивается ровно на мат (без полос дома).
export const MAPS = [
  {
    id: 'bioglow-founders',
    name: 'BIOGLOW Founders Edition',
    detail: 'FLL 2026–2027 · миссии M01–M15',
    textureUrl: '/maps/bioglow-founders.jpg',
    season: 'bioglow',
  },
  { id: 'grid', name: 'Сетка 100 мм', detail: 'Пустой мат с координатами', textureUrl: null, season: null },
];

// Путь к библиотеке деталей LDraw (распакованный complete.zip с library.ldraw.org)
export const LDRAW_LIBRARY_PATH = import.meta.env.VITE_LDRAW_LIBRARY ?? '/ldraw/';

export const PORTS = ['A', 'B', 'C', 'D', 'E', 'F'];

// Параметры по умолчанию — база Navy Sharks (public/robots/navy-sharks.io):
// шины 32019 (62.4 × 20 мм) по бокам, колея 170 мм, сзади два колёсика-опоры.
export const DEFAULT_ROBOT = {
  wheelDiameter: 62.4, // мм
  axleTrack: 170, // мм между центрами шин (по модели Studio)
  length: 121,
  width: 200,
  height: 67, // по модели Studio
  leftPort: 'A',
  rightPort: 'B',
  defaultSpeed: 300, // мм/с
  turnRate: 180, // град/с
  modelYaw: -90, // поворот 3D-модели, чтобы её перед смотрел вдоль +X
  pivotOffset: 16, // мм: насколько ось колёс впереди центра габаритов
  acceleration: 600, // мм/с², разгон и торможение на прямых и дугах
  turnAcceleration: 720, // град/с², разгон поворота на месте
  colorPort: 'E', // датчик цвета, смотрящий вниз, — для команды «до линии»
  lineThreshold: 30, // отражение (%), ниже которого датчик видит чёрную линию
  sensorOffset: 40, // мм: датчик впереди оси колёс (минус — позади)
  sensorSide: 0, // мм: датчик левее центра (минус — правее)
};

// Насадка, вращаемая мотором, — подмодель из .ldr (см. «Робот» → «Насадки»)
export const DEFAULT_ATTACHMENT = { submodel: '', port: 'C', axis: 'z', ratio: 1, pivot: { x: 0, y: 0, z: 0 } };

// Калибровочные заезды
export const CALIBRATION = { distance: 1000, turn: 360 };

// Пределы для предупреждений о проскальзывании
export const DRIVE_LIMITS = {
  maxMotorSpeed: 1000, // град/с, большой и средний моторы SPIKE
  maxLateralAccel: 6000, // мм/с², ≈ 0.6 g — дальше шины начинают скользить
};

// Поза робота, пока на поле нет ни одной точки: левая зона запуска, лицом к дальнему борту
export const DEFAULT_START = { x: 200, y: 160, heading: 90 };

// Настройки проекта по умолчанию
export const DEFAULT_SETTINGS = {
  autoReverse: false, // заменять поворот больше 90° ездой назад
  collisions: true,
  slip: true,
  wallSnap: false,
  showModels: true,
  showLabels: true,
  showPoints: true,
  showOtherRuns: true,
  docks: { mine: 'M13', city: 'M14', farm: 'M15' },
  spread: true, // показывать разброс положения робота
  gyroSigma: 1, // град — ошибка гироскопа на поворот (σ)
  distSigma: 1, // % — ошибка пройденного расстояния (σ)
  autoScore: true, // засчитывать миссии, до которых робот дотянулся в симуляции
};

// Время на смену насадки и перестановку робота перед заездом, с
export const DEFAULT_CHANGEOVER = 10;

export const MAP_NOTE =
  'Изображение мата растягивается на мат без полос дома, поэтому обрезайте его точно по краям мата; верх картинки — дальний борт. ' +
  'Мат BIOGLOW взят из Robot Game Rulebook, позиции моделей сняты по каркасам на мате (±2 см) и лежат в src/config/seasons/bioglow.js.';
