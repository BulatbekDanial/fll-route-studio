# Устройство проекта

Стек: React 18, three.js через React Three Fiber и drei, постобработка pmndrs, физика Rapier
(в фоновом потоке), MicroPython в WebAssembly для своего кода, Vite 6, Tailwind 4, Electron 33.

## Как устроен прогон

1. Планировщик (`lib/pathPlanner.js`) превращает точки маршрута в команды: поворот, прямая,
   дуга, упор в борт, до линии, моторы насадок.
2. Сцена (`physics/sceneData.js`) собирает хитбоксы стола, моделей миссий и робота из мешей
   three.js и отправляет их в фоновый поток.
3. Поток (`physics/worker.js`) крутит мир Rapier быстрее реального времени. Команды
   исполняет виртуальный хаб (`physics/hub.js`): моторы колёс, гироскоп, датчики. Свой код
   на Python выполняет MicroPython с эмуляцией модулей pybricks и SPIKE 3.
4. Кадры пишутся с частотой 30 Гц и приходят пачками; `components/PhysicsRig.jsx`
   проигрывает запись с перемоткой, `physics/bioglowRules.js` считает очки по состоянию моделей.

## Графика

`components/Graphics.jsx` собирает конвейер по уровню качества (`low`, `medium`, `high`, `ultra`):

- освещение от HDRI-панорамы (`hall` для арены, `lobby` для тренировки и меню) через drei `Environment`;
- `SceneUpgrade` раз в ~0.7 с включает тени новым мешам и (от `high`) добавляет однотонным
  материалам микрорельеф из `lib/pbrTextures.js`;
- постобработка pmndrs: N8AO (SSAO), Bloom только для пикселей ярче 1.0, ACES Filmic,
  виньетка, SMAA; на `ultra` — TiltShift2, зерно и аберрация;
- мягкие тени PCSS (drei `SoftShadows`) на `ultra`;
- `lib/heightFog.js` подменяет куски шейдеров тумана three.js: туман зависит от высоты;
- drei `PerformanceMonitor` снижает разрешение рендера при падении частоты кадров.

Отражения пола — плоские (`MeshReflectorMaterial`): в pmndrs postprocessing нет SSR, а
классическая глубина резкости по буферу глубины конфликтует с N8AO в WebGL, поэтому вместо
неё размытие краёв кадра.

## Экраны

`Root.jsx` переключает экраны: главное меню, гараж, Робогейм (арена) и тренировка.
Робогейм и тренировка — один компонент `App.jsx` с разными режимами.

## Файлы

```
src/
  App.jsx                          состояние, вкладки, панель инструментов, ползунок времени
  state/useProject.js              заезды, история отмены, сохранение и файл проекта
  state/usePybricksHub.js          подключение к хабу по Bluetooth
  config/fieldConfig.js            стол, мат, зоны запуска, параметры по умолчанию
  config/seasons/bioglow.js        миссии, позиции моделей, метки очков, линии, доки, протокол
  lib/pathPlanner.js               точки → план (поворот, прямая, дуга, упор, линия, действия)
  lib/analysis.js                  проверка маршрута и автосчёт
  lib/spread.js                    разброс (Монте-Карло)
  lib/scoring.js                   подсчёт очков по протоколу
  lib/CodeGenerator.js             план → Python (Pybricks, SPIKE 3), мастер-программа, калибровка
  lib/ldraw.js                     разбор LDraw: подмодели, насадки, шины
  lib/pybricksBle.js               протокол загрузки Pybricks по Bluetooth
  lib/llsp3.js                     проект SPIKE App (.llsp3)
  lib/season.js, lib/geometry.js   размещение моделей, геометрия
  components/FllMapScene.jsx       3D-стол, путь, разброс, линейка, робот, камера
  components/LDrawLoaderComponent.jsx  загрузка модели, насадки, поиск шин
  components/missions/             3D-модели миссий и слой с подписями и очками
  components/panels/               вкладки Поле, Робот, Маршрут, Матч, Счёт, Код
  components/PhysicsRig.jsx        проигрыватель физического прогона
  physics/colliders.js             хитбоксы из мешей three.js
  physics/PhysicsSim.js            мир Rapier: стол, модели, робот, исполнение команд
  physics/bioglowRules.js          очки по состоянию моделей
  physics/rapier.js                ленивая загрузка Rapier
  physics/sceneData.js             сцена → данные для потока физики, позы → модели
  physics/worker.js                фоновый поток: физика, запись прогона, MicroPython
  physics/hub.js                   виртуальный хаб: моторы, DriveBase, гироскоп, датчики
  physics/python/                  эмуляция pybricks и SPIKE 3 на Python
  components/PhysicsBar.jsx        время, перемотка, консоль под столом
  Root.jsx                         экраны: меню, гараж, Робогейм, тренировка
  components/AlphaRobot.jsx        простая модель-заглушка, пока грузится робот (или нет файла .io)
  config/defaultRobot.js           робот по умолчанию: public/robots/navy-sharks.io (Navy Sharks)
  config/brand.js                  картинки турнира и команды из public/brand/
  components/Logo.jsx, public/logo.svg   логотип
  components/Showroom.jsx          подиум с роботом (меню, гараж)
  components/arena/                текстуры арены, оформление зала (eventArt.js), табло
  components/Graphics.jsx          конвейер рендера по уровню качества
  lib/pbrTextures.js               процедурные PBR-текстуры
  lib/heightFog.js                 туман по высоте
  lib/i18n.js                      русский и английский интерфейс
  lib/sfx.js                       звуки (WebAudio, без файлов)
  components/screens/              главное меню и гараж
  components/Arena.jsx             арена: трибуны, экран с таймером
  components/RobogameHud.jsx       панель матча
  lib/robotAnalysis.js             разбор модели: состав без интернета, Claude API
  state/garageStore.js             роботы гаража (IndexedDB)
  electron/                        программа для компьютера: окно, локальный сервер
```

## Программа для компьютера

`electron/main.cjs` открывает окно и поднимает локальный сервер (`electron/server.cjs`) на
постоянном порту 47391: от адреса зависит хранилище браузера, где лежат гараж и проекты.
Сервер отдаёт `dist/` и библиотеку LDraw из папки, выбранной в гараже.
