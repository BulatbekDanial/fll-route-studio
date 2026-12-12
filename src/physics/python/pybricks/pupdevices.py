# pybricks.pupdevices: моторы и датчики симулятора
import _hub
import _sched
import _color
from pybricks.parameters import Color, Direction, Stop, NAMED


def _ratio(gears):
    if not gears:
        return 1
    trains = gears if isinstance(gears[0], (list, tuple)) else [gears]
    r = 1
    for t in trains:
        r *= t[-1] / t[0]
    return r


class _Control:
    def limits(self, *args, **kwargs):
        return (1000, 2000, 100)

    def pid(self, *args, **kwargs):
        return (0, 0, 0, 0, 0)

    def target_tolerances(self, *args, **kwargs):
        return (5, 2)

    def stall_tolerances(self, *args, **kwargs):
        return (20, 200)

    def scale(self):
        return 1


class Motor:
    def __init__(self, port, positive_direction=Direction.CLOCKWISE, gears=None, reset_angle=True, profile=None):
        self.port = port
        self.dir = positive_direction
        self.ratio = _ratio(gears)
        self.control = _Control()
        _hub.motor_new(port)
        if reset_angle:
            _hub.motor_reset(port, 0)

    def _raw(self, user):
        return user * self.dir * self.ratio

    def angle(self):
        return int(_hub.motor_angle(self.port) * self.dir / self.ratio)

    def speed(self, window=100):
        return int(_hub.motor_speed(self.port) * self.dir / self.ratio)

    def load(self):
        return 0

    def reset_angle(self, angle=None):
        _hub.motor_reset(self.port, self._raw(angle or 0))

    def run(self, speed):
        _hub.motor_run(self.port, self._raw(speed))

    def dc(self, duty):
        _hub.motor_dc(self.port, duty * self.dir)

    def stop(self):
        _hub.motor_stop(self.port, "coast")

    def brake(self):
        _hub.motor_stop(self.port, "brake")

    def hold(self):
        _hub.motor_stop(self.port, "hold")

    def run_angle(self, speed, rotation_angle, then=Stop.HOLD, wait=True):
        sign = 1 if speed >= 0 else -1
        target = _hub.motor_angle(self.port) + self._raw(rotation_angle * sign)
        return _sched.block(_hub.motor_run_target(self.port, abs(self._raw(speed)), target, then), wait)

    def run_target(self, speed, target_angle, then=Stop.HOLD, wait=True):
        return _sched.block(_hub.motor_run_target(self.port, abs(self._raw(speed)), self._raw(target_angle), then), wait)

    def run_time(self, speed, time, then=Stop.HOLD, wait=True):
        return _sched.block(_hub.motor_run_time(self.port, self._raw(speed), time, then), wait)

    def run_until_stalled(self, speed, then=Stop.COAST, duty_limit=None):
        op = _hub.motor_run_until_stalled(self.port, self._raw(speed), then, duty_limit or 100)
        if _sched.ASYNC[0]:
            return _sched.Op(op)
        _hub.wait_done(op)
        return self.angle()

    def track_target(self, target_angle):
        _hub.motor_run_target(self.port, 1000, self._raw(target_angle), "hold")

    def done(self):
        return _hub.motor_done(self.port)

    def stalled(self):
        return _hub.motor_stalled(self.port)

    def settings(self, *args, **kwargs):
        pass

    def close(self):
        pass

    def model(self):
        return None


class DCMotor:
    def __init__(self, port, positive_direction=Direction.CLOCKWISE):
        self.port = port
        self.dir = positive_direction
        _hub.motor_new(port)

    def dc(self, duty):
        _hub.motor_dc(self.port, duty * self.dir)

    def stop(self):
        _hub.motor_stop(self.port, "coast")

    def brake(self):
        _hub.motor_stop(self.port, "brake")

    def settings(self, *args, **kwargs):
        pass


class _Lights:
    def on(self, *brightness):
        _hub.tick()

    def off(self):
        _hub.tick()


class ColorSensor:
    def __init__(self, port):
        self.port = port
        self.lights = _Lights()
        self._colors = None

    def reflection(self):
        return _hub.color_reflection(self.port)

    def ambient(self):
        _hub.tick()
        return 3

    def hsv(self, surface=True):
        r, g, b = _hub.color_rgb(self.port)
        return Color(*_color.hsv(r, g, b))

    def color(self, surface=True):
        r, g, b = _hub.color_rgb(self.port)
        c = NAMED[_color.name(r, g, b)]
        if self._colors and c not in self._colors:
            return Color.NONE
        return c

    def detectable_colors(self, colors=None):
        if colors is None:
            return self._colors or list(NAMED.values())
        self._colors = list(colors)


class ColorDistanceSensor(ColorSensor):
    def distance(self):
        d = _hub.distance(self.port)
        return 100 if d is None else min(100, int(d / 2))


class UltrasonicSensor:
    def __init__(self, port):
        self.port = port
        self.lights = _Lights()

    def distance(self):
        d = _hub.distance(self.port)
        return 2000 if d is None else d

    def presence(self):
        _hub.tick()
        return False


class ForceSensor:
    def __init__(self, port):
        self.port = port

    def force(self):
        _hub.tick()
        return 0

    def distance(self):
        _hub.tick()
        return 0

    def pressed(self, force=3):
        _hub.tick()
        return False

    def touched(self):
        _hub.tick()
        return False
