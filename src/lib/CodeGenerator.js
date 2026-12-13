/**
 * Генератор Python-кода из планов заездов.
 *
 * Цели:
 *   pybricks — прошивка Pybricks: DriveBase с гироскопом, дуги через robot.arc / robot.curve.
 *   spike    — стандартный Python приложения LEGO SPIKE 3: motor_pair + motion_sensor
 *              и собственный П-регулятор курса.
 *
 * Каждый заезд — функция run_N(). Один заезд или мастер-программа: все заезды в одном файле,
 * номер на экране хаба, выбор и запуск кнопками.
 *
 * Курс хранится в системе планировщика (+ — налево) через смещение heading_offset:
 * в начале заезда курс = 0, после упора в борт — точно известный курс вдоль борта.
 * Повороты — «к курсу», а не «на N градусов», поэтому ошибки не накапливаются.
 */
import { CALIBRATION, DRIVE_LIMITS } from '../config/fieldConfig.js';
import { missionById } from '../config/seasons/bioglow.js';
import { plural } from './format.js';

export const CODE_TARGETS = [
  { id: 'pybricks', label: 'Pybricks' },
  { id: 'spike', label: 'SPIKE App 3' },
];

const fmt = (value, digits = 1) => {
  const v = Number(Number(value).toFixed(digits));
  return Object.is(v, -0) ? '0' : String(v);
};
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const isDrivePort = (port, robot) => port === robot.leftPort || port === robot.rightPort;

const COMPASS = ['вправо', 'вправо-вверх', 'к дальнему борту', 'влево-вверх', 'влево', 'влево-вниз', 'к ближнему борту', 'вправо-вниз'];
const compass = (heading) => COMPASS[Math.round((((heading % 360) + 360) % 360) / 45) % 8];

/** Скорость колеса (мм/с) при 1000 °/с мотора. */
const maxWheelSpeed = (robot) => (DRIVE_LIMITS.maxMotorSpeed / 360) * Math.PI * robot.wheelDiameter;

/** Какие возможности нужны программе: дуги, упор, линия, моторы насадок. */
function featuresOf(runs, robot) {
  const f = { arc: false, wall: false, line: false, ports: new Set() };
  runs.forEach(({ plan }) =>
    plan.commands.forEach((c) => {
      if (c.type === 'arc') f.arc = true;
      if (c.type === 'wall') f.wall = true;
      if (c.type === 'line') f.line = true;
      if (c.type === 'motor' && !isDrivePort(c.action.port, robot)) f.ports.add(c.action.port);
    }),
  );
  f.ports = [...f.ports].sort();
  return f;
}

function pointComment(index, wp) {
  if (index === 0) return '# Старт';
  const mission = wp?.mission && missionById[wp.mission];
  const tag = mission ? ` — ${mission.id} ${mission.name}` : '';
  return `# Точка ${index + 1}${tag}: X=${fmt(wp.x, 0)}, Y=${fmt(wp.y, 0)} мм`;
}

function startComment(waypoints, plan) {
  if (!waypoints.length) return ['# Маршрут пуст.'];
  const s = waypoints[0];
  return [
    `# Поставьте робота: центр оси колёс в X=${fmt(s.x, 0)}, Y=${fmt(s.y, 0)} мм от левого ближнего угла мата,`,
    `# курс ${fmt(plan.startHeading, 0)}° (${compass(plan.startHeading)}). 90° — лицом к дальнему борту, 0° — вправо.`,
  ];
}

/** Параметры упора в борт для кода: мощность (%), таймаут (мс). */
function wallParams(c, robot) {
  const duty = Math.round(clamp((100 * c.speed) / maxWheelSpeed(robot), 20, 80));
  const timeout = Math.round(clamp(((Math.abs(c.distance) + 150) / c.speed) * 1000 + 1500, 1500, 12000));
  return { duty, timeout };
}

/** Тело заезда: строки с комментарием перед каждой точкой. */
function runBody(plan, waypoints, robot, render) {
  const lines = [];
  let current = -1;
  plan.commands.forEach((c) => {
    if (c.waypointIndex !== current) {
      current = c.waypointIndex;
      if (lines.length) lines.push('');
      lines.push(pointComment(current, waypoints[current]));
    }
    if (c.type === 'motor' && isDrivePort(c.action.port, robot)) {
      lines.push(`# Пропущено: порт ${c.action.port} занят мотором привода`);
      return;
    }
    lines.push(render(c));
  });
  if (!lines.length) lines.push('pass  # маршрут пуст — поставьте точки на поле');
  return lines;
}

const indent = (lines, n = 4) => lines.map((l) => (l ? `${' '.repeat(n)}${l}` : ''));

/* -------------------------------- Pybricks -------------------------------- */

function pybricksRender(robot) {
  return (c) => {
    switch (c.type) {
      case 'turn':
        return `turn_to(${fmt(c.relHeading)})`;
      case 'straight':
        return `drive(${fmt(c.distance)}, ${fmt(c.speed, 0)})`;
      case 'arc':
        return `arc(${fmt(c.radius)}, ${fmt(c.direction * Math.abs(c.sweep))}, ${fmt(c.speed, 0)}, ${fmt(c.relHeading)})`;
      case 'wall': {
        const { duty, timeout } = wallParams(c, robot);
        return `square(${c.action.direction}, ${duty}, ${timeout}, ${fmt(c.relHeading)})`;
      }
      case 'line':
        return `to_line(${c.action.direction}, ${fmt(c.speed, 0)}, ${fmt(c.action.max, 0)})`;
      case 'motor':
        return `motor_${c.action.port.toLowerCase()}.run_angle(${fmt(Math.abs(c.action.speed), 0)}, ${fmt(c.action.degrees, 0)})`;
      case 'wait':
        return `wait(${fmt(c.action.ms, 0)})`;
      default:
        return `# неизвестная команда: ${c.type}`;
    }
  };
}

function pybricksHeader(robot, f, { master, calibration = false }) {
  const devices = ['Motor', ...(f.line ? ['ColorSensor'] : [])].join(', ');
  const params = ['Port', 'Direction', ...(master ? ['Button'] : [])].join(', ');
  const tools = ['wait', ...(f.wall ? ['StopWatch'] : [])].join(', ');
  return [
    'from pybricks.hubs import PrimeHub',
    `from pybricks.pupdevices import ${devices}`,
    `from pybricks.parameters import ${params}`,
    'from pybricks.robotics import DriveBase',
    `from pybricks.tools import ${tools}`,
    '',
    '# ---------- Параметры робота ----------',
    `WHEEL_DIAMETER = ${fmt(robot.wheelDiameter)}  # мм`,
    `AXLE_TRACK = ${fmt(robot.axleTrack)}  # мм, между центрами шин`,
    `STRAIGHT_ACCEL = ${fmt(robot.acceleration, 0)}  # мм/с²`,
    `TURN_RATE = ${fmt(robot.turnRate, 0)}  # град/с`,
    `TURN_ACCEL = ${fmt(robot.turnAcceleration, 0)}  # град/с²`,
    '# В планировщике курс растёт против часовой стрелки, а в Pybricks',
    '# положительный поворот — направо. Если робот крутится зеркально, поставьте 1.',
    'TURN_SIGN = -1',
    ...(f.line ? [`LINE_THRESHOLD = ${fmt(robot.lineThreshold, 0)}  # отражение, %: меньше — чёрная линия`] : []),
    '',
    'hub = PrimeHub()',
    `left_motor = Motor(Port.${robot.leftPort}, Direction.COUNTERCLOCKWISE)`,
    `right_motor = Motor(Port.${robot.rightPort})`,
    'robot = DriveBase(left_motor, right_motor, WHEEL_DIAMETER, AXLE_TRACK)',
    ...(f.ports.length ? ['', '# Моторы насадок', ...f.ports.map((p) => `motor_${p.toLowerCase()} = Motor(Port.${p})`)] : []),
    ...(f.line ? ['', '# Датчик цвета, смотрит вниз', `line_sensor = ColorSensor(Port.${robot.colorPort})`] : []),
    ...(calibration
      ? []
      : [
          '',
          'heading_offset = 0',
          '',
          '',
          'def heading():',
          '    """Курс от старта заезда, градусы, + = налево."""',
          '    return TURN_SIGN * hub.imu.heading() + heading_offset',
          '',
          '',
          'def set_heading(value):',
          '    """Считать текущий курс равным value (старт заезда, упор в борт)."""',
          '    global heading_offset',
          '    heading_offset = value - TURN_SIGN * hub.imu.heading()',
          '',
          '',
          'def turn_to(target):',
          '    """Повернуться к курсу target."""',
          '    error = (target - heading() + 180) % 360 - 180',
          '    if abs(error) > 0.5:',
          '        robot.turn(TURN_SIGN * error)',
          '',
          '',
          'def drive(distance, speed):',
          '    """Проехать distance мм (< 0 — назад) со скоростью speed мм/с."""',
          '    robot.settings(straight_speed=speed)',
          '    robot.straight(distance)',
          ...(f.arc
            ? [
                '',
                '',
                'def arc(radius, angle, speed, target):',
                '    """Дуга: radius > 0 — центр слева, angle > 0 — вперёд, < 0 — назад.',
                '    В конце курс доводится до target по гироскопу."""',
                '    robot.settings(straight_speed=speed)',
                '    if hasattr(robot, "arc"):  # Pybricks 3.6 и новее',
                '        robot.arc(TURN_SIGN * radius, angle)',
                '    else:  # Pybricks 3.5',
                '        robot.curve(TURN_SIGN * radius, angle)',
                '    turn_to(target)',
              ]
            : []),
          ...(f.wall
            ? [
                '',
                '',
                'def square(direction, power, timeout, target):',
                '    """Упор в борт: колёса толкают независимо, пока оба не встанут,',
                '    робот прижимается к борту ровно, курс становится target."""',
                '    robot.stop()',
                '    left_motor.dc(direction * power)',
                '    right_motor.dc(direction * power)',
                '    wait(400)',
                '    watch = StopWatch()',
                '    while watch.time() < timeout:',
                '        if abs(left_motor.speed()) < 30 and abs(right_motor.speed()) < 30:',
                '            break',
                '        wait(10)',
                '    wait(200)',
                '    left_motor.stop()',
                '    right_motor.stop()',
                '    set_heading(target)',
              ]
            : []),
          ...(f.line
            ? [
                '',
                '',
                'def to_line(direction, speed, max_distance):',
                '    """Ехать по курсу до чёрной линии, но не дальше max_distance мм."""',
                '    start = robot.distance()',
                '    robot.drive(direction * speed, 0)',
                '    while abs(robot.distance() - start) < max_distance:',
                '        if line_sensor.reflection() < LINE_THRESHOLD:',
                '            break',
                '        wait(5)',
                '    robot.stop()',
              ]
            : []),
          '',
          '',
          'def start_run():',
          '    """Робот стоит в зоне запуска: курс от этого положения — 0."""',
          '    robot.settings(turn_rate=TURN_RATE, turn_acceleration=TURN_ACCEL, straight_acceleration=STRAIGHT_ACCEL)',
          '    set_heading(0)',
        ]),
  ];
}

const PYBRICKS_INIT = [
  '# Пока гироскоп калибруется, хаб должен стоять неподвижно',
  'while not hub.imu.ready():',
  '    wait(10)',
  'hub.imu.reset_heading(0)',
  'robot.use_gyro(True)',
];

function pybricksMenu(runs) {
  return [
    '# ---------- Мастер-программа ----------',
    '# ← → — выбрать заезд, центральная кнопка — старт. Остановить программу — кнопка Bluetooth.',
    `RUNS = [${runs.map((_, i) => `run_${i + 1}`).join(', ')}]`,
    '',
    '',
    'def wait_button():',
    '    """Дождаться нажатия и отпускания кнопок, вернуть нажатые."""',
    '    while not hub.buttons.pressed():',
    '        wait(10)',
    '    pressed = hub.buttons.pressed()',
    '    while hub.buttons.pressed():',
    '        wait(10)',
    '    return pressed',
    '',
    '',
    'hub.system.set_stop_button(Button.BLUETOOTH)',
    'selected = 0',
    'while True:',
    '    hub.display.number(selected + 1)',
    '    pressed = wait_button()',
    '    if Button.LEFT in pressed:',
    '        selected = (selected - 1) % len(RUNS)',
    '    elif Button.RIGHT in pressed:',
    '        selected = (selected + 1) % len(RUNS)',
    '    elif Button.CENTER in pressed:',
    '        RUNS[selected]()',
    '        robot.stop()',
    '        selected = (selected + 1) % len(RUNS)',
  ];
}

export function generatePybricks(runs, robot, { master = false, title = 'Маршрут' } = {}) {
  const f = featuresOf(runs, robot);
  const render = pybricksRender(robot);
  const out = [
    `# ${title}`,
    '# Сгенерировано Foxline Robot Studio для Pybricks (code.pybricks.com)',
    ...(master ? [`# Мастер-программа: ${runs.length} ${plural(runs.length, 'заезд', 'заезда', 'заездов')}, выбор кнопками хаба.`] : startComment(runs[0].waypoints, runs[0].plan)),
    '',
    ...pybricksHeader(robot, f, { master }),
  ];
  runs.forEach((run, i) => {
    out.push(
      '',
      '',
      `# ---------- Заезд ${i + 1}: ${run.name || 'без названия'} ----------`,
      ...(master ? startComment(run.waypoints, run.plan) : []),
      `def run_${i + 1}():`,
      '    start_run()',
      ...indent(runBody(run.plan, run.waypoints, robot, render)),
      '    robot.stop()',
    );
  });
  out.push('', '', ...PYBRICKS_INIT, '');
  if (master) out.push(...pybricksMenu(runs));
  else out.push('run_1()');
  out.push('');
  return out.join('\n');
}

/* ------------------------------- SPIKE App 3 ------------------------------- */

const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

function spikeRender(robot) {
  return (c) => {
    switch (c.type) {
      case 'turn':
        return `await turn_to(${fmt(c.relHeading)})`;
      case 'straight':
        return `await drive(${fmt(c.distance)}, ${fmt(c.speed, 0)}, ${fmt(c.relHeading)})`;
      case 'arc':
        return `await arc(${fmt(c.radius)}, ${fmt(c.direction * Math.abs(c.sweep))}, ${fmt(c.speed, 0)}, ${fmt(c.relHeading)})`;
      case 'wall': {
        const { timeout } = wallParams(c, robot);
        return `await square(${c.action.direction}, ${fmt(c.speed, 0)}, ${timeout}, ${fmt(c.relHeading)})`;
      }
      case 'line':
        return `await to_line(${c.action.direction}, ${fmt(c.speed, 0)}, ${fmt(c.action.max, 0)}, ${fmt(c.relHeading)})`;
      case 'motor':
        return `await motor.run_for_degrees(port.${c.action.port}, ${fmt(c.action.degrees, 0)}, ${fmt(Math.abs(c.action.speed), 0)})`;
      case 'wait':
        return `await runloop.sleep_ms(${fmt(c.action.ms, 0)})`;
      default:
        return `# неизвестная команда: ${c.type}`;
    }
  };
}

function spikeHeader(robot, f, { master, calibration = false }) {
  // скорость моторов (град/с), при которой робот крутится на месте с robot.turnRate
  const turnSpeed = Math.round((robot.turnRate * robot.axleTrack) / robot.wheelDiameter);
  const accelDeg = Math.round((robot.acceleration * 360) / (Math.PI * robot.wheelDiameter));
  const hubImports = ['port', 'motion_sensor', ...(master ? ['button', 'light_matrix'] : [])].join(', ');
  return [
    `from hub import ${hubImports}`,
    'import motor',
    'import motor_pair',
    ...(f.line ? ['import color_sensor'] : []),
    'import runloop',
    'import math',
    '',
    '# ---------- Параметры робота ----------',
    `WHEEL_DIAMETER = ${fmt(robot.wheelDiameter)}  # мм`,
    `AXLE_TRACK = ${fmt(robot.axleTrack)}  # мм, между центрами шин`,
    `LEFT = port.${robot.leftPort}`,
    `RIGHT = port.${robot.rightPort}`,
    'PAIR = motor_pair.PAIR_1',
    ...(calibration
      ? []
      : [
          `TURN_SPEED = ${turnSpeed}  # град/с мотора при повороте на месте`,
          `ACCEL = ${accelDeg}  # град/с² мотора — разгон ${fmt(robot.acceleration, 0)} мм/с²`,
          'KP = 2.0  # насколько сильно руль исправляет отклонение от курса',
          'TURN_TOLERANCE = 1  # допустимая ошибка поворота, градусы',
          '# В SPIKE 3 рыскание (yaw) растёт при повороте налево, как и курс в планировщике.',
          '# Если робот поворачивает зеркально, поставьте -1.',
          'YAW_SIGN = 1',
          ...(f.line ? [`COLOR = port.${robot.colorPort}  # датчик цвета, смотрит вниз`, `LINE_THRESHOLD = ${fmt(robot.lineThreshold, 0)}  # отражение, %: меньше — чёрная линия`] : []),
          '',
          'heading_offset = 0',
        ]),
    '',
    '',
    'def mm_to_deg(mm):',
    '    return mm * 360 / (math.pi * WHEEL_DIAMETER)',
    ...(calibration
      ? []
      : [
          '',
          '',
          'def motor_speed(mm_per_s):',
          '    """мм/с → град/с мотора, в пределах возможностей мотора SPIKE."""',
          '    return int(max(50, min(1000, mm_to_deg(mm_per_s))))',
          '',
          '',
          'def heading():',
          '    """Курс от старта заезда, градусы, + = налево."""',
          '    return YAW_SIGN * motion_sensor.tilt_angles()[0] / 10 + heading_offset',
          '',
          '',
          'def set_heading(value):',
          '    """Считать текущий курс равным value (старт заезда, упор в борт)."""',
          '    global heading_offset',
          '    heading_offset = value - YAW_SIGN * motion_sensor.tilt_angles()[0] / 10',
          '',
          '',
          'def heading_error(target):',
          '    return (target - heading() + 180) % 360 - 180',
          '',
          '',
          'def traveled():',
          '    return (abs(motor.relative_position(LEFT)) + abs(motor.relative_position(RIGHT))) / 2',
          '',
          '',
          'def reset_wheels():',
          '    motor.reset_relative_position(LEFT, 0)',
          '    motor.reset_relative_position(RIGHT, 0)',
          '',
          '',
          'async def turn_to(target):',
          '    """Поворот на месте к курсу target по гироскопу."""',
          '    while True:',
          '        error = heading_error(target)',
          '        if abs(error) <= TURN_TOLERANCE:',
          '            break',
          '        speed = int(max(60, min(TURN_SPEED, abs(error) * 6)))',
          '        if error > 0:',
          '            motor_pair.move_tank(PAIR, -speed, speed)  # налево',
          '        else:',
          '            motor_pair.move_tank(PAIR, speed, -speed)  # направо',
          '        await runloop.sleep_ms(5)',
          '    motor_pair.stop(PAIR)',
          '    await runloop.sleep_ms(80)',
          '',
          '',
          'async def drive(distance, speed, target):',
          '    """Проехать distance мм (< 0 — назад), удерживая курс target."""',
          '    reset_wheels()',
          '    goal = mm_to_deg(abs(distance))',
          '    direction = 1 if distance >= 0 else -1',
          '    velocity = motor_speed(speed) * direction',
          '    while traveled() < goal:',
          '        steering = -heading_error(target) * KP * direction',
          '        steering = int(max(-100, min(100, steering)))',
          '        motor_pair.move(PAIR, steering, velocity=velocity, acceleration=ACCEL)',
          '        await runloop.sleep_ms(5)',
          '    motor_pair.stop(PAIR)',
          ...(f.arc
            ? [
                '',
                '',
                'async def arc(radius, angle, speed, target):',
                '    """Дуга: radius > 0 — центр слева, angle > 0 — вперёд, < 0 — назад.',
                '    Колёса крутятся с разной скоростью; в конце курс доводится до target."""',
                '    length = abs(radius) * math.radians(abs(angle))',
                '    direction = 1 if angle > 0 else -1',
                '    v = motor_speed(speed) * direction',
                '    k = AXLE_TRACK / (2 * abs(radius))',
                '    inner, outer = v * (1 - k), v * (1 + k)',
                '    left, right = (inner, outer) if radius > 0 else (outer, inner)',
                '    goal = mm_to_deg(length) * (abs(left) + abs(right)) / (2 * abs(v))',
                '    reset_wheels()',
                '    motor_pair.move_tank(PAIR, int(left), int(right))',
                '    while traveled() < goal:',
                '        await runloop.sleep_ms(5)',
                '    motor_pair.stop(PAIR)',
                '    await turn_to(target)',
              ]
            : []),
          ...(f.wall
            ? [
                '',
                '',
                'async def square(direction, speed, timeout, target):',
                '    """Упор в борт: колёса едут независимо, пока оба не упрутся,',
                '    робот прижимается к борту ровно, курс становится target."""',
                '    v = motor_speed(speed) * direction',
                '    motor_pair.move_tank(PAIR, v, v)',
                '    await runloop.sleep_ms(400)',
                '    elapsed = 400',
                '    while elapsed < timeout:',
                '        if abs(motor.velocity(LEFT)) < 30 and abs(motor.velocity(RIGHT)) < 30:',
                '            break',
                '        await runloop.sleep_ms(10)',
                '        elapsed += 10',
                '    await runloop.sleep_ms(200)',
                '    motor_pair.stop(PAIR)',
                '    set_heading(target)',
              ]
            : []),
          ...(f.line
            ? [
                '',
                '',
                'async def to_line(direction, speed, max_distance, target):',
                '    """Ехать с курсом target до чёрной линии, но не дальше max_distance мм."""',
                '    reset_wheels()',
                '    goal = mm_to_deg(max_distance)',
                '    velocity = motor_speed(speed) * direction',
                '    while traveled() < goal:',
                '        if color_sensor.reflection(COLOR) < LINE_THRESHOLD:',
                '            break',
                '        steering = int(max(-100, min(100, -heading_error(target) * KP * direction)))',
                '        motor_pair.move(PAIR, steering, velocity=velocity, acceleration=ACCEL)',
                '        await runloop.sleep_ms(5)',
                '    motor_pair.stop(PAIR)',
              ]
            : []),
          ...(master
            ? [
                '',
                '',
                '# Цифры 3 × 5 для экрана хаба',
                `DIGITS = [${DIGITS.map((d) => `"${d}"`).join(', ')}]`,
                '',
                '',
                'def show_number(n):',
                '    rows = DIGITS[n % 10]',
                '    pixels = []',
                '    for r in range(5):',
                '        pixels += [0] + [100 if rows[r * 3 + c] == "1" else 0 for c in range(3)] + [0]',
                '    light_matrix.show(pixels)',
              ]
            : []),
        ]),
  ];
}

function spikeMain(runs, master) {
  if (!master) {
    return [
      'async def main():',
      '    motor_pair.pair(PAIR, LEFT, RIGHT)',
      '    await runloop.sleep_ms(300)  # пусть хаб постоит неподвижно',
      '    await run_1()',
      '',
      '',
      'runloop.run(main())',
    ];
  }
  return [
    '# ---------- Мастер-программа ----------',
    '# Левая кнопка — следующий заезд, правая — старт. Центральная кнопка останавливает программу.',
    'async def main():',
    '    motor_pair.pair(PAIR, LEFT, RIGHT)',
    `    runs = [${runs.map((_, i) => `run_${i + 1}`).join(', ')}]`,
    '    selected = 0',
    '    while True:',
    '        show_number(selected + 1)',
    '        if button.pressed(button.LEFT):',
    '            while button.pressed(button.LEFT):',
    '                await runloop.sleep_ms(10)',
    '            selected = (selected + 1) % len(runs)',
    '        elif button.pressed(button.RIGHT):',
    '            while button.pressed(button.RIGHT):',
    '                await runloop.sleep_ms(10)',
    '            await runloop.sleep_ms(300)  # убрать руку от робота',
    '            await runs[selected]()',
    '            motor_pair.stop(PAIR)',
    '            selected = (selected + 1) % len(runs)',
    '        await runloop.sleep_ms(10)',
    '',
    '',
    'runloop.run(main())',
  ];
}

export function generateSpikePrime(runs, robot, { master = false, title = 'Маршрут' } = {}) {
  const f = featuresOf(runs, robot);
  const render = spikeRender(robot);
  const out = [
    `# ${title}`,
    '# Сгенерировано Foxline Robot Studio для приложения LEGO SPIKE (Python, SPIKE 3)',
    ...(master ? [`# Мастер-программа: ${runs.length} ${plural(runs.length, 'заезд', 'заезда', 'заездов')}, выбор кнопками хаба.`] : startComment(runs[0].waypoints, runs[0].plan)),
    '',
    ...spikeHeader(robot, f, { master }),
  ];
  runs.forEach((run, i) => {
    out.push(
      '',
      '',
      `# ---------- Заезд ${i + 1}: ${run.name || 'без названия'} ----------`,
      ...(master ? startComment(run.waypoints, run.plan) : []),
      `async def run_${i + 1}():`,
      '    set_heading(0)',
      ...indent(runBody(run.plan, run.waypoints, robot, render)),
      '    motor_pair.stop(PAIR)',
    );
  });
  out.push('', '', ...spikeMain(runs, master), '');
  return out.join('\n');
}

/**
 * Единая точка входа для UI.
 * runs — [{ name, plan, waypoints }]; master — все заезды в одном файле с меню.
 */
export function generateCode(target, runs, robot, options = {}) {
  return target === 'spike' ? generateSpikePrime(runs, robot, options) : generatePybricks(runs, robot, options);
}

/* -------------------------------- Калибровка -------------------------------- */

export const CALIBRATION_TESTS = [
  { id: 'straight', label: `Прямая ${CALIBRATION.distance} мм` },
  { id: 'turn', label: `Поворот ${CALIBRATION.turn}°` },
];

/**
 * Программа калибровки: робот проезжает CALIBRATION.distance мм по энкодерам
 * или поворачивается на CALIBRATION.turn° без гироскопа. По фактическому результату
 * приложение пересчитывает диаметр колёс и колею.
 */
export function generateCalibration(target, robot, kind) {
  const f = { arc: false, wall: false, line: false, ports: [] };
  const what = kind === 'turn' ? `поворот на ${CALIBRATION.turn}° по энкодерам` : `прямая ${CALIBRATION.distance} мм по энкодерам`;
  const head = [`# Калибровка: ${what}`, '# Сгенерировано Foxline Robot Studio. Поставьте робота на ровное место с запасом.', ''];

  if (target === 'spike') {
    const body =
      kind === 'turn'
        ? [
            '    motion_sensor.reset_yaw(0)',
            `    degrees = int(${CALIBRATION.turn} * AXLE_TRACK / WHEEL_DIAMETER)`,
            '    await motor_pair.move_tank_for_degrees(PAIR, degrees, 200, -200)',
            '    await runloop.sleep_ms(500)',
            '    print("Гироскоп после поворота:", motion_sensor.tilt_angles()[0] / 10, "°")',
            `    print("Измерьте, на сколько градусов робот повернулся на самом деле (цель — ${CALIBRATION.turn}°).")`,
          ]
        : [
            `    await motor_pair.move_for_degrees(PAIR, int(mm_to_deg(${CALIBRATION.distance})), 0, velocity=300)`,
            `    print("Колёса насчитали ${CALIBRATION.distance} мм. Измерьте, сколько робот проехал на самом деле.")`,
          ];
    return [
      ...head,
      ...spikeHeader(robot, f, { master: false, calibration: true }),
      '',
      '',
      'async def main():',
      '    motor_pair.pair(PAIR, LEFT, RIGHT)',
      '    await runloop.sleep_ms(500)',
      ...body,
      '',
      '',
      'runloop.run(main())',
      '',
    ].join('\n');
  }

  const body =
    kind === 'turn'
      ? [
          'robot.use_gyro(False)',
          'robot.settings(turn_rate=90)',
          'while not hub.imu.ready():',
          '    wait(10)',
          'hub.imu.reset_heading(0)',
          `robot.turn(${CALIBRATION.turn})`,
          'wait(500)',
          'print("Гироскоп: робот повернулся на", hub.imu.heading(), "°")',
          `print("Введите это число (или угол по меткам на мате) — цель была ${CALIBRATION.turn}°.")`,
        ]
      : [
          'robot.use_gyro(False)',
          'robot.settings(straight_speed=200)',
          `robot.straight(${CALIBRATION.distance})`,
          'print("Колёса насчитали:", robot.distance(), "мм. Измерьте, сколько робот проехал на самом деле.")',
        ];
  return [...head, ...pybricksHeader(robot, f, { master: false, calibration: true }), '', ...body, ''].join('\n');
}

/**
 * Новые значения по результату калибровки.
 * Робот проехал actual мм вместо CALIBRATION.distance → диаметр колёс в той же пропорции.
 * Робот повернулся на actual° вместо CALIBRATION.turn → колея обратно пропорциональна.
 */
export function calibrate(robot, kind, actual) {
  if (!(actual > 0)) return null;
  if (kind === 'turn') return { axleTrack: Math.round(((robot.axleTrack * CALIBRATION.turn) / actual) * 10) / 10 };
  return { wheelDiameter: Math.round(((robot.wheelDiameter * actual) / CALIBRATION.distance) * 100) / 100 };
}

