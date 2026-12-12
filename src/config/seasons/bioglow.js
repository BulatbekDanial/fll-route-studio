/**
 * Сезон FIRST LEGO League Challenge 2026–2027 BIOGLOW (Founders Edition).
 *
 * Источники: Robot Game Rulebook (стр. 8–12), Field Setup Guide, протокол судьи.
 * Позиции моделей сняты с карты в правилах по каркасам (wireframe) на мате,
 * точность ±2 см. Если ваш мат стоит иначе, правьте x / y / rot ниже.
 *
 * Координаты — мм от левого ближнего угла мата. rot — поворот модели против часовой
 * стрелки (0: «лицо» модели, ось +Z модели, смотрит на ближний борт).
 * w × d — габарит основания модели вдоль её осей X и Z (для проверки столкновений).
 * Точки начисления очков (spots) заданы в координатах модели: x, z — смещение, h — высота.
 * item — пункт протокола (SCORING), который засчитывает автосчёт, когда робот дотянулся до точки;
 * avoid — наоборот, очки теряются, если робот задел модель.
 */

export const SEASON = {
  id: 'bioglow',
  name: 'BIOGLOW',
  edition: 'Founders Edition',
  maxScore: 520,
};

export const MISSIONS = [
  {
    id: 'M01',
    name: 'Drone Survey',
    ru: 'Облёт дроном',
    max: 30,
    noEquipment: true,
    about:
      'Запустите дрон с площадки пилота, чтобы он больше не касался мата. Бонус — перевернуть карту LiDAR так, чтобы метка сканирования хотя бы частично попала в зону съёмки.',
    parts: [
      { model: 'droneRails', x: 900, y: 55, rot: 0, w: 540, d: 56, label: true, spots: [{ x: 0, z: 0, h: 70, pts: '+20', text: 'дрон', item: 'drone' }] },
      { model: 'lidarMap', x: 1045, y: 245, rot: 30, w: 72, d: 60, spots: [{ x: 0, z: 0, h: 60, pts: '+10', text: 'бонус LiDAR', item: 'lidar' }] },
    ],
    zones: [{ type: 'square', x: 1078, y: 212, size: 72, rot: 30, label: 'зона съёмки' }],
  },
  {
    id: 'M02',
    name: 'Exploding Seeds',
    ru: 'Взрывающиеся семена',
    max: 30,
    about: 'Освободите семена из семенной коробочки: каждое семя, которое больше не касается стебля, — 10 очков.',
    parts: [
      { model: 'seedStalk', x: 645, y: 544, rot: 45, w: 64, d: 64, label: true, spots: [{ x: 0, z: 10, h: 190, pts: '+10 ×3', text: 'семена', item: 'seeds' }] },
    ],
  },
  {
    id: 'M03',
    name: 'Flip the Rock',
    ru: 'Переверни камень',
    max: 30,
    about: 'Опустите исследовательский флаг. Бонус — верните камень в исходное положение.',
    parts: [
      {
        model: 'rock',
        x: 88,
        y: 662,
        rot: 0,
        w: 125,
        d: 70,
        label: true,
        spots: [
          { x: -44, z: -22, h: 105, pts: '+20', text: 'флаг', item: 'flag' },
          { x: 20, z: 0, h: 70, pts: '+10', text: 'камень на место', item: 'rock' },
        ],
      },
    ],
  },
  {
    id: 'M04',
    name: 'Lucky Leaves',
    ru: 'Счастливые листья',
    max: 30,
    noEquipment: true,
    about:
      'Снимите листья с гнезда, не потревожив кузнечика. Если кузнечик к концу матча хотя бы частично вне зоны листьев, миссия не приносит очков.',
    parts: [
      { model: 'nest', x: 110, y: 1054, rot: 45, w: 180, d: 64, cz: 12, label: true, spots: [{ x: 0, z: 10, h: 110, pts: '+10 / +20', text: 'листья', item: 'leaf1' }] },
    ],
    zones: [
      {
        type: 'polygon',
        points: [[110, 963], [190, 963], [190, 1044], [143, 1044], [110, 1019]],
        label: 'зона листьев',
      },
    ],
  },
  {
    id: 'M05',
    name: 'Reaching Roots',
    ru: 'Тянущиеся корни',
    max: 20,
    noEquipment: true,
    about: 'Выдвиньте корень растения через границу леса: частично — 10, полностью — 20 (засчитывается одно).',
    parts: [
      { model: 'roots', x: 411, y: 1100, rot: 0, w: 80, d: 50, label: true, spots: [{ x: -4, z: -10, h: 175, pts: '+10 / +20', text: 'корень', item: 'root' }] },
    ],
  },
  {
    id: 'M06',
    name: 'Leafcutter Frenzy',
    ru: 'Муравьи-листорезы',
    max: 40,
    about: 'Верните муравья к гнезду так, чтобы фрагменты листьев остались в гнезде: 10 очков за каждый фрагмент.',
    parts: [
      {
        model: 'leafcutter',
        x: 1560,
        y: 1060,
        rot: -34,
        w: 210,
        d: 110,
        cx: -20,
        cz: 10,
        label: true,
        spots: [{ x: -60, z: 10, h: 95, pts: '+10 ×4', text: 'фрагменты', item: 'fragments' }],
      },
    ],
  },
  {
    id: 'M07',
    name: 'Humongous Fungus',
    ru: 'Гигантский гриб',
    max: 30,
    noEquipment: true,
    about:
      'Полностью выдвиньте мицелий. Бонус +10 — если и ваш мицелий, и корень соседней команды (M05) полностью выдвинуты. На удалённых соревнованиях бонуса нет.',
    parts: [],
    spotsOn: { part: { mission: 'M06', index: 0 }, spots: [{ x: 62, z: -50, h: 120, pts: '+20 (+10)', text: 'мицелий', item: 'extended' }] },
  },
  {
    id: 'M08',
    name: 'Tangled',
    ru: 'Запутались',
    max: 30,
    noEquipment: true,
    about: 'Освободите дерево от лианы: лиана должна касаться мата.',
    parts: [
      {
        model: 'tree',
        x: 580,
        y: 1062,
        rot: 0,
        w: 150,
        d: 140,
        label: true,
        spots: [{ x: 70, z: 20, h: 110, pts: '+30', text: 'лиана', item: 'vine' }],
      },
    ],
  },
  {
    id: 'M09',
    name: 'Research Platform',
    ru: 'Исследовательская платформа',
    max: 30,
    noEquipment: true,
    about: 'Поднимите исследовательскую платформу, установите фотоловушку и сбросьте семя с дерева — по 10 очков.',
    parts: [],
    spotsOn: {
      part: { mission: 'M08', index: 0 },
      spots: [
        { x: 0, z: 50, h: 150, pts: '+10', text: 'платформа', item: 'platform' },
        { x: -60, z: 10, h: 190, pts: '+10', text: 'фотоловушка', item: 'camera' },
        { x: -20, z: 20, h: 300, pts: '+10', text: 'семя', item: 'seed' },
      ],
    },
  },
  {
    id: 'M10',
    name: 'Fragile Microhabitats',
    ru: 'Хрупкие микросреды',
    max: 20,
    noEquipment: true,
    about: 'Очки за то, что домики паука и улитки остались на месте. Объезжайте их аккуратно.',
    parts: [
      { model: 'spiderHabitat', x: 1062, y: 748, rot: 45, w: 90, d: 32, label: true, spots: [{ x: 0, z: 0, h: 110, pts: '+10', text: 'не задеть паука', item: 'spider', avoid: true }] },
      { model: 'snailHabitat', x: 757, y: 1060, rot: 0, w: 70, d: 44, spots: [{ x: 0, z: 0, h: 110, pts: '+10', text: 'не задеть улитку', item: 'snail', avoid: true }] },
    ],
  },
  {
    id: 'M11',
    name: 'Window to the Past',
    ru: 'Окно в прошлое',
    max: 20,
    about: 'Откройте окно к корням: крышка опущена и касается мата.',
    parts: [
      { model: 'windowPast', x: 1423, y: 601, rot: 45, w: 100, d: 86, label: true, spots: [{ x: 0, z: 52, h: 80, pts: '+20', text: 'крышка', item: 'cover' }] },
    ],
  },
  {
    id: 'M12',
    name: 'Forest Elder',
    ru: 'Лесной старейшина',
    max: 30,
    noEquipment: true,
    about: 'Поднимите трость до касания с деревом (20) и наденьте опорную стяжку на столб (10).',
    parts: [
      { model: 'forestElder', x: 1953, y: 765, rot: 0, w: 90, d: 90, label: true, spots: [] },
      { model: 'cane', x: 1972, y: 740, rot: -60, w: 100, d: 18, spots: [{ x: 10, z: 0, h: 40, pts: '+20', text: 'трость', item: 'cane' }] },
      { model: 'post', x: 1950, y: 561, rot: 0, w: 24, d: 40, spots: [{ x: 0, z: 0, h: 70, pts: '+10', text: 'стяжка на столб', item: 'tie' }] },
    ],
  },
  {
    id: 'M13',
    name: 'Keystone Species',
    ru: 'Ключевой вид',
    max: 30,
    dock: true,
    about:
      'Доставьте модель вашего ключевого вида на платформу восстановления и поднимите молодые деревья. Модель строится из пакета 20 и проходит инспекцию как оборудование.',
    dockModel: 'keystone',
    spots: [{ x: 0, z: 0, h: 150, pts: '+30', text: 'ключевой вид', item: 'keystone' }],
  },
  {
    id: 'M14',
    name: 'Seeds of Renewal',
    ru: 'Семена обновления',
    max: 40,
    dock: true,
    about: 'Положите собранные семена в станцию пересадки: 5 очков за семя, ещё +5, если оно касается мата.',
    dockModel: 'seedStation',
    spots: [{ x: 0, z: 0, h: 140, pts: '+5…10 ×4', text: 'семена', item: 'inside' }],
  },
  {
    id: 'M15',
    name: 'Biocentric Architecture',
    ru: 'Биоцентричная архитектура',
    max: 40,
    noEquipment: true,
    dock: true,
    about:
      'Поднимите гнездовой навес, задвиньте световой фонарь, откройте компостный люк — по 10. Бонус +10 за главную потребность дока: шахта — навес, город — фонарь, ферма — люк.',
    dockModel: 'biocentric',
    spots: [
      { x: -35, z: -10, h: 135, pts: '+10', text: 'навес', item: 'canopy' },
      { x: 35, z: -10, h: 135, pts: '+10', text: 'фонарь', item: 'skylight' },
      { x: 0, z: 62, h: 40, pts: '+10', text: 'люк', item: 'hatch' },
    ],
  },
];

/**
 * Доки для взаимозаменяемых моделей M13–M15. Какую модель поставить на какой док,
 * команда решает перед матчем (настраивается на вкладке «Поле»).
 */
export const DOCKS = [
  { id: 'mine', ru: 'Шахта', x: 1905, y: 1065, rot: 0, w: 160, d: 120, need: 'canopy', needRu: 'гнездовой навес' },
  { id: 'farm', ru: 'Ферма', x: 1013, y: 648, rot: 90, w: 150, d: 120, need: 'hatch', needRu: 'компостный люк' },
  { id: 'city', ru: 'Город', x: 1295, y: 92, rot: 90, w: 150, d: 120, need: 'skylight', needRu: 'световой фонарь' },
];

/** Подписи «откуда ещё берутся очки» — не привязаны к моделям. */
export const GENERAL_POINTS = [
  { x: 210, y: 120, h: 30, pts: '+20', text: 'инспекция: всё в одной зоне запуска, ≤ 305 мм' },
  { x: -86, y: 640, h: 30, pts: 'до +50', text: 'жетоны точности: не трогайте робота вне дома' },
  { x: 2105, y: 640, h: 30, pts: 'до +50', text: 'жетоны точности' },
];

/**
 * Протокол судьи. type:
 *   bool   — да/нет, points очков;
 *   count  — 0..max, points за штуку;
 *   choice — одно из options (value — очки).
 * requires — бонус засчитывается только вместе с указанным пунктом.
 */
export const SCORING = [
  {
    id: 'EQ',
    title: 'Инспекция оборудования',
    items: [{ key: 'fit', type: 'bool', points: 20, label: 'Робот и всё оборудование помещаются в одну зону запуска, высота ≤ 305 мм', default: true }],
  },
  {
    id: 'M01',
    items: [
      { key: 'drone', type: 'bool', points: 20, label: 'Дрон больше не касается мата' },
      { key: 'lidar', type: 'bool', points: 10, requires: 'drone', label: 'Бонус: карта LiDAR перевёрнута, метка хотя бы частично в зоне съёмки' },
    ],
  },
  { id: 'M02', items: [{ key: 'seeds', type: 'count', max: 3, points: 10, label: 'Семена не касаются стебля' }] },
  {
    id: 'M03',
    items: [
      { key: 'flag', type: 'bool', points: 20, label: 'Исследовательский флаг опущен' },
      { key: 'rock', type: 'bool', points: 10, requires: 'flag', label: 'Бонус: камень возвращён в исходное положение' },
    ],
  },
  {
    id: 'M04',
    items: [
      { key: 'leaf1', type: 'bool', points: 10, label: 'Один лист снят и не касается гнезда' },
      { key: 'leaf2', type: 'bool', points: 20, requires: 'leaf1', label: 'Бонус: второй лист снят, кузнечик на исходном месте' },
      { key: 'outside', type: 'bool', points: 0, voids: true, label: 'Кузнечик хотя бы частично вне зоны листьев — миссия 0' },
    ],
  },
  {
    id: 'M05',
    items: [
      {
        key: 'root',
        type: 'choice',
        label: 'Корень растения',
        options: [
          { value: 0, label: 'не выдвинут' },
          { value: 10, label: 'частично' },
          { value: 20, label: 'полностью' },
        ],
      },
    ],
  },
  { id: 'M06', items: [{ key: 'fragments', type: 'count', max: 4, points: 10, label: 'Муравей касается гнезда, фрагменты листьев в гнезде' }] },
  {
    id: 'M07',
    items: [
      { key: 'extended', type: 'bool', points: 20, label: 'Мицелий полностью выдвинут' },
      { key: 'link', type: 'bool', points: 10, requires: 'extended', label: 'Бонус: связь с полностью выдвинутым корнем соседа' },
    ],
  },
  { id: 'M08', items: [{ key: 'vine', type: 'bool', points: 30, label: 'Лиана касается мата' }] },
  {
    id: 'M09',
    items: [
      { key: 'platform', type: 'bool', points: 10, label: 'Платформа поднята' },
      { key: 'camera', type: 'bool', points: 10, label: 'Фотоловушка установлена' },
      { key: 'seed', type: 'bool', points: 10, label: 'Семя не касается дерева' },
    ],
  },
  {
    id: 'M10',
    items: [
      { key: 'spider', type: 'bool', points: 10, label: 'Домик паука на исходном месте', default: true },
      { key: 'snail', type: 'bool', points: 10, label: 'Домик улитки на исходном месте', default: true },
    ],
  },
  { id: 'M11', items: [{ key: 'cover', type: 'bool', points: 20, label: 'Крышка корней опущена и касается мата' }] },
  {
    id: 'M12',
    items: [
      { key: 'cane', type: 'bool', points: 20, label: 'Трость полностью поднята и касается дерева' },
      { key: 'tie', type: 'bool', points: 10, label: 'Стяжка надета на столб' },
    ],
  },
  { id: 'M13', items: [{ key: 'keystone', type: 'bool', points: 30, label: 'Ключевой вид на платформе, молодые деревья подняты' }] },
  {
    id: 'M14',
    items: [
      // 4 семени: 3 из M02 и 1 из M09 — в протоколе число не указано
      { key: 'inside', type: 'count', max: 4, points: 5, label: 'Семена внутри станции пересадки' },
      { key: 'touching', type: 'count', max: 4, points: 5, capBy: 'inside', label: 'Бонус: из них касаются мата' },
    ],
  },
  {
    id: 'M15',
    items: [
      { key: 'canopy', type: 'bool', points: 10, label: 'Гнездовой навес поднят' },
      { key: 'skylight', type: 'bool', points: 10, label: 'Световой фонарь полностью задвинут' },
      { key: 'hatch', type: 'bool', points: 10, label: 'Компостный люк открыт и касается мата' },
    ],
    dockBonus: 10,
  },
  {
    id: 'PT',
    title: 'Жетоны точности',
    items: [
      {
        key: 'tokens',
        type: 'choice',
        label: 'Осталось жетонов',
        default: 50,
        options: [
          { value: 0, label: '0' },
          { value: 10, label: '1' },
          { value: 15, label: '2' },
          { value: 25, label: '3' },
          { value: 35, label: '4' },
          { value: 50, label: '5–6' },
        ],
      },
    ],
  },
];

export const missionById = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

/**
 * Толстые чёрные линии на мате (центральная линия, мм) — для команды «до линии».
 * Сняты с изображения мата, ширина около 22 мм.
 */
export const MAT_LINES = [
  { id: 'nw', width: 22, points: [[473, 819], [530, 899], [759, 899]] },
  { id: 'ne', width: 22, points: [[1347, 980], [1449, 884], [1688, 884]] },
  { id: 'center', width: 22, points: [[950, 421], [1017, 306]] },
];
