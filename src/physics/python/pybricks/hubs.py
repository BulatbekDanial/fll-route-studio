# pybricks.hubs: хаб симулятора. Курс imu.heading() растёт по часовой стрелке, как на хабе.
import _hub
import _sched
from pybricks.parameters import Side


class _IMU:
    def ready(self):
        _hub.tick()
        return True

    def stationary(self):
        return abs(_hub.imu_rate()) < 1

    def heading(self):
        return _hub.imu_heading()

    def reset_heading(self, angle=0):
        _hub.imu_reset(angle)

    def angular_velocity(self, axis=None):
        w = _hub.imu_rate()
        return w if axis is not None else (0, 0, -w)

    def rotation(self, axis=None):
        return -_hub.imu_heading()

    def tilt(self):
        _hub.tick()
        return (0, 0)

    def acceleration(self, axis=None):
        _hub.tick()
        return 0 if axis is not None else (0, 0, 9810)

    def up(self):
        return Side.TOP

    def heading_correction(self, *args):
        pass

    def settings(self, *args, **kwargs):
        pass


class _Light:
    def on(self, color=None):
        _hub.tick()

    def off(self):
        _hub.tick()

    def blink(self, color=None, durations=None):
        _hub.tick()

    def animate(self, colors=None, interval=None):
        _hub.tick()


class _Display:
    def orientation(self, up):
        pass

    def off(self):
        _hub.display("")

    def pixel(self, row, column, brightness=100):
        _hub.tick()

    def icon(self, icon):
        _hub.tick()

    def image(self, matrix):
        _hub.tick()

    def number(self, number):
        _hub.display(str(number))

    def char(self, char):
        _hub.display(str(char))

    def text(self, text, on=500, off=50):
        _hub.display(str(text))
        ms = len(str(text)) * (on + off)
        if _sched.ASYNC[0]:
            return _sched.Sleep(ms)
        _hub.wait(ms)

    def animate(self, matrices, interval):
        _hub.tick()


class _Speaker:
    def volume(self, volume=None):
        return 100

    def beep(self, frequency=500, duration=100):
        if _sched.ASYNC[0]:
            return _sched.Sleep(max(0, duration))
        if duration > 0:
            _hub.wait(duration)

    def play_notes(self, notes, tempo=120):
        ms = len(notes) * 60000 / tempo / 4
        if _sched.ASYNC[0]:
            return _sched.Sleep(ms)
        _hub.wait(ms)


class _Buttons:
    def pressed(self):
        return set(_hub.buttons())


class _Battery:
    def voltage(self):
        return 8200

    def current(self):
        return 150


class _System:
    def name(self):
        return "Foxline Robot Studio"

    def set_stop_button(self, button):
        pass

    def shutdown(self):
        raise SystemExit

    def storage(self, offset, read=None, write=None):
        return bytes(read or 0)

    def reset_reason(self):
        return 0

    def info(self):
        return {}


class PrimeHub:
    def __init__(self, top_side=Side.TOP, front_side=Side.FRONT, broadcast_channel=None, observe_channels=[]):
        self.imu = _IMU()
        self.light = _Light()
        self.display = _Display()
        self.speaker = _Speaker()
        self.buttons = _Buttons()
        self.battery = _Battery()
        self.system = _System()
        self.charger = _Battery()


InventorHub = PrimeHub
EssentialHub = PrimeHub
TechnicHub = PrimeHub
CityHub = PrimeHub
MoveHub = PrimeHub
