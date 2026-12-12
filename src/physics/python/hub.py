# Модуль hub SPIKE App 3 для симулятора. Рыскание motion_sensor растёт против часовой (налево).
import _hub
import _sched

_LETTERS = "ABCDEF"


def _p(port):
    return _LETTERS[port] if isinstance(port, int) else port


class _Port:
    A = 0
    B = 1
    C = 2
    D = 3
    E = 4
    F = 5


port = _Port()


class _Motion:
    TOP = 0
    FRONT = 1
    RIGHT = 2
    BOTTOM = 3
    BACK = 4
    LEFT = 5
    TAPPED = 0
    DOUBLE_TAPPED = 1
    SHAKEN = 2
    FALLING = 3
    UNKNOWN = -1

    def tilt_angles(self):
        return (int(round(_hub.yaw10())), 0, 0)

    def reset_yaw(self, angle=0):
        _hub.yaw_reset(angle)

    def angular_velocity(self, raw=False):
        return (0, 0, int(-_hub.imu_rate() * 10))

    def acceleration(self, raw=False):
        _hub.tick()
        return (0, 0, 1000)

    def stable(self):
        return abs(_hub.imu_rate()) < 1

    def up_face(self):
        _hub.tick()
        return 0

    def gesture(self):
        _hub.tick()
        return -1

    def set_yaw_face(self, up):
        return True

    def get_yaw_face(self):
        return 0

    def reset_tap_count(self):
        pass

    def tap_count(self):
        return 0

    def quaternion(self):
        return (1, 0, 0, 0)


motion_sensor = _Motion()


class _LightMatrix:
    IMAGE_HAPPY = 1
    IMAGE_SAD = 2
    IMAGE_HEART = 3

    def show(self, pixels):
        _hub.tick()

    def show_image(self, image):
        _hub.tick()

    def write(self, text, intensity=100, time_per_character=500):
        _hub.display(str(text))
        return _sched.Sleep(len(str(text)) * time_per_character)

    def clear(self):
        _hub.display("")

    def set_pixel(self, x, y, intensity):
        _hub.tick()

    def get_pixel(self, x, y):
        return 0

    def set_orientation(self, top):
        return top

    def get_orientation(self):
        return 0


light_matrix = _LightMatrix()


class _Button:
    LEFT = 1
    RIGHT = 2

    def pressed(self, button):
        names = list(_hub.buttons())
        return 100 if ("left" if button == 1 else "right") in names else 0


button = _Button()


class _Light:
    POWER = 0
    CONNECT = 1

    def color(self, light, color):
        _hub.tick()


light = _Light()


class _Sound:
    ANY = -2
    DEFAULT = -1
    WAVEFORM_SINE = 1

    def beep(self, freq=440, duration=500, volume=100, **kwargs):
        return _sched.Sleep(duration)

    def stop(self):
        pass

    def volume(self, volume):
        pass


sound = _Sound()
speaker = sound


def temperature():
    return 250


def device_uuid():
    return "simulator"


def hardware_id():
    return "simulator"


def power_off():
    raise SystemExit
