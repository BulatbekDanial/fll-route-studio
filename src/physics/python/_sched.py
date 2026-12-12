# Время и ожидание для эмуляции хаба. ASYNC — программа идёт внутри run_task / runloop.run:
# тогда команды не блокируют, а возвращают то, что можно ждать через await.
import _hub

ASYNC = [False]
HALF_STEP = 1000 / 240 / 2


class Op:
    """Команда хаба, которую можно ждать: await op."""

    def __init__(self, op_id):
        self.op_id = op_id

    def __iter__(self):
        while not _hub.done(self.op_id):
            yield None

    def done(self):
        return _hub.done(self.op_id)


class Sleep:
    def __init__(self, ms):
        self.end = _hub.now() + ms

    def __iter__(self):
        while _hub.now() + HALF_STEP < self.end:
            yield None


class Until:
    def __init__(self, fn, timeout=0):
        self.fn = fn
        self.timeout = timeout
        self.start = _hub.now()

    def __iter__(self):
        while not self.fn():
            if self.timeout and _hub.now() - self.start >= self.timeout:
                return
            yield None


def block(op_id, wait=True):
    """Синхронная программа ждёт сразу (wait=True); в async команда возвращается для await."""
    if ASYNC[0]:
        return Op(op_id)
    if wait:
        _hub.wait_done(op_id)
    return None


def as_task(x):
    return x if hasattr(x, "send") else iter(x)


def run(*coros):
    """Задачи по очереди; когда все ждут — шаг физики."""
    ASYNC[0] = True
    tasks = [as_task(c) for c in coros]
    try:
        while tasks:
            for t in list(tasks):
                try:
                    t.send(None)
                except StopIteration:
                    tasks.remove(t)
            if tasks:
                _hub.step()
    finally:
        ASYNC[0] = False


class Multi:
    """await multitask(a, b): задачи параллельно; race=True — до первой закончившейся."""

    def __init__(self, coros, race=False):
        self.tasks = [as_task(c) for c in coros]
        self.race = race

    def __iter__(self):
        results = [None] * len(self.tasks)
        pending = list(range(len(self.tasks)))
        while pending:
            for i in list(pending):
                try:
                    self.tasks[i].send(None)
                except StopIteration as e:
                    pending.remove(i)
                    results[i] = e.value if e.args else None
                    if self.race:
                        return results
            if pending:
                yield None
        return results
