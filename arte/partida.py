"""Lo que sale en la partida: los dibujos de «Ojo vivo», las medallas y los pedestales del podio."""
from casillas import *

BRONZE, WOOD, LEMON, LEAF = '#d9854a', '#8a5a34', '#ffd400', '#10a457'
bronze = lambda: mat('#e39a5f', .22, 1., 0., name='oro de bronce')
# Una hoja: ancha en el medio y en punta por los dos lados.
frond = lambda L=.5, w=.2: [(L * math.cos(a), w * math.sin(a) * (1 + .18 * math.cos(a))) for a in [TAU * i / 60 for i in range(60)]]


@icon
def manzana():
    skin = lathe([(0, -.74), (.16, -.86), (.4, -.92), (.78, -.7), (1.02, -.2), (1.06, .22), (.9, .62), (.56, .8), (.26, .72), (.1, .54), (0, .48)], [enamel(CORAL)])
    stem = wire([(0, 0, .5), (.03, 0, .8), (.13, 0, 1.12)], .06, mat(WOOD, .4), taper=[.8, .9, 1.35])
    leaf_ = plate([frond(.46, .22)], enamel(LEAF), .12, .055, (.5, -.02, 1.02), (math.radians(62), math.radians(-24), math.radians(14)))
    join([skin, stem, leaf_], (0, 0, -.1), (math.radians(-6), math.radians(-5), 0)); studio(17, 0, 17, 100, (.02, 0, .02))


@icon
def lucero():
    stand([plate([star(1.3, .54, 5, .22)], leaf(), .62, .24, res=14), plate([star(.74, .54, 5, .12)], gold(), .2, .09, (0, 0, .34), res=10)], -15, -8); studio(10, 0, 17, 100, (0, 0, .06))


@icon
def pez():
    # El cuerpo es un torno acostado, con sus franjas; la cola y las aletas, chapas de esmalte.
    pro = [(0, -1.02), (.16, -.98), (.34, -.78), (.58, -.36), (.68, .1), (.6, .56), (.34, .9), (.14, .99), (0, 1.02)]
    body = lathe(pro, [enamel(SKY), pearl(), leaf()], pick=lambda a, t, p: 1 if -.12 < p[1] < .2 or -.72 < p[1] < -.56 else 0, fine=10)
    b = join([body], (0, 0, 0), (0, math.radians(90), 0)); b.scale = (1.1, .62, 1.08)
    tail = plate([rounded([(-.02, 0), (-.68, .66), (-.56, 0), (-.68, -.66)], [.1, .16, .2, .16])], enamel(ORANGE), .16, .07, (-.92, 0, 0), (math.radians(90), 0, 0))
    top = plate([rounded([(-.5, 0), (-.34, .42), (.12, .3), (.42, 0)], [.05, .16, .2, .05])], enamel(ORANGE), .14, .06, (0, 0, .6), (math.radians(90), 0, 0))
    low = plate([rounded([(-.2, 0), (-.34, -.36), (.1, -.24), (.2, 0)], [.05, .12, .14, .05])], enamel(ORANGE), .14, .06, (.04, 0, -.62), (math.radians(90), 0, 0))
    side = plate([frond(.26, .15)], enamel(ORANGE), .1, .045, (-.02, -.46, -.12), (math.radians(78), 0, math.radians(-14)))
    eyes = [ball((.66, -.29, .18), .165, china()), ball((.72, -.42, .19), .092, ink()), ball((.7, -.5, .235), .032, china())]
    bubbles = [ball((1.24, -.1, .56), .1, enamel(SKY)), ball((1.38, -.1, .84), .065, enamel(SKY))]
    join([b, tail, top, low, side, *eyes, *bubbles], (-.06, 0, -.08), (0, math.radians(-7), math.radians(-14))); studio(12, 0, 17, 100, (.02, 0, .04))


@icon
def luna():
    # La media luna es un círculo al que otro le quita un bocado.
    a, b = Polygon(circle(1.24)), Polygon(circle(1.02, .56, .26)); c = max(getattr(a.difference(b), 'geoms', [a.difference(b)]), key=lambda g: g.area)
    moon = plate([list(c.exterior.coords)[:-1]], enamel(VIOLET), .46, .1, res=14)
    stand([moon, plate([star(.46, .52, 5, .07)], leaf(), .24, .09, (.5, .2, .06)), ball((.96, -.42, .04), .1, gold())], -15, -8, 14); studio(10, 0, 17, 100, (.08, 0, -.02))


@icon
def llave():
    bow = [ring(.52, .17, enamel(ORANGE), (0, .74, 0)), ring(.52, .055, gold(), (0, .74, .15))]
    shaft = [bar((0, .1), (0, -1.36), .27, enamel(ORANGE), .27), *[box((.46, .2, .24), enamel(ORANGE), (.26, y, 0), r=.08) for y in (-.86, -1.24)]]
    collar = [join([lathe([(.17, -.09), (.17, -.09), (.235, -.06), (.235, .06), (.17, .09), (.17, .09)], [gold()], 64)], (0, y, 0), (math.radians(90), 0, 0)) for y in (.12, -.3)]
    stand([*bow, *shaft, *collar], -12, -8, -34); studio(10, 0, 17, 100, (-.02, 0, -.04))


@icon
def inflable():
    skin = lathe([(0, -.98), (.1, -.95), (.32, -.72), (.72, -.2), (.94, .34), (.88, .84), (.52, 1.2), (.2, 1.3), (0, 1.32)], [enamel(PINK)])
    knot = lathe([(.02, -.9), (.07, -.98), (.17, -1.13), (.17, -1.13), (.12, -1.16), (0, -1.12)], [enamel(PINK)], 48)
    cord = wire([(0, 0, -1.1), (.1, 0, -1.32), (-.12, 0, -1.54), (.1, 0, -1.76), (-.02, 0, -1.96)], .035, enamel(INDIGO))
    join([skin, knot, cord], (0, 0, .28), (0, math.radians(9), 0)); studio(9, 0, 17, 100, (-.04, 0, -.02))


@icon
def limon():
    fruit = lathe([(0, -1.28), (.12, -1.25), (.2, -1.08), (.46, -.84), (.76, -.36), (.82, .06), (.7, .5), (.4, .88), (.2, 1.02), (.12, 1.12), (0, 1.14)], [enamel(LEMON)], fine=6)
    cap = lathe([(0, 1.08), (.12, 1.1), (.15, 1.17), (.08, 1.24), (0, 1.25)], [mat(WOOD, .4)], 48)
    leaves = [plate([frond(.48, .22)], enamel(LEAF), .12, .055, (x, -.02, 1.3), (math.radians(68), math.radians(t), 0)) for x, t in ((.42, -16), (-.4, 196))]
    join([fruit, cap, *leaves], (-.12, 0, -.14), (0, math.radians(36), 0)); studio(14, 0, 17, 100, (.12, 0, .06))


def medal(n, m):
    """Una moneda con su número en relieve, laureada por el canto."""
    rim = lathe([(0, -.12), (0, -.12), (1.06, -.12), (1.2, -.04), (1.2, .1), (1.1, .17), (.98, .12), (.94, .02), (.94, .02), (0, .02)], [m()], 128)
    dots = [ball((1.075 * math.cos(TAU * i / 28), 1.075 * math.sin(TAU * i / 28), .15), .045, m()) for i in range(28)]
    stand([rim, *dots, text(str(n), ink(), 2.05, (-.02, .0, .1), .24, .06)], -9, -6); studio(8, 0, 17, 100)


@icon
def medalla1(): medal(1, leaf)


@icon
def medalla2(): medal(2, lambda: mat('#aab2de', .3, .6, .8, name='oro plano de plata'))


@icon
def medalla3(): medal(3, lambda: mat('#e08a4c', .34, .5, .8, name='oro plano de bronce'))


def drum(color, top, m):
    """Un pedestal con la loza y los clavos de la mesa del inicio. La cámara no tiene perspectiva: así el cuerpo es igual de arriba abajo y se puede estirar."""
    H = 1.5; lacquer = mat(color, .3, name='laca'); lacquer.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value = .16
    cap = lathe([(.84, H - .02), (.84, H - .02), (.98, H - .02), (1.06, H - .07), (1.06, H - .2), (1.0, H - .26), (.86, H - .26), (.86, H - .26)], [china()], 160)
    lid = lathe([(0, H - .05), (0, H - .05), (.85, H - .05), (.85, H - .05)], [enamel(top)], 128)
    pins = [ball((.945 * math.cos(TAU * (i + .5) / 26), .945 * math.sin(TAU * (i + .5) / 26), H - .024), .036, m()) for i in range(26)]
    body = lathe([(.9, -H + .1), (.9, -H + .1), (.9, H - .2), (.9, H - .2)], [lacquer], 160, fine=2)
    foot = [lathe([(.9, -H + .3), (.9, -H + .3), (.99, -H + .24), (1.0, -H + .12), (1.0, -H + .1), (.9, -H + .1)], [china()], 160), lathe([(.98, -H + .1), (1.05, -H + .1), (1.06, -H + .02), (1.02, -H - .04), (0, -H - .04)], [ink()], 160)]
    join([cap, lid, *pins, body, *foot, ring(.84, .03, m(), (0, 0, H - .035)), ring(.9, .035, m(), (0, 0, H - .29)), ring(.905, .035, m(), (0, 0, -H + .32))])
    studio(12, 0, 17, 100, ortho=3.7, strips=[((-9, -2.2, -1.8), 3.4, 330, (1, .98, .96)), ((7.6, 3.0, -1.8), 2.4, 190, (.86, .88, 1))])


@icon
def peana1(): drum(CORAL, '#ff7d8b', gold)


@icon
def peana2(): drum(INDIGO, '#7d7af0', steel)


@icon
def peana3(): drum(INDIGO, '#7d7af0', bronze)
