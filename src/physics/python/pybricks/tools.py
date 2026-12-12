# pybricks.tools: время симулятора, а не настоящее
import _hub
import _sched


def wait(time):
    if _sched.ASYNC[0]:
        return _sched.Sleep(time)
    _hub.wait(time)


class StopWatch:
    def __init__(self):
        self._t0 = _hub.now()
        self._paused = None

    def time(self):
        now = self._paused if self._paused is not None else _hub.now()
        return int(now - self._t0)

    def pause(self):
        if self._paused is None:
            self._paused = _hub.now()

    def resume(self):
        if self._paused is not None:
            self._t0 += _hub.now() - self._paused
            self._paused = None

    def reset(self):
        self._t0 = _hub.now()
        if self._paused is not None:
            self._paused = self._t0


def multitask(*coroutines, race=False):
    return _sched.Multi(coroutines, race)


def run_task(coroutine):
    _sched.run(coroutine)


def hub_menu(*symbols):
    return symbols[0] if symbols else None


def read_input_byte():
    return None


class Matrix:
    def __init__(self, rows):
        self.rows = rows


def vector(*args):
    return args


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
