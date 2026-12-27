"""La portada del cuadrado: las cuatro cartas iguales, abiertas en abanico."""
from pareja import *

CORAL_, TINTA = '#f0394f', '#1b1540'


def bez(p0, p1, p2, p3, n=14): return [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for t in (i / n for i in range(n))]


def heart(k=1., flip=1):
    half = bez((0, -.95), (.35, -.55), (1., -.2), (1., .35)) + bez((1., .35), (1., .85), (.3, 1.05), (0, .5))
    return [(x * k, y * k * flip) for x, y in half + [(-x, y) for x, y in reversed(half[1:])]]


def stem(k): return [(x * k, y * k) for x, y in [(-.42, -1.02), (.42, -1.02), (.14, -.6), (.1, -.2), (-.1, -.2), (-.14, -.6)]]


def suit(s, k, z, x=0., y=0.):
    """Pica, corazón, trébol o diamante, un pelo por encima de la carta."""
    m = enamel(CORAL_ if s in 'hd' else TINTA); at = (x, y, z)
    if s == 'h': return [plate([rounded(heart(k), .03 * k, 3)], m, .06, .02, at=at)]
    if s == 'd': return [plate([rounded([(0, -1.1 * k), (.78 * k, 0), (0, 1.1 * k), (-.78 * k, 0)], .08 * k, 5)], m, .06, .02, at=at)]
    if s == 's': return [plate([rounded([(a, b + .12 * k) for a, b in heart(k * .95, -1)], .03 * k, 3)], m, .06, .02, at=at), plate([stem(k)], m, .06, .02, at=at)]
    return [plate([circle(.46 * k, a * k, b * k, 48)], m, .06, .02, at=at) for a, b in ((0, .52), (-.5, -.16), (.5, -.16))] + [plate([stem(k)], m, .06, .02, at=at), plate([circle(.3 * k, 0, 0, 32)], m, .06, .02, at=at)]


def card(s):
    w, h = .78, 1.12; body = plate([rounded([(-w, -h), (w, -h), (w, h), (-w, h)], .17, 10)], china(), .09, .035)
    a, b = w - .09, h - .09
    line = wire([(x, y, .058) for x, y in rounded([(-a, -b), (a, -b), (a, b), (-a, b)], .1, 8)], .013, gold(), closed=True)
    return [body, line, *suit(s, .5, .07, .1, -.24), *suit(s, .2, .07, -.47, .34), text('A', enamel(CORAL_ if s in 'hd' else TINTA), .62, (-.47, .76, .07), .05, .008)]


@icon
def cuadrado():
    hand = []
    for i, s in enumerate('scdh'):
        a = math.radians(20 * (1.5 - i)); r = 2.1
        hand.append(join(card(s), (-math.sin(a) * r, math.cos(a) * r - 1.95, .13 * i), (0, 0, a)))
    stand(hand, yaw=-15, pitch=-10, roll=7, scale=1.12)
    studio(9, 0, 17, 100, (0, 0, .02))
