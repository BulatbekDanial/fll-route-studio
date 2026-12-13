<div align="center">

<img src="public/logo.svg" width="120" alt="FIRST ROUTE" />

# FIRST ROUTE

<sub>раньше называлась FLL Route Studio</sub>

**Симулятор и планировщик робота для FIRST LEGO League Challenge 2026–2027 BIOGLOW**

Маршруты на 3D-поле, Python-код для Pybricks и SPIKE, физика с моделями миссий
и матч 2:30 на арене чемпионата Центральной Азии в Астане.

![version](https://img.shields.io/badge/версия-0.11.0-22d8c2?style=for-the-badge)
![season](https://img.shields.io/badge/сезон-BIOGLOW_2026–27-70a334?style=for-the-badge)
![platform](https://img.shields.io/badge/Windows_%7C_браузер-c6de94?style=for-the-badge&labelColor=2c5535)

![React](https://img.shields.io/badge/React_18-20232a?logo=react&logoColor=61dafb)
![three.js](https://img.shields.io/badge/three.js-000?logo=threedotjs)
![Rapier](https://img.shields.io/badge/физика-Rapier-d59cd6)
![MicroPython](https://img.shields.io/badge/MicroPython-WASM-2b2728?logo=micropython)
![Electron](https://img.shields.io/badge/Electron_33-47848f?logo=electron&logoColor=white)
![Vite](https://img.shields.io/badge/Vite_6-646cff?logo=vite&logoColor=white)

Сделано командой **EightTeens** · Актау, Казахстан

</div>

<p align="center">
  <img src="docs/screenshots/menu.png" width="49%" alt="Главное меню" />
  <img src="docs/screenshots/arena.png" width="49%" alt="Арена Робогейма" />
</p>

## Что умеет

| | |
|---|---|
| 🏟️ **Робогейм** | Матч 2:30 в зале как на турнирах FIRST в Казахстане: двойной стол на красной ткани, пресс-волл, синие баннеры и казахский орнамент, прожекторы, трибуны, табло и монитор у стола, итоги с рекордом |
| 🧭 **Планировщик** | Заезды из точек: прямые, дуги, повороты, упор в борт, езда до линии, моторы насадок, проверка касаний и разброс по Монте-Карло |
| ⚙️ **Физика** | Rapier в фоновом потоке: робот толкает модели, флаги падают, крышки открываются, очки считаются по состоянию моделей |
| 🐍 **Свой код** | Программа на Pybricks или SPIKE 3 выполняется в симуляторе как на хабе: моторы, гироскоп, датчик цвета видит мат |
| 🔧 **Гараж** | Роботы команды из Studio (.io, .ldr) и CAD (.stl, .glb, .obj, .3mf), разбор состава по деталям и советы ИИ |
| 🤖 **Робот Navy Sharks** | Встроенный робот по умолчанию — база под насадки из Studio (модель starsimple, Navy Sharks): хаб SPIKE Prime, 4 мотора, шины 62.4 мм; детали внутри .io, библиотека LDraw не нужна |
| 🏁 **Гараж как в гонках** | Робот на подиуме, характеристики полосками (скорость, манёвренность, устойчивость, насадки, масса), лента роботов ← → и Enter |
| 🧱 **Связь с BrickLink Studio** | Кнопка открывает робота в Studio; после сохранения (Ctrl+S) он сам обновляется в игре |
| ⚡ **Стабильный FPS** | Качество подбирается по видеокарте и само понижается при просадке ниже 30 кадров/с; модель робота упрощается и склеивается, неподвижный зал — тоже |
| 🖥️ **Весь экран** | F11 или кнопка в меню, Робогейме, гараже и тренировке; программа для Windows запоминает режим |
| 📤 **На настоящий робот** | Генерация Python для Pybricks и SPIKE App 3, мастер-программа со всеми заездами, загрузка в хаб по Bluetooth |
| 🎨 **Графика** | HDRI-освещение, PBR-материалы с микрорельефом, туман по высоте, отражающий мраморный пол, SSAO, мягкие тени PCSS, свечение, зерно и размытие краёв кадра; четыре уровня качества |
| 🌐 **Два языка** | Меню, настройки и Робогейм на русском или английском; надписи на арене всегда на английском |

## Скриншоты

<p align="center">
  <img src="docs/screenshots/garage.png" width="49%" alt="Гараж" />
  <img src="docs/screenshots/results.png" width="49%" alt="Итоги матча" />
</p>
<p align="center">
  <img src="docs/screenshots/table.png" width="49%" alt="Поле над столом" />
  <img src="docs/screenshots/arena-en.png" width="49%" alt="Арена, интерфейс на английском, графика «Ультра»" />
</p>

## Установка

### Готовая программа для Windows

1. Скачайте `FIRST-ROUTE-win.zip` в разделе [Releases](../../releases).
2. Распакуйте и запустите `FIRST ROUTE.exe`.
3. Если Windows предупредит о неизвестном издателе: «Подробнее» → «Выполнить в любом случае».

Роботы, проекты и настройки сохраняются в профиле пользователя и не пропадают при обновлении (в том числе после переименований).

### Картинки команды и турнира

Логотипы FIRST, FLL, BIOGLOW, спонсоров и баннеры команды в репозиторий не входят — они принадлежат владельцам. Положите их в `public/brand/` (фото для фонов разделов — в `public/brand/photos/`: `hall.jpg`, `banner.jpg`, `table.jpg`; `first-kz.png`, `fll.png`, `bioglow.png`, `ustem-banner.png`, `sponsors.png`, `team-fox.png`, `team-xbanner.jpg`, `team-side.jpg`) — арена подхватит их сама; любую картинку можно заменить в настройках. Модель робота по умолчанию кладётся в `public/robots/navy-sharks.io`; без неё показывается заглушка.

### Из исходников

Нужен [Node.js](https://nodejs.org) 18 или новее.

```bash
npm install
npm run dev              # в браузере: http://localhost:5173
npm run desktop          # как программа для компьютера
npm run dist:win         # установщик для Windows (собирать на Windows)
```

В PowerShell при ошибке «выполнение сценариев отключено»:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

Для моделей робота в формате LDraw нужна библиотека деталей — как её поставить, описано в
[руководстве](docs/GUIDE.md#библиотека-деталей-ldraw-для-3d-модели-робота).

## Управление

| Клавиша | Где | Действие |
|---|---|---|
| `Enter` / `1` | меню | Робогейм |
| `2` / `3` | меню | Гараж / Тренировка |
| `S` | меню | Настройки: язык, графика, звук, команда, логотипы |
| `Enter` / `Пробел` | арена | Старт матча |
| `Ctrl+Z` / `Ctrl+Y` | тренировка | Отмена и повтор |

## Документация

- 📘 [Руководство пользователя](docs/GUIDE.md) — поле, вкладки, физика, свой код, подготовка робота
- 🧩 [Устройство проекта](docs/ARCHITECTURE.md) — стек, как идёт прогон, карта файлов
- 📝 [История версий](CHANGELOG.md) — от первого планировщика до v0.8

## Логотипы и материалы FIRST

В коде нет официальных логотипов FIRST и LEGO. Оформление арены сделано в палитре сезона
BIOGLOW из открытого гайда FIRST. Зарегистрированная команда может скачать официальные
логотипы сезона на [firstinspires.org](https://www.firstinspires.org) и загрузить их в
программу: «Настройки» → «Логотипы на арене». Картинка мата и модели миссий воссозданы
по Robot Game Rulebook сезона для тренировки команд.

FIRST®, FIRST® LEGO® League и BIOGLOW — товарные знаки их владельцев. Проект не связан с
FIRST и LEGO Group и не одобрен ими.

## Команда

**EightTeens** — команда FIRST LEGO League Challenge из Актау.
Сайт команды: [bulatbekdanial.github.io/eightteens-fll](https://bulatbekdanial.github.io/eightteens-fll/)
