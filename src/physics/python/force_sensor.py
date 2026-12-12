# Модуль force_sensor SPIKE App 3
import _hub


def force(port):
    _hub.tick()
    return 0


def pressed(port):
    _hub.tick()
    return False


def raw(port):
    return 0
