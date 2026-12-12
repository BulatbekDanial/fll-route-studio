/**
 * Загрузка программы в хаб с прошивкой Pybricks по Bluetooth (Web Bluetooth, Chrome / Edge).
 *
 * Протокол — Pybricks BLE Profile (github.com/pybricks/technical-info):
 *   сервис c5f50001-…, характеристика команд/событий c5f50002-…, возможности хаба c5f50003-….
 *   Загрузка: WRITE_USER_PROGRAM_META(0) → WRITE_USER_RAM кусками → WRITE_USER_PROGRAM_META(размер)
 *   → START_USER_PROGRAM. Программа — файл .mpy (компилятор mpy-cross v6 в WebAssembly),
 *   упакованный в формат multi-mpy: [размер uint32 LE][имя модуля\0][байты .mpy].
 *
 * Компилятор грузится с CDN jsDelivr при первой загрузке, поэтому нужен интернет.
 */

const SERVICE = 'c5f50001-8280-46da-89f4-6d8051e4aeef';
const CONTROL = 'c5f50002-8280-46da-89f4-6d8051e4aeef';
const CAPABILITIES = 'c5f50003-8280-46da-89f4-6d8051e4aeef';
const DEVICE_INFO = 'device_information';
const SOFTWARE_REVISION = 'software_revision_string';

const CMD_STOP = 0;
const CMD_START = 1;
const CMD_META = 3;
const CMD_RAM = 4;
const EVT_STATUS = 0;
const EVT_STDOUT = 1;
const FLAG_MULTI_MPY6 = 1 << 1;
const STATUS_RUNNING = 1 << 6;

const MPY_CROSS = 'https://cdn.jsdelivr.net/npm/@pybricks/mpy-cross-v6@2.0.0';

export const bluetoothSupported = () => typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);

/** Версия профиля «1.4.0» ≥ «1.3.0». */
function atLeast(version, required) {
  const a = String(version).split('.').map(Number);
  const b = required.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i];
  }
  return true;
}

let compilerPromise = null;
async function compile(code) {
  if (!compilerPromise) {
    compilerPromise = import(/* @vite-ignore */ `${MPY_CROSS}/+esm`).catch((error) => {
      compilerPromise = null;
      throw new Error(`Не удалось загрузить компилятор mpy-cross (нужен интернет): ${error.message}`);
    });
  }
  const mod = await compilerPromise;
  const compileFn = mod.compile ?? mod.default?.compile;
  if (!compileFn) throw new Error('Компилятор mpy-cross загрузился без функции compile.');
  const result = await compileFn('main.py', code, undefined, `${MPY_CROSS}/build/mpy-cross-v6.wasm`);
  if (result.status !== 0 || !result.mpy) {
    throw new Error(`Ошибка в программе:\n${(result.err ?? []).join('\n') || 'mpy-cross не смог её скомпилировать'}`);
  }
  return result.mpy;
}

function concat(parts) {
  const size = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  parts.forEach((p) => {
    out.set(p, offset);
    offset += p.length;
  });
  return out;
}

const u32 = (n) => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n, true);
  return b;
};

/** Команда: байт типа и параметры (little-endian). */
const command = (type, ...params) => concat([Uint8Array.of(type), ...params]);

/**
 * Подключение к хабу. Колбэки: onOutput(текст из print), onStatus({ running }), onDisconnect().
 */
export class PybricksHub {
  constructor({ onOutput, onStatus, onDisconnect } = {}) {
    this.onOutput = onOutput;
    this.onStatus = onStatus;
    this.onDisconnect = onDisconnect;
    this.decoder = new TextDecoder();
  }

  get name() {
    return this.device?.name ?? 'хаб';
  }

  async connect() {
    if (!bluetoothSupported()) throw new Error('Этот браузер не умеет Bluetooth. Нужен Chrome или Edge на компьютере.');
    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [SERVICE] }],
      optionalServices: [SERVICE, DEVICE_INFO],
    });
    this.device.addEventListener('gattserverdisconnected', () => this.onDisconnect?.());
    const server = await this.device.gatt.connect();

    this.profile = '1.2.0';
    try {
      const info = await server.getPrimaryService(DEVICE_INFO);
      const rev = await info.getCharacteristic(SOFTWARE_REVISION);
      this.profile = new TextDecoder().decode(await rev.readValue());
    } catch {
      /* старые прошивки не сообщают версию — считаем 1.2.0 */
    }

    const service = await server.getPrimaryService(SERVICE);
    this.control = await service.getCharacteristic(CONTROL);
    try {
      const caps = await (await service.getCharacteristic(CAPABILITIES)).readValue();
      this.maxWrite = caps.getUint16(0, true);
      this.flags = caps.getUint32(2, true);
      this.maxProgram = caps.getUint32(6, true);
    } catch {
      throw new Error('Прошивка Pybricks слишком старая. Обновите её на code.pybricks.com.');
    }

    this.control.addEventListener('characteristicvaluechanged', (e) => this.handleEvent(e.target.value));
    await this.control.startNotifications();
  }

  handleEvent(view) {
    const type = view.getUint8(0);
    if (type === EVT_STATUS && view.byteLength >= 5) {
      this.onStatus?.({ running: Boolean(view.getUint32(1, true) & STATUS_RUNNING) });
    } else if (type === EVT_STDOUT) {
      this.onOutput?.(this.decoder.decode(new Uint8Array(view.buffer, view.byteOffset + 1, view.byteLength - 1), { stream: true }));
    }
  }

  write(message) {
    return this.control.writeValueWithResponse(message);
  }

  /** Компилирует, загружает и запускает программу. onProgress(0…1). */
  async upload(code, onProgress) {
    if (!this.control) throw new Error('Хаб не подключён.');
    const mpy = await compile(code);
    const multi = Boolean(this.flags & FLAG_MULTI_MPY6);
    // С профиля 1.5.0 главный модуль называется по имени файла, раньше — __main__
    const moduleName = atLeast(this.profile, '1.5.0') ? 'main' : '__main__';
    const program = multi
      ? concat([u32(mpy.length), new TextEncoder().encode(`${moduleName}\0`), mpy])
      : mpy;
    if (this.maxProgram && program.length > this.maxProgram) {
      throw new Error(`Программа ${program.length} байт не помещается в хаб (максимум ${this.maxProgram}).`);
    }

    await this.stop();
    await this.write(command(CMD_META, u32(0)));
    const chunk = Math.max(16, (this.maxWrite || 20) - 5);
    for (let offset = 0; offset < program.length; offset += chunk) {
      await this.write(command(CMD_RAM, u32(offset), program.slice(offset, offset + chunk)));
      onProgress?.(Math.min(1, (offset + chunk) / program.length));
    }
    await this.write(command(CMD_META, u32(program.length)));
    await this.start();
  }

  async start() {
    // С профиля 1.4.0 команда старта принимает номер слота
    await this.write(atLeast(this.profile, '1.4.0') ? command(CMD_START, Uint8Array.of(0)) : command(CMD_START));
  }

  async stop() {
    try {
      await this.write(command(CMD_STOP));
    } catch {
      /* программа уже остановлена */
    }
  }

  disconnect() {
    this.device?.gatt?.disconnect();
  }
}
