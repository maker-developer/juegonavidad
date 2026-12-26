"""¡Basta!: el dado de las letras, el pulsador y un dibujo para cada casilla."""
from temas import *

SIDE = {'frente': ((0, -1, 0), (90, 0, 0)), 'lado': ((1, 0, 0), (90, 0, 90)), 'tapa': ((0, 0, 1), (0, 0, 0))}


def cube(front, right, top, at=(0, 0, 0), rot=(0, 0, 0), s=1.):
    """Un dado de loza con una letra incrustada en cada cara."""
    g = [box((2, 2, 2), china(), r=.36, seg=14)]
    for k, name in ((front, 'frente'), (right, 'lado'), (top, 'tapa')):
        n, r = SIDE[name]; g.append(text(k, enamel(CORAL), 1.95 if k == 'M' else 2.35, tuple(v * .985 for v in n), .07, .025)); g[-1].rotation_euler = tuple(math.radians(v) for v in r)
    return join(g, at, tuple(math.radians(v) for v in rot), s)


@icon
def letra(): cube('A', 'M', 'S', rot=(0, 0, -34)); studio(27, 0, 19, 100)


@icon
def basta():
    cube('A', 'M', 'S', (-.66, 1.55, -.18), (0, 0, -33), 1.06)
    base = [lathe([(0, -.72), (0, -.72), (1.24, -.72), (1.34, -.62), (1.3, -.34), (1.14, -.16), (0, -.16)], [china()]), ring(1.02, .09, gold(), (0, 0, -.14)), lathe([(.95, -.2)] * 2 + [(.95, .1), (.88, .38), (.68, .6), (.36, .73), (0, .77)], [enamel(CORAL)])]
    join(base, (.36, -.5, -.55), (0, 0, 0), 1.); studio(22, 0, 19, 100, (-.08, .3, -.06))


@icon
def etiqueta():
    q = rounded([(-1.24, -.92), (1.24, -.92), (1.24, .92), (-1.24, .92)], .26, 12); top = rounded([(-1.12, .3), (1.12, .3), (1.12, .8), (-1.12, .8)], .16, 10); mark = enamel(SKY)
    who = [plate([circle(.29, -.62, -.06, 48)], mark, .1, .04, (0, 0, .1)), plate([rounded([(-1.06, -.72), (-.18, -.72), (-.18, -.62), (-.3, -.42), (-.94, -.42), (-1.06, -.62)], .08, 8)], mark, .1, .04, (0, 0, .1))]
    stand([plate([q], pearl(), .2, .07), plate([top], mark, .08, .03, (0, 0, .1)), *who, bar((.1, -.1), (.96, -.1), .17, enamel(INDIGO), .1, .1), bar((.1, -.5), (.66, -.5), .17, mat('#b9b2e6', .3), .1, .1), box((.62, .34, .3), gold(), (0, 1.0, .02), r=.1), ring(.24, .07, gold(), (0, 1.26, .02))], -17, -11); studio(12, 0, 17, 100, (0, 0, .08))


@icon
def huella():
    m = enamel(ORANGE); soft = lambda x, y, r, sq: ball((x, y, 0), r, m, sq)
    stand([soft(0, -.38, .7, (1.06, .94, .62)), soft(-.46, -.72, .5, (1, .86, .8)), soft(.46, -.72, .5, (1, .86, .8)), *(soft(x, y, r, (.84, 1.12, .8)) for x, y, r in ((-1.16, .3, .36), (-.45, .92, .41), (.45, .92, .41), (1.16, .3, .36)))], -16, -12); studio(12, 0, 17, 100)


@icon
def lugar():
    pin_ = lathe([(0, -1.42), (.05, -1.4), (.2, -1.08), (.5, -.56), (.8, -.06), (.94, .42), (.84, .92), (.52, 1.26), (.2, 1.38), (0, 1.4)], [enamel(CORAL)]); eye = [ring(.44, .07, gold(), (0, -.84, .46), (math.radians(90), 0, 0)), ball((0, -.78, .46), .42, china(), (1, .5, 1))]
    join([pin_, *eye], (0, 0, .16), (math.radians(4), math.radians(10), math.radians(-14))); ring(.62, .07, gold(), (.2, 0, -1.3)); studio(18, 0, 17, 100, (0, 0, -.02))


@icon
def pizza():
    tri = rounded([(-1.02, .72), (0, -1.36), (1.02, .72)], .16, 10); drip = smooth([(-.92, .74), (-.62, .12), (-.5, -.16), (-.34, -.3), (-.2, -.72), (0, -1.08), (.16, -.76), (.3, -.36), (.46, -.34), (.56, .02), (.92, .74)], 5)
    g = [plate([tri], mat('#e8973a', .45), .26, .09), plate([drip], enamel(MANGO), .2, .08, (0, 0, .12)), box((2.44, .56, .56), mat('#c96a1c', .4), (0, .86, .06), r=.27, seg=14)]
    for x, y, r in ((-.36, .3, .27), (.4, .22, .25), (.02, -.4, .24)): g += [lathe([(0, 0), (0, 0), (r, 0), (r + .02, .05), (r - .03, .1), (0, .08)], [enamel(CORAL)], 48)]; g[-1].location = (x, y, .2)
    for x, y, a in ((.02, .1, 20), (-.24, -.22, -50), (.3, -.18, 70)): g.append(ball((x, y, .25), .13, enamel(GREEN), (1.25, .62, .4))); g[-1].rotation_euler = (0, 0, math.radians(a))
    stand(g, -18, -13, 9); studio(12, 0, 17, 100, (0, 0, -.04))


@icon
def paraguas():
    dome = [(0, 1.06), (0, 1.06), (.34, 1.02), (.76, .82), (1.1, .46), (1.28, 0), (1.3, -.1), (1.22, -.06), (1.02, .34), (.7, .66), (.3, .84), (0, .88)]
    top = lathe(dome, [enamel(VIOLET), pearl()], pick=lambda a, v, p: int(a * 8 + .3) % 2)
    hook = [(0, 0, .9), (0, 0, -.9), (.03, 0, -1.14), (.2, 0, -1.3), (.42, 0, -1.24), (.48, 0, -1.02)]
    join([top, lathe([(0, 1.0), (.07, 1.04), (.06, 1.24), (0, 1.36)], [gold()], 32), wire(hook[:2], .055, steel()), wire(hook[1:], .1, enamel(MANGO))], (-.06, 0, .06), (math.radians(-22), math.radians(17), 0)); studio(8, 0, 17, 100)


@icon
def bombilla():
    glass = lathe([(0, 1.3), (0, 1.3), (.46, 1.2), (.82, .88), (.94, .46), (.82, .02), (.56, -.34), (.44, -.6), (.42, -.7)], [enamel(MANGO)]); foot = lathe([(.42, -.66), (.5, -.7), (.5, -.8), (.43, -.85), (.5, -.9), (.5, -1.0), (.43, -1.05), (.49, -1.1), (.46, -1.2), (.24, -1.32), (0, -1.34)], [steel()])
    rays = [bar((1.3 * math.cos(a), .46 + 1.3 * math.sin(a)), (1.56 * math.cos(a), .46 + 1.56 * math.sin(a)), .17, gold(), .17) for a in (math.radians(d) for d in (20, 90, 160, 55, 125))]
    join([glass, foot, join(rays, (0, 0, 0), (math.radians(90), 0, 0))], (0, 0, -.12), (math.radians(-6), math.radians(9), 0)); studio(11, 0, 17, 100, (0, 0, .04))


@icon
def abeja():
    b = [ball((0, 0, 0), .92, enamel(MANGO), (1.22, .96, .96))]
    for x in (-.28, .3): R = .92 * .97 * math.sqrt(max(0, 1 - (x / 1.12) ** 2)); b.append(ring(R, .115, ink(), (x, 0, 0), (0, math.radians(90), 0)))
    b += [ball((-.86, -.56, .2), .15, ink()), ball((-.9, -.66, .26), .05, china()), wire([(-.82, -.2, .62), (-1.02, -.3, 1.0), (-1.24, -.36, 1.08)], .05, ink()), ball((-1.26, -.36, 1.08), .1, ink()), wire([(-.62, -.3, .72), (-.7, -.42, 1.16), (-.88, -.5, 1.32)], .05, ink()), ball((-.9, -.5, 1.33), .1, ink()), lathe([(.13, 0), (.13, 0), (.02, .34), (0, .36)], [ink()], 32)]
    b[-1].location = (1.04, 0, 0); b[-1].rotation_euler = (0, math.radians(90), 0)
    b += [ball((.2, .16, .98), .5, pearl(), (.72, .3, 1)), ball((.56, -.2, .84), .42, pearl(), (.72, .3, 1))]; b[-2].rotation_euler = (0, math.radians(16), 0); b[-1].rotation_euler = (0, math.radians(38), 0)
    join(b, (.04, 0, -.24), (0, math.radians(8), math.radians(16))); studio(14, 0, 17, 100, (0, 0, .02))
