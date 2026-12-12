# Модуль motor_pair SPIKE App 3: левый мотор зеркальный, + = вперёд
import _hub
import _sched
from hub import _p
from motor import BRAKE, _stop

PAIR_1 = 0
PAIR_2 = 1
PAIR_3 = 2
_pairs = {}


def pair(pair, left_motor, right_motor):
    _pairs[pair] = (_p(left_motor), _p(right_motor))
    for p in _pairs[pair]:
        _hub.motor_new(p)


def unpair(pair):
    _pairs.pop(pair, None)


def _ports(pair):
    if pair not in _pairs:
        raise RuntimeError("motor_pair: пара не создана, вызовите motor_pair.pair()")
    return _pairs[pair]


def _speeds(steering, velocity):
    steering = max(-100, min(100, steering))
    if steering >= 0:
        return velocity, velocity * (1 - steering / 50)
    return velocity * (1 + steering / 50), velocity


def move(pair, steering, *, velocity=360, acceleration=1000):
    left, right = _speeds(steering, velocity)
    move_tank(pair, left, right)


def move_tank(pair, left_velocity, right_velocity, *, acceleration=1000):
    l, r = _ports(pair)
    _hub.motor_run(l, -left_velocity)
    _hub.motor_run(r, right_velocity)


def stop(pair, *, stop=BRAKE):
    for p in _ports(pair):
        _hub.motor_stop(p, _stop(stop))


def move_tank_for_degrees(pair, degrees, left_velocity, right_velocity, *, stop=BRAKE, acceleration=1000, deceleration=1000):
    l, r = _ports(pair)
    fast = max(abs(left_velocity), abs(right_velocity), 1)
    dl = degrees * left_velocity / fast
    dr = degrees * right_velocity / fast
    return _sched.Op(_hub.pair_degrees(l, r, -dl, dr, abs(left_velocity), abs(right_velocity), _stop(stop)))


def move_for_degrees(pair, degrees, steering, *, velocity=360, stop=BRAKE, acceleration=1000, deceleration=1000):
    left, right = _speeds(steering, velocity)
    return move_tank_for_degrees(pair, degrees, left, right, stop=stop)


def move_for_time(pair, duration, steering, *, velocity=360, stop=BRAKE, acceleration=1000, deceleration=1000):
    left, right = _speeds(steering, velocity)
    return move_tank_for_time(pair, left, right, duration, stop=stop)


def move_tank_for_time(pair, left_velocity, right_velocity, duration, *, stop=BRAKE, acceleration=1000, deceleration=1000):
    l, r = _ports(pair)
    a = _hub.motor_run_time(l, -left_velocity, duration, _stop(stop))
    b = _hub.motor_run_time(r, right_velocity, duration, _stop(stop))
    return _Both(a, b)


class _Both:
    def __init__(self, a, b):
        self.a, self.b = a, b

    def __iter__(self):
        while not (_hub.done(self.a) and _hub.done(self.b)):
            yield None
