# Модуль runloop SPIKE App 3
import _sched


def run(*functions):
    _sched.run(*functions)


def sleep_ms(duration):
    return _sched.Sleep(duration)


def until(function, timeout=0):
    return _sched.Until(function, timeout)
