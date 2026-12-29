"""Los iconos de la barra y de la partida."""
import math, os, random
from taller import *

ICONS = {}
icon = lambda f: ICONS.setdefault(f.__name__, f)


def die(turn=(0, 0, 0)):
    """El dado del juego: resina blanca, cantos redondos y los puntos hundidos y pintados."""
    d = box((2, 2, 2), china(), r=.3, seg=12); d.modifiers.remove(d.modifiers['liso'])
    s, face = .46, {}
    spots = {1: [(0, 0)], 2: [(-s, s), (s, -s)], 3: [(-s, s), (0, 0), (s, -s)], 4: [(-s, s), (s, s), (-s, -s), (s, -s)], 5: [(-s, s), (s, s), (-s, -s), (s, -s), (0, 0)], 6: [(-s, s), (-s, 0), (-s, -s), (s, s), (s, 0), (s, -s)]}
    axes = {1: ((0, 0, 1), (1, 0, 0), (0, 1, 0)), 6: ((0, 0, -1), (1, 0, 0), (0, 1, 0)), 2: ((0, -1, 0), (1, 0, 0), (0, 0, 1)), 5: ((0, 1, 0), (1, 0, 0), (0, 0, 1)), 3: ((1, 0, 0), (0, 1, 0), (0, 0, 1)), 4: ((-1, 0, 0), (0, 1, 0), (0, 0, 1))}
    red, dark = mat('#d9102f', .3, coat=.6), mat('#120d30', .25); cut = []
    for n, (up, x, y) in axes.items():
        for (a, b) in spots[n]:
            r = .36 if n == 1 else .215; deep = .13 if n == 1 else .1; R = (r * r + deep * deep) / (2 * deep); at = Vector(up) * (1 + R - deep) + Vector(x) * a + Vector(y) * b
            cut.append(ball(at, R, red if n == 1 else dark))
    bpy.ops.object.select_all(action='DESELECT')
    for c in cut: c.select_set(True)
    bpy.context.view_layer.objects.active = cut[0]; bpy.ops.object.join(); c = bpy.context.object; c.hide_render = True; c.hide_set(True)
    m = d.modifiers.new('puntos', 'BOOLEAN'); m.object = c; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'; m.use_self = True
    n = d.modifiers.new('liso', 'WEIGHTED_NORMAL'); n.weight = 100; n.keep_sharp = False
    c.parent = d; d.rotation_euler = turn
    return d


@icon
def dado():
    die((0, 0, math.radians(-47))); studio(33, 0, 15, 100, (0, 0, -.02))


STEPS = 12
def rolling(k):
    a = Vector((1, .12, .3)).normalized(); d = die(); d.rotation_mode = 'QUATERNION'
    d.rotation_quaternion = Matrix.Rotation(-TAU * k / STEPS, 4, a).to_quaternion() @ Euler((0, 0, math.radians(-47))).to_quaternion(); studio(33, 0, 15, 100, (0, 0, -.02))


for _k in range(STEPS): ICONS[f'rueda{_k:02d}'] = (lambda k: lambda: rolling(k))(_k)


def ruleta(spin=0.):
    """La de la partida: porcelana, losas de esmalte, clavijas y eje de oro."""
    tones = [CORAL, MANGO, GREEN, SKY] * 2; n = len(tones); q = 12
    lathe([(0, -.2), (0, -.2), (1.86, -.2), (1.86, -.2), (2.02, -.12), (2.1, .04), (2.08, .2), (1.98, .3), (1.86, .31), (1.78, .25), (1.76, .16), (1.76, .16), (0, .14)], [china()])
    for i, c in enumerate(tones):
        a0, a1 = TAU * (i + .055) / n + spin, TAU * (i + .945) / n + spin; arc = lambda r, k0, k1: [(r * math.cos(k0 + (k1 - k0) * j / q), r * math.sin(k0 + (k1 - k0) * j / q)) for j in range(q + 1)]
        g = .045; pts = arc(1.72, a0, a1) + arc(.78, a1 - g, a0 + g)
        p = plate([rounded_ring(pts, .1)], enamel(c), .2, .07, (0, 0, .2))
        b = TAU * i / n + spin; lathe([(.075, 0), (.05, .06), (.045, .2)], [gold()], 32).location = (1.83 * math.cos(b), 1.83 * math.sin(b), .27); ball((1.83 * math.cos(b), 1.83 * math.sin(b), .52), .085, gold())
    ring(1.75, .035, gold(), (0, 0, .235)); ring(.75, .045, gold(), (0, 0, .28))
    lathe([(.73, .12), (.73, .12), (.7, .26), (.42, .42), (.3, .5), (.3, .5), (0, .5)], [enamel(INDIGO)])
    lathe([(.34, .44), (.36, .52), (.28, .6), (.16, .7), (.12, .86), (.17, .96), (.24, 1.05), (.22, 1.17), (.12, 1.25), (.1, 1.33), (.155, 1.43), (.13, 1.54), (.05, 1.6), (0, 1.61)], [gold()])
    for k in range(4):
        a = TAU * k / 4 + .5 + spin; wire([(.12 * math.cos(a), .12 * math.sin(a), 1.08), (.4 * math.cos(a), .4 * math.sin(a), 1.12), (.66 * math.cos(a), .66 * math.sin(a), 1.08)], .042, gold()); ball((.7 * math.cos(a), .7 * math.sin(a), 1.08), .1, enamel(CORAL))
    # La aguja, delante.
    drop = lambda k: rounded([(0, .5 * k)] + [(.17 * k * math.sin(math.radians(a)), .17 * k * math.cos(math.radians(a))) for a in range(70, 292, 12)], [.03] + [0] * 19, 5)
    plate([drop(1.)], ink(), .26, .09, (0, -2.3, .34), grow=True); plate([drop(.72)], enamel(MANGO), .2, .05, (0, -2.3, .46), grow=True); ball((0, -2.3, .57), .065, ink())
    studio(56, 0, 22, 100, (0, -.1, .1))


# Media vuelta en doce pasos: los colores se repiten y el último enlaza con el primero.
ICONS['ruleta'] = ruleta
for _k in range(STEPS): ICONS[f'giro{_k:02d}'] = (lambda k: lambda: ruleta(-math.pi * k / STEPS))(_k)


def rounded_ring(pts, r):
    """Redondea solo las cuatro esquinas de un gajo."""
    k = len(pts) // 2; radii = [r if i in (0, k - 1, k, 2 * k - 1) else 0 for i in range(2 * k)]; out = []
    for i, p in enumerate(pts):
        if radii[i]: out += rounded([pts[i - 1], p, pts[(i + 1) % len(pts)]], [0, r, 0], 6)[7:14]
        else: out.append(p)
    return out


def pawn(color, at, s=1., lean=0., squash=0.):
    body = lathe([(0, -1.06), (0, -1.06), (.66, -1.06), (.66, -1.06), (.75, -1), (.78, -.88), (.74, -.76), (.62, -.66), (.5, -.5), (.38, -.26), (.31, -.02), (.29, .16), (.29, .26), (0, .26)], [enamel(color)])
    collar = lathe([(.25, .04), (.38, .04), (.45, .1), (.45, .16), (.38, .22), (.25, .22)], [gold()]); foot = lathe([(.7, -.72), (.785, -.76), (.8, -.8), (.785, -.84), (.7, -.86)], [gold()])
    head = ball((0, 0, .66), .55, enamel(color))
    e = join([body, collar, foot, head], at, (0, lean, 0), s)
    # Se aplasta contra la mesa, sin despegar el pie.
    e.scale = (s * (1 + squash * .55), s * (1 + squash * .55), s * (1 - squash)); e.location.z = at[2] - 1.06 * s * squash
    return e


def fichas(which):
    if 'b' in which: pawn(SKY, (.68, .55, .06), .93, .03)
    if 'a' in which: pawn(CORAL, (-.55, -.3, 0), 1, -.03)
    studio(16, 0, 17, 100, (.05, 0, .02))


ICONS['fichas'] = lambda: fichas('ab')

HOPS = 16
def hop(t):
    """Un saltito: se agacha, vuela y rebota. Devuelve altura y aplaste."""
    if t <= 0 or t >= 1: return 0., 0.
    if t < .2: return 0., .2 * math.sin(math.pi * t / .4)
    if t < .68: u = (t - .2) / .48; return .74 * 4 * u * (1 - u), .2 * (1 - 6 * u) if u < .16 else -.07 * math.sin(math.pi * u)
    u = (t - .68) / .32; return 0., .19 * math.exp(-3.4 * u) * math.cos(math.pi * 1.5 * u) * (1 - u)


def hopping(k):
    t = k / (HOPS - 1); (za, qa), (zb, qb) = hop(t / .74), hop((t - .26) / .74)
    pawn(SKY, (.68, .55, .06 + zb), .93, .03, qb); pawn(CORAL, (-.55, -.3, za), 1, -.03, qa); studio(16, 0, 17, 100, (.05, 0, .02))


for _k in range(HOPS): ICONS[f'salto{_k:02d}'] = (lambda k: lambda: hopping(k))(_k)


def globo(t=0.):
    """Un globo de esmalte con sus tres puntos de loza. Con `t`, habla: los puntos saltan uno detrás de otro."""
    out = []
    for i in range(120):
        a = math.radians(3 * i); n = 2.7; c, s = math.cos(a), math.sin(a); out.append((1.3 * math.copysign(abs(c) ** (2 / n), c), .16 + .98 * math.copysign(abs(s) ** (2 / n), s)))
    plate([out], enamel(GREEN), .8, .37, rot=(math.radians(90), 0, 0), res=16); wire([(-.5, 0, -.45), (-.72, 0, -.8), (-.98, -.02, -1.1), (-1.28, -.05, -1.3)], .36, enamel(GREEN), taper=[1, .95, .6, .16])
    for i, x in enumerate((-.62, 0, .62)):
        u = min(1, max(0, (t - .16 * i) / .56)); up = math.sin(math.pi * u) ** 1.4; ball((x, -.36 - .05 * up, .16 + .36 * up), .2 * (1 + .16 * up), china(), (1, .72, 1))
    # El globo se mece con cada palabra y vuelve a su sitio.
    e = join([o for o in bpy.data.objects if o.type in ('CURVE', 'MESH')], rot=(math.radians(-4), math.radians(-4 + 7 * math.sin(TAU * t) * (1 - t)), math.radians(-16))); studio(10, 0, 15, 100, (-.02, 0, -.06))
    e.scale = (1 + .05 * math.sin(math.pi * t) ** 2,) * 3


ICONS['globo'] = globo
for _k in range(HOPS): ICONS[f'charla{_k:02d}'] = (lambda k: lambda: globo(k / (HOPS - 1)))(_k)


@icon
def boleto():
    w, h, r = 1.42, .84, .26; edge = []
    for sx in (1, -1):
        cap = [(sx * w + r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for a in ([-90 - 15 * k for k in range(13)] if sx == 1 else [90 - 15 * k for k in range(13)])]
        c = rounded([(sx * 0, -sx * h), (sx * w, -sx * h), (sx * w, -sx * r)], [0, .2, 0], 8)[9:18]; d = rounded([(sx * w, sx * r), (sx * w, sx * h), (0, sx * h)], [0, .2, 0], 8)[9:18]
        edge += c + cap + d
    face = plate([edge], enamel(MANGO), .42, .13, rot=(math.radians(90), 0, 0)); st = plate([star(.56, .52, 5, .12)], enamel(CORAL), .3, .075, (-.35, -.21, 0), (math.radians(90), 0, 0))
    rim = plate(band(edge, .17, .06), mat('#ffe394', .3), .08, .016, (0, -.21, 0), (math.radians(90), 0, 0))
    dots = [ball((.72, -.21, -.5 + .25 * i), .062, ink(), (1, .5, 1)) for i in range(5)]
    join([face, st, rim, *dots], rot=(math.radians(-10), math.radians(-14), math.radians(-20))); studio(10, 0, 15, 100)


def chip(color, z, turn=0., at=(0, 0)):
    """Una ficha de casino: canto con dientes de loza, un hilo de oro y la estrella en relieve."""
    R, t, seg = 1.22, .2, 144
    pick = lambda a, v, p: 1 if (int(a * 16) % 2 == 0 and p[0] > .86) else 0
    o = lathe([(0, -t), (0, -t), (1.12, -t), (1.12, -t), (R, -t + .1), (R, -t + .1), (R, t - .1), (R, t - .1), (1.12, t), (1.12, t), (.86, t), (.86, t), (.82, t - .05), (.82, t - .05), (0, t - .05)], [enamel(color), china()], seg, pick)
    g = ring(.84, .035, gold(), (0, 0, t - .01)); s = plate([star(.55, .5, 5, .1)], leaf(), .16, .06, (0, 0, t - .01))
    return join([o, g, s], (*at, z), (0, 0, turn))


@icon
def apuesta():
    chip(SKY, -.62, .2, (.05, 0)); chip(CORAL, -.2, .75, (-.08, -.03)); chip(MANGO, .22, 1.5, (.06, .02)); studio(33, 0, 17, 100, (0, 0, -.1))


@icon
def bote():
    """El bote: una olla de esmalte con las monedas asomando."""
    lathe([(0, -1.02), (0, -1.02), (.72, -1.02), (.72, -1.02), (.95, -.94), (1.17, -.62), (1.22, -.22), (1.08, .2), (.92, .42), (.92, .42), (.8, .42), (.8, .42), (.8, .1), (0, .1)], [enamel(VIOLET)]); lathe([(.8, .36), (1.02, .34), (1.13, .42), (1.13, .54), (1.02, .62), (.86, .6), (.8, .5)], [mat('#a37cff', .3)]); ring(1.045, .035, gold(), (0, 0, .335))
    st = plate([star(.46, .5, 5, .09)], leaf(), .2, .07, (0, -1.17, -.3), (math.radians(97), 0, 0))
    random.seed(4); spots = [(-.42, -.3, .58, .5, -.35), (.36, -.38, .6, .55, .4), (.02, .12, .86, .75, .05), (-.55, .3, .62, .9, -.5), (.6, .22, .68, .8, .6), (0, -.5, .5, .3, .1), (-.12, .42, .74, 1.05, 0)]
    for x, y, z, tilt, side in spots:
        c = lathe([(0, -.07), (0, -.07), (.36, -.07), (.41, -.03), (.41, .03), (.36, .07), (.36, .07), (.31, .07), (.31, .07), (.29, .035), (.29, .035), (0, .035)], [gold()], 72); s = plate([star(.2, .5, 5, .04)], leaf(), .08, .025, (0, 0, .05)); join([c, s], (x, y, z), (tilt, side, 0))
    studio(24, 0, 17, 100, (0, 0, 0))


@icon
def trofeo():
    lathe([(0, -.42), (0, -.42), (.2, -.42), (.52, -.22), (.8, .14), (.92, .6), (.95, 1.06), (1.02, 1.12), (1.02, 1.2), (.94, 1.24), (.88, 1.18), (.84, 1.02), (.8, .6), (.62, .2), (0, 0)], [gold()])
    lathe([(.42, -1), (.4, -.94), (.24, -.82), (.13, -.68), (.13, -.6), (.22, -.55), (.22, -.48), (.13, -.44), (.13, -.36)], [gold()])
    lathe([(0, -1.42), (0, -1.42), (.72, -1.42), (.72, -1.42), (.78, -1.36), (.78, -1.3), (.68, -1.08), (.62, -1.0), (.62, -1.0), (0, -.98)], [ink()]); ring(.735, .035, gold(), (0, 0, -1.25))
    for s in (1, -1): wire([(s * .86, 0, .98), (s * 1.12, 0, 1.06), (s * 1.46, 0, .92), (s * 1.42, 0, .42), (s * 1.02, 0, .1), (s * .62, 0, -.06)], .085, gold(), taper=[.9, 1, 1.15, 1.1, .95, .8])
    plate([star(.42, .5, 5, .09)], enamel(CORAL), .2, .075, (0, -.93, .56), (math.radians(99), 0, 0)); studio(14, 0, 19, 100, (0, 0, -.08))


@icon
def diana():
    """El blanco, con el dardo en el centro."""
    R = [1.3, 1.06, .8, .54, .28]; parts = [lathe([(0, -.2), (0, -.2), (1.2, -.2), (1.2, -.2), (1.32, -.1), (1.34, .03), (1.28, .13), (1.16, .15), (1.12, .1), (1.12, .06), (1.12, .06), (0, .06)], [ink()])]
    for i, r in enumerate(R[1:]): parts.append(lathe([(0, .02), (0, .02), (r, .02), (r, .02), (r, .09 + .035 * i), (r - .05, .125 + .035 * i), (r - .05, .125 + .035 * i), (0, .125 + .035 * i)], [china() if i % 2 == 0 else enamel(CORAL)]))
    parts.append(ring(1.1, .03, gold(), (0, 0, .11)))
    d = [lathe([(0, 0), (.028, .1), (.04, .36), (.04, .36), (.085, .4), (.1, .62), (.085, .9), (.05, .96), (.05, .96), (.045, 1.45), (0, 1.47)], [gold()], 48)]
    for k in range(3): d.append(plate([rounded([(0, 0), (.34, .16), (.34, .56), (0, .44)], [0, .08, .1, 0], 6)], enamel(MANGO), .07, .025, (0, 0, 1), (math.radians(90), 0, TAU * k / 3 + .4)))
    parts.append(join(d, (0, 0, .2), (math.radians(44), math.radians(38), 0), 1.35))
    join(parts, rot=(math.radians(66), 0, math.radians(-14))); studio(14, 0, 17, 100, (.08, 0, .06))


def dial(color, share, marks=12, hands=True):
    """Una esfera de reloj, tumbada hacia +z: caja de oro, loza y el trozo de tiempo en esmalte."""
    parts = [lathe([(0, -.24), (0, -.24), (1.12, -.24), (1.12, -.24), (1.26, -.14), (1.3, .02), (1.24, .15), (1.12, .18), (1.04, .13), (1.02, .05), (1.02, .05), (0, .05)], [gold(), china()], pick=lambda a, v, p: 1 if v > .82 else 0)]
    if share:
        n = max(8, int(64 * share)); arc = [(.94 * math.sin(TAU * share * i / n), .94 * math.cos(TAU * share * i / n)) for i in range(n + 1)]
        parts.append(plate([circle(.94) if share >= 1 else [(0, 0)] + arc], enamel(color), .1, .025, (0, 0, .06)))
    for i in range(marks):
        a = TAU * i / marks; big = i % 3 == 0; parts.append(box((.075 if big else .045, .19 if big else .1, .05), ink(), (.86 * math.sin(a), .86 * math.cos(a), .12), (0, 0, -a), .012, 3))
    if hands:
        a = TAU * share; w = lambda ang, l, t: box((t, l, .07), ink(), (math.sin(ang) * (l / 2 - .08), math.cos(ang) * (l / 2 - .08), .2), (0, 0, -ang), .03, 5)
        parts += [w(0, .84, .12), w(a, .68, .14)] if share < 1 else [w(0, .84, .14)]
        parts += [lathe([(.17, .1), (.17, .23), (.12, .3), (0, .31)], [gold()], 48)]
    return parts


def reloj(color, share):
    join(dial(color, share), rot=(math.radians(74), 0, 0)); studio(12, -8, 17, 100, (0, 0, 0))


for _m, _c in ((15, SKY), (30, GREEN), (45, VIOLET), (60, CORAL)): ICONS[f'rato{_m}'] = (lambda c, k: lambda: reloj(c, k))(_c, _m / 60)


@icon
def crono():
    p = dial(MANGO, .21, 12, False)
    p += [box((.13, .8, .08), enamel(CORAL), (math.sin(TAU * .21) * .3, math.cos(TAU * .21) * .3, .2), (0, 0, -TAU * .21), .035, 5), lathe([(.19, .1), (.19, .23), (.13, .3), (0, .31)], [ink()], 48)]
    top = [lathe([(.14, 1.2), (.14, 1.42)], [gold()], 48), lathe([(0, 1.38), (0, 1.38), (.27, 1.38), (.27, 1.38), (.31, 1.43), (.31, 1.6), (.26, 1.68), (0, 1.69)], [enamel(CORAL)], 64)]
    crown = join(top, (0, 0, -.03), (math.radians(-90), 0, 0)); small = join([lathe([(.1, 1.2), (.1, 1.4)], [gold()], 32), lathe([(0, 1.36), (0, 1.36), (.17, 1.36), (.2, 1.4), (.2, 1.52), (.16, 1.57), (0, 1.58)], [ink()], 48)], (0, 0, -.03), (math.radians(-90), 0, math.radians(-40)))
    join(p + [crown, small], rot=(math.radians(74), 0, math.radians(0)), at=(0, 0, -.14)); studio(12, -8, 18, 100, (0, 0, 0))


@icon
def podio():
    for x, h, c, y in ((-1.02, 1.0, SKY, 0), (0, 1.62, MANGO, 0), (1.02, .7, CORAL, 0)):
        box((1.0, 1.05, h), enamel(c), (x, y, -1.05 + h / 2), r=.11); box((1.06, 1.11, .15), china(), (x, y, -1.05 + h), r=.06)
    plate([star(.32, .5, 5, .06)], china(), .16, .055, (0, -.52, .02), (math.radians(90), 0, 0))
    ball((0, 0, 1.08), .34, gold()); lathe([(.3, .6), (.22, .66), (.13, .74), (.12, .82)], [gold()]); studio(17, -14, 18, 100, (0, 0, .1))


def smooth_loop(p, n):
    out = []; k = len(p)
    for i in range(k):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % k], p[(i + 2) % k]
        for j in range(n):
            t = j / n; f = lambda q: .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3); out.append((f(0), f(1)))
    return out


def mask(m, thick=.3, at=(0, 0, 0), rim=True):
    """El antifaz, con el filo de oro."""
    top = [(-1.34, .36), (-1.0, .56), (-.6, .54), (-.24, .38), (0, .3), (.24, .38), (.6, .54), (1.0, .56), (1.34, .36)]; low = [(1.38, 0), (1.2, -.42), (.84, -.62), (.46, -.52), (.2, -.24), (0, -.14), (-.2, -.24), (-.46, -.52), (-.84, -.62), (-1.2, -.42), (-1.38, 0)]
    out = smooth_loop(top + low, 10); eye = lambda s, k=1.: [(s * .66 + k * .34 * math.cos(TAU * i / 40), .03 + k * (.19 * math.sin(TAU * i / 40) + s * .08 * math.cos(TAU * i / 40))) for i in range(40)]
    parts = [plate([out, eye(-1)[::-1], eye(1)[::-1]], m, thick, .075, at, (math.radians(90), 0, 0), 10)]
    if rim: parts += [wire([(x + at[0], at[1] - thick / 2 + .02, y + at[2]) for x, y in l[::2]], .035, gold(), True) for l in ([(x * .95, y * .9) for x, y in out], eye(-1, 1.2), eye(1, 1.2))]
    return parts


@icon
def antifaz():
    join(mask(enamel(VIOLET)), rot=(math.radians(-6), math.radians(-6), math.radians(-14))); studio(12, 0, 15, 100, (0, 0, -.02))


@icon
def antifaz_claro():
    """El de las losas: sobre violeta, el violeta no se ve."""
    join(mask(pearl()), rot=(math.radians(-6), math.radians(-6), math.radians(-10))); studio(12, 0, 15, 100, (0, 0, -.02))


@icon
def robo():
    """La casilla del robo, como en el tablero: losa violeta y el antifaz de loza."""
    s = 1.18; q = rounded([(-s, -s), (s, -s), (s, s), (-s, s)], .42, 14); up = (math.radians(90), 0, 0)
    base = [plate([q], china(), .5, .12, (0, .12, 0), up), plate([[(x * .9, y * .9) for x, y in q]], enamel(VIOLET), .4, .1, (0, -.06, 0), up)]
    join(base + [join(mask(china(), .22, rim=False), (0, -.3, .02), (0, 0, 0), .66)], rot=(math.radians(-12), 0, math.radians(-18))); studio(10, 0, 16, 100)

