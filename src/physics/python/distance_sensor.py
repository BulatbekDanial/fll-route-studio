# Модуль distance_sensor SPIKE App 3: мм, -1 — ничего не видно
import _hub
from hub import _p


def distance(port):
    d = _hub.distance(_p(port))
    return -1 if d is None or d > 2000 else d


def show(port, pixels):
    _hub.tick()


def clear(port):
    _hub.tick()


def set_pixel(port, x, y, intensity):
    _hub.tick()


def get_pixel(port, x, y):
    return 0
