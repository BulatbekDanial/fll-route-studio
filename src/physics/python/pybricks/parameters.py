# pybricks.parameters для симулятора


class Port:
    A = "A"
    B = "B"
    C = "C"
    D = "D"
    E = "E"
    F = "F"
    S1 = "1"
    S2 = "2"
    S3 = "3"
    S4 = "4"


class Direction:
    CLOCKWISE = 1
    COUNTERCLOCKWISE = -1


class Stop:
    COAST = "coast"
    COAST_SMART = "coast"
    BRAKE = "brake"
    HOLD = "hold"
    NONE = "none"


class Color:
    def __init__(self, h, s=100, v=100):
        self.h, self.s, self.v = h, s, v

    def __eq__(self, other):
        return isinstance(other, Color) and (self.h, self.s, self.v) == (other.h, other.s, other.v)

    def __hash__(self):
        return hash((self.h, self.s, self.v))

    def __repr__(self):
        for n in ("BLACK", "WHITE", "RED", "ORANGE", "YELLOW", "GREEN", "CYAN", "BLUE", "VIOLET", "MAGENTA", "NONE"):
            if getattr(Color, n) == self:
                return "Color." + n
        return "Color(h=%d, s=%d, v=%d)" % (self.h, self.s, self.v)

    def __mul__(self, k):
        return Color(self.h, self.s, int(self.v * k))


Color.BLACK = Color(0, 0, 10)
Color.GRAY = Color(0, 0, 50)
Color.WHITE = Color(0, 0, 100)
Color.RED = Color(0, 100, 100)
Color.ORANGE = Color(30, 100, 100)
Color.BROWN = Color(30, 100, 50)
Color.YELLOW = Color(60, 100, 100)
Color.GREEN = Color(120, 100, 100)
Color.CYAN = Color(180, 100, 100)
Color.BLUE = Color(240, 100, 100)
Color.VIOLET = Color(270, 100, 100)
Color.MAGENTA = Color(300, 100, 100)
Color.NONE = Color(0, 0, 0)
NAMED = {"black": Color.BLACK, "white": Color.WHITE, "red": Color.RED, "orange": Color.ORANGE, "yellow": Color.YELLOW,
         "green": Color.GREEN, "azure": Color.CYAN, "blue": Color.BLUE, "magenta": Color.MAGENTA, "none": Color.NONE}


class Button:
    LEFT = "left"
    RIGHT = "right"
    CENTER = "center"
    UP = "up"
    DOWN = "down"
    BLUETOOTH = "bluetooth"
    LEFT_PLUS = "left_plus"
    LEFT_MINUS = "left_minus"
    RIGHT_PLUS = "right_plus"
    RIGHT_MINUS = "right_minus"


class Side:
    TOP = "top"
    BOTTOM = "bottom"
    FRONT = "front"
    BACK = "back"
    LEFT = "left"
    RIGHT = "right"


class Axis:
    X = (1, 0, 0)
    Y = (0, 1, 0)
    Z = (0, 0, 1)


class _Icons:
    def __getattr__(self, name):
        return [[0] * 5 for _ in range(5)]


Icon = _Icons()
