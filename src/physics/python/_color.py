# Цвет мата под датчиком: RGB 0…255 → HSV и ближайший цвет LEGO.


def hsv(r, g, b):
    r, g, b = r / 255, g / 255, b / 255
    mx, mn = max(r, g, b), min(r, g, b)
    d = mx - mn
    if d == 0:
        h = 0
    elif mx == r:
        h = (60 * ((g - b) / d)) % 360
    elif mx == g:
        h = 60 * ((b - r) / d) + 120
    else:
        h = 60 * ((r - g) / d) + 240
    s = 0 if mx == 0 else d / mx
    return int(h), int(s * 100), int(mx * 100)


def name(r, g, b):
    h, s, v = hsv(r, g, b)
    if v < 22:
        return "black"
    if s < 22:
        return "white" if v > 60 else "none"
    if h < 15 or h >= 340:
        return "red"
    if h < 40:
        return "orange"
    if h < 70:
        return "yellow"
    if h < 165:
        return "green"
    if h < 200:
        return "azure"
    if h < 260:
        return "blue"
    return "magenta"
