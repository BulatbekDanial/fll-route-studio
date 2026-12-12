# Модуль color_sensor SPIKE App 3
import _hub
import _color
from hub import _p

_CODES = {"black": 0, "magenta": 1, "blue": 3, "azure": 4, "green": 6, "yellow": 7, "orange": 8, "red": 9, "white": 10, "none": -1}


def reflection(port):
    return _hub.color_reflection(_p(port))


def color(port):
    r, g, b = _hub.color_rgb(_p(port))
    return _CODES[_color.name(r, g, b)]


def rgbi(port):
    r, g, b = _hub.color_rgb(_p(port))
    k = 1024 / 255
    return (int(r * k), int(g * k), int(b * k), int((r + g + b) / 3 * k))
