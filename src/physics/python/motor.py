# Модуль motor SPIKE App 3: сырые углы, + = по часовой стрелке (если смотреть на вал)
import _hub
import _sched
from hub import _p

READY = 0
RUNNING = 1
STALLED = 2
CANCELED = 3
ERROR = 4
DISCONNECTED = 5
COAST = 0
BRAKE = 1
HOLD = 2
CONTINUE = 3
SMART_COAST = 4
SMART_BRAKE = 5
CLOCKWISE = 0
COUNTERCLOCKWISE = 1
SHORTEST_PATH = 2
LONGEST_PATH = 3

_STOPS = {COAST: "coast", BRAKE: "brake", HOLD: "hold", CONTINUE: "none", SMART_COAST: "coast", SMART_BRAKE: "brake"}
_zero = {}


def _stop(mode):
    return _STOPS.get(mode, "brake")


def _new(port):
    p = _p(port)
    _hub.motor_new(p)
    return p


def run(port, velocity, *, acceleration=1000):
    _hub.motor_run(_new(port), velocity)


def stop(port, *, stop=BRAKE):
    _hub.motor_stop(_new(port), _stop(stop))


def run_for_degrees(port, degrees, velocity, *, stop=BRAKE, acceleration=1000, deceleration=1000):
    p = _new(port)
    sign = 1 if velocity >= 0 else -1
    return _sched.Op(_hub.motor_run_target(p, abs(velocity), _hub.motor_angle(p) + degrees * sign, _stop(stop)))


def run_for_time(port, duration, velocity, *, stop=BRAKE, acceleration=1000, deceleration=1000):
    return _sched.Op(_hub.motor_run_time(_new(port), velocity, duration, _stop(stop)))


def run_to_relative_position(port, position, velocity, *, stop=BRAKE, acceleration=1000, deceleration=1000):
    p = _new(port)
    return _sched.Op(_hub.motor_run_target(p, abs(velocity), position + _zero.get(p, 0), _stop(stop)))


def run_to_absolute_position(port, position, velocity, *, direction=SHORTEST_PATH, stop=BRAKE, acceleration=1000, deceleration=1000):
    p = _new(port)
    now = _hub.motor_angle(p)
    delta = (position - now + 180) % 360 - 180
    if direction == CLOCKWISE and delta < 0:
        delta += 360
    elif direction == COUNTERCLOCKWISE and delta > 0:
        delta -= 360
    return _sched.Op(_hub.motor_run_target(p, abs(velocity), now + delta, _stop(stop)))


def relative_position(port):
    p = _new(port)
    return int(_hub.motor_angle(p) - _zero.get(p, 0))


def reset_relative_position(port, position):
    p = _new(port)
    _zero[p] = _hub.motor_angle(p) - position


def absolute_position(port):
    a = int(_hub.motor_angle(_new(port))) % 360
    return a - 360 if a >= 180 else a


def velocity(port):
    return int(_hub.motor_speed(_new(port)))


def set_duty_cycle(port, pwm):
    _hub.motor_dc(_new(port), pwm / 100)


def get_duty_cycle(port):
    return 0


def status(port):
    return READY if _hub.motor_done(_new(port)) else RUNNING
