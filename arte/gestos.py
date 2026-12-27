"""Las seis caras de los gestos del cuadrado, cada una de su color, y las tijeras de «¡Corto!»."""
from cuadrado import *

R = 1.2


def spot(x, z, out=0.):
    """El punto de la cara que se ve en (x, z), y el giro para que algo plano se le pegue."""
    y = -math.sqrt(max(0, R * R - x * x - z * z)); n = Vector((x, y, z)).normalized(); a = math.acos(max(-1, min(1, n.z)))
    return tuple(n * (R + out)), (a, 0, math.atan2(n.x, -n.y))


def line(pts, r=.075, m=None, out=.0):
    """Un trazo gordo sobre la cara, con las puntas redondas."""
    p = [spot(x, z, out)[0] for x, z in smooth_loop_open(pts)]; m = m or ink()
    return [wire(p, r, m), ball(p[0], r, m), ball(p[-1], r, m)]


def smooth_loop_open(pts, n=8):
    """Una curva suave que pasa por los puntos."""
    q = [pts[0], *pts, pts[-1]]; out = []
    for i in range(1, len(q) - 2):
        p0, p1, p2, p3 = q[i - 1:i + 3]
        for k in range(n):
            t = k / n; out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    return out + [pts[-1]]


def eye(x, z, k=1.):
    p, _ = spot(x, z, .0); g, _ = spot(x - .05 * k, z + .09 * k, .1 * k)
    return [ball(p, .19 * k, ink(), (.82, .55, 1.2)), ball(g, .055 * k, mat('#ffffff', .2, name='brillo'))]


def shut(x, z, w=.24, h=.13):
    """Un ojo cerrado y contento; con `h` negativo, apretado."""
    return line([(x - w, z), (x - w * .55, z + h * .8), (x, z + h), (x + w * .55, z + h * .8), (x + w, z)], .07)


def brow(x, z, tilt=0., w=.25): return line([(x - w, z - tilt), (x - w * .5, z + .065 - tilt * .5), (x, z + .09), (x + w * .5, z + .065 + tilt * .5), (x + w, z + tilt)], .068)


def patch(loop, x, z, m, thick=.1, out=.0, extra=()):
    at, rot = spot(x, z, out); return [plate([loop, *extra], m, thick, .035, at, rot)]


def oval(a, b): return circle(1, 0, 0, 72, a, b)


def cheeks(m): return [ball(spot(s * .74, -.24, -.045)[0], .17, m, (1.1, .5, .72)) for s in (-1, 1)]


def head(color): return [ball((0, 0, 0), R, mat(color, .3, 0, 1., .12, name='cara'))]


def pose(parts, yaw=-7, pitch=-5, roll=0): join(parts, (0, 0, 0), (math.radians(pitch), math.radians(roll), math.radians(yaw))); studio(7, 0, 17, 100, (0, 0, .02))


MOUTH, TONGUE = '#5b0f2e', '#ff5d78'


@icon
def guino():
    pose(head(MANGO) + cheeks(mat('#ff9a1f', .4)) + eye(-.42, .16, 1.12) + line([(.2, .1), (.44, .2), (.7, .1)], .078) + brow(-.42, .62, .05) + brow(.46, .5, -.06)
         + line([(-.36, -.42), (-.1, -.55), (.2, -.52), (.46, -.3)], .08)
         + [o for o in [plate([star(.3, .42, 4, .02)], gold(), .1, .035, (1.12, -.62, .86), (math.radians(90), 0, 0)), plate([star(.15, .42, 4, .01)], gold(), .07, .025, (1.36, -.5, .46), (math.radians(90), 0, 0))]], 4, -5, -5)


@icon
def cejas():
    white = china()
    eyes = [o for s in (-1, 1) for o in [ball(spot(s * .42, .08)[0], .3, white, (.9, .5, 1.1)), ball(spot(s * .4, .06, .115)[0], .155, ink(), (.9, .5, 1.08)), ball(spot(s * .4 - .05, .14, .19)[0], .045, mat('#ffffff', .2, name='brillo'))]]
    pose(head('#12bd68') + eyes + [x for s in (-1, 1) for x in line([(s * .43 - .3, .68), (s * .43 - .16, .8), (s * .43, .845), (s * .43 + .16, .8), (s * .43 + .3, .68)], .09, out=.05)] + line([(-.3, -.52), (0, -.6), (.3, -.52)], .078), -5, -9)


@icon
def lengua():
    grin = bez((-.52, 0), (-.5, .05), (.5, .05), (.52, 0)) + bez((.52, 0), (.48, -.52), (-.48, -.52), (-.52, 0))
    tongue = [(x, y) for x, y in rounded([(-.24, .1), (.24, .1), (.24, -.5), (-.24, -.5)], .22, 12)]
    at, rot = spot(.06, -.5, .1)
    pose(head(CORAL) + eye(-.42, .22, 1.08) + eye(.42, .22, 1.08) + patch(grin, 0, -.26, mat(MOUTH, .3), .08, .012)
         + [plate([tongue], mat(PINK, .3, 0, 1., .15, name='lengua'), .17, .075, at, (rot[0] - .2, 0, rot[2])), wire([spot(.06, z, .215)[0] for z in (-.36, -.46, -.56, -.66)], .02, mat('#d63a6b', .4))], -6, -4, 5)


@icon
def beso():
    lip = mat('#f8304c', .22); hearts = lambda x, y, z, k, a: join([plate([rounded(heart(k), .03 * k, 3)], lip, .14, .055, (0, 0, 0), (math.radians(90), 0, 0))], (x, y, z), (0, a, 0))
    pose(head(PINK) + cheeks(mat('#ff3f79', .4)) + shut(-.44, .14) + shut(.44, .14)
         + [ball(spot(0, -.36, .05)[0], .155, lip, (1.05, .8, .72)), ball(spot(0, -.54, .05)[0], .155, lip, (1.05, .8, .72))] + [hearts(1.12, -.72, .72, .3, .25), hearts(1.4, -.6, .24, .17, -.2)], 5, -4, -4)


@icon
def silbido():
    note = mat(MANGO, .28); z0 = .42
    song = [ball((1.02, -.72, z0), .15, note, (1.2, .8, .92)), bar_up((1.15, -.72, z0), .62, note), *[wire([(1.15, -.72, z0 + .62), (1.3, -.72, z0 + .5), (1.44, -.72, z0 + .36), (1.42, -.72, z0 + .16)], .06, note)]]
    pose(head(SKY) + eye(-.36, .2, 1.05) + eye(.42, .2, 1.05) + brow(-.36, .66, .02) + brow(.42, .66, -.02)
         + [ring(.17, .075, mat('#0f4fc0', .3), *spot(.1, -.46, .03)), ball(spot(.1, -.46, -.05)[0], .16, mat(MOUTH, .3), (1, .5, 1))] + song, 6, -5, -4)


def bar_up(p, h, m): return wire([p, (p[0], p[1], p[2] + h * .5), (p[0], p[1], p[2] + h)], .05, m)


@icon
def bostezo():
    zed = lambda x, z, k: text('Z', mat(WHITE, .3), k, (0, 0, 0), .16, .035)
    big = [join([zed(0, 0, .74)], (1.08, -.7, .86), (math.radians(90), math.radians(-10), 0)), join([zed(0, 0, .46)], (1.42, -.56, .4), (math.radians(90), math.radians(12), 0))]
    pose(head(VIOLET) + shut(-.46, .3, .26, -.12) + shut(.46, .3, .26, -.12) + brow(-.46, .68, .1) + brow(.46, .68, -.1)
         + patch(oval(.36, .47), 0, -.42, mat(MOUTH, .3), .1, .015) + patch(oval(.24, .19), 0, -.66, mat(TONGUE, .35), .1, .055) + big, 5, -3, -4)


@icon
def tijera():
    """Las tijeras, abiertas: las hojas de acero y los ojos esmaltados."""
    def half(s, c):
        blade = [(-.13, -.1), (.15, -.1), (.17, .5), (.1, 1.3), (-.02, 1.72), (-.13, 1.2)]; edge = [(-.115, .1), (-.03, .1), (-.03, 1.2), (-.04, 1.48), (-.115, 1.15)]
        flip = lambda l: [(x * s, y) for x, y in (l if s > 0 else l[::-1])]
        eye_ = [(math.cos(TAU * i / 60) * .4 + s * .34, math.sin(TAU * i / 60) * .5 - 1.02, 0) for i in range(60)]
        return [plate([rounded(flip(blade), .05, 5)], steel(), .13, .045), plate([rounded(flip(edge), .02, 3)], mat('#aab2e2', .3, 1., 0, name='oro de plata'), .16, .015), wire([(0, .02, 0), (s * .02, -.24, 0), (s * .12, -.56, 0)], .115, enamel(c)), wire(eye_, .115, enamel(c), closed=True)]
    a = join(half(1, CORAL), (0, 0, .09), (0, 0, math.radians(24)), 1.); b = join(half(-1, CORAL), (0, 0, -.09), (0, 0, math.radians(-24)), 1.)
    pin = plate([circle(.15)], gold(), .42, .05, (0, .02, 0))
    stand([join([a, b, pin], (0, .02, 0))], -14, -10, -24, .94); studio(10, 0, 17, 100)


@icon
def robot():
    """Quien ocupa un puesto vacío: cabeza de esmalte, pantalla oscura y antena."""
    front = lambda loops, m, t, r, y, z=0., x=0.: plate(loops, m, t, r, (x, y, z), (math.radians(90), 0, 0))
    box_ = lambda w, h, r: rounded([(-w, -h), (w, -h), (w, h), (-w, h)], r, 12)
    skin = mat('#dfe3ff', .3, 0, 1., .1, name='chapa'); blue = enamel(SKY); lamp = mat('#6bffd0', .25, 0, 0, 0, name='luz')
    body = [front([box_(1.22, .98, .42)], skin, 1.5, .24, 0), front([box_(.94, .62, .3)], ink(), .16, .07, -.76, -.02), front([box_(1.0, .68, .34), box_(.9, .58, .28)[::-1]], blue, .16, .05, -.79, -.02)]
    eyes = [o for s in (-1, 1) for o in [front([rounded([(-.13, -.21), (.13, -.21), (.13, .21), (-.13, .21)], .13, 10)], lamp, .1, .04, -.88, .1, s * .4)]]
    smile = [wire([(-.24, -.9, -.27), (-.12, -.91, -.36), (0, -.92, -.385), (.12, -.91, -.36), (.24, -.9, -.27)], .045, lamp)]
    ears = [plate([circle(.34)], enamel(CORAL), .3, .08, (s * 1.32, 0, -.02), (0, math.radians(90), 0)) for s in (-1, 1)]
    top = [wire([(0, 0, .9), (0, 0, 1.2), (0, 0, 1.45)], .07, steel()), ball((0, 0, 1.58), .22, enamel(MANGO)), plate([circle(.26)], blue, .14, .05, (0, 0, 1.02))]
    pose([*body, *eyes, *smile, *ears, *top], -20, -7, -5)
