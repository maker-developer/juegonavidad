"""Los objetos de perfil, amistades, chats y menús."""
from iconos import *


def coin(at=(0, 0, 0), rot=(0, 0, 0), k=1., mark=True):
    c = [lathe([(0, -.13), (0, -.13), (.9, -.13), (1.0, -.07), (1.0, .07), (.9, .13), (.9, .13), (.8, .13), (.8, .13), (.76, .06), (.76, .06), (0, .06)], [gold()], 96)]
    if mark: c.append(plate([star(.52, .5, 5, .1)], leaf(), .16, .05, (0, 0, .09)))
    return join(c, at, rot, k)


@icon
def corona():
    """Un aro que se abre hacia arriba con cinco puntas, sus bolas y sus piedras."""
    N, H, R, low, dip, high, lean = 240, 12, 1.0, -.72, -.02, .72, .2
    top = lambda a: dip + (high - dip) * abs(2 * ((a / TAU * 5) % 1) - 1) ** 1.35
    at = lambda a, z, off=0.: ((R + lean * (z - low) / (high - low) + off) * math.sin(a), -(R + lean * (z - low) / (high - low) + off) * math.cos(a), z)
    bm = bmesh.new(); walls = []
    for off in (.05, -.05): walls.append([[bm.verts.new(at(TAU * i / N, low + (top(TAU * i / N) - low) * j / H, off)) for i in range(N)] for j in range(H + 1)])
    for k, w in enumerate(walls):
        for j in range(H):
            for i in range(N): q = (w[j][i], w[j][(i + 1) % N], w[j + 1][(i + 1) % N], w[j + 1][i]); bm.faces.new(q if k == 0 else q[::-1])
    for j in (0, H):
        for i in range(N): bm.faces.new((walls[0][j][i], walls[0][j][(i + 1) % N], walls[1][j][(i + 1) % N], walls[1][j][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('corona'); bm.to_mesh(me); bm.free(); parts = [link('corona', me, [gold()])]
    parts.append(wire([at(TAU * i / 150, top(TAU * i / 150)) for i in range(150)], .062, gold(), True))
    for z, r in ((low + .03, .1), (low + .47, .07)): parts.append(ring(R + lean * (z - low) / (high - low) + .02, r, gold(), (0, 0, z)))
    for i in range(5): parts.append(ball(at(TAU * i / 5, high + .13), .155, gold()))
    for a, r, c in ((0, .165, CORAL), (.62, .11, SKY), (-.62, .11, SKY), (1.2, .13, GREEN), (-1.2, .13, GREEN)):
        x, y, z = at(a, low + .25, .05); parts += [ball((x, y, z), r, enamel(c), (1, .8, 1.1))]
    join(parts, rot=(math.radians(-3), 0, 0)); studio(15, 0, 17, 100, (0, 0, .08))


@icon
def avion():
    n, l, r, f, k = (1.55, 0, 0), (-1.2, 1.12, .22), (-1.2, -1.12, .22), (-.92, 0, .0), (-1.0, 0, -.62)
    a, b, c = pearl(), mat('#c3bdf0', .32), mat('#9b94d8', .34)
    join([solid([n, l, f], [(0, 1, 2)], a, .06, .02), solid([n, f, r], [(0, 1, 2)], b, .06, .02), solid([n, f, k], [(0, 1, 2)], c, .06, .02)], (0, 0, .05), (math.radians(-4), math.radians(-34), math.radians(30)))
    studio(30, 0, 16, 100, (.08, 0, .05))


@icon
def tele():
    parts = [box((2.5, .95, 1.7), china(), (0, 0, -.22), r=.36, seg=12), box((1.55, .2, 1.2), ink(), (-.27, -.42, -.22), r=.09), box((1.42, .2, 1.07), enamel(SKY), (-.27, -.46, -.22), r=.09)]
    for z, c in ((.12, MANGO), (-.4, CORAL)): parts.append(join([lathe([(0, 0), (0, 0), (.17, 0), (.19, .05), (.17, .16), (.1, .19), (0, .19)], [enamel(c)], 48)], (.87, -.46, z), (math.radians(90), 0, 0)))
    for s in (1, -1): parts += [wire([(s * .1, 0, .55), (s * .35, 0, .9), (s * .72, 0, 1.32)], .055, steel()), ball((s * .74, 0, 1.34), .12, enamel(CORAL)), box((.3, .5, .24), ink(), (s * .75, 0, -1.12), r=.09)]
    join(parts, rot=(math.radians(-5), 0, math.radians(-16))); studio(12, 0, 17, 100, (0, 0, .02))


@icon
def camara():
    up = (math.radians(90), 0, 0); parts = [box((2.5, .95, 1.62), enamel(INDIGO), (0, 0, -.12), r=.32, seg=12), box((1.0, .8, .5), enamel(INDIGO), (0, 0, .75), r=.18), box((2.52, .97, .3), china(), (0, 0, .33), r=.1), box((.4, .3, .22), china(), (-.85, 0, .75), r=.09)]
    parts.append(join([lathe([(0, 0), (0, 0), (.78, 0), (.78, 0), (.8, .1), (.8, .32), (.73, .4), (.64, .36), (.6, .26), (.6, .26), (0, .22)], [gold()]), lathe([(0, .2), (0, .2), (.6, .2), (.6, .2), (.56, .32), (.4, .43), (0, .5)], [ink()]), ball((0, 0, .33), .34, enamel(SKY), (1, 1, .62)), ball((-.13, .15, .5), .085, china(), (1, 1, .5))], (0, -.42, -.18), up))
    parts.append(join([lathe([(0, 0), (0, 0), (.15, 0), (.15, .08), (.1, .1), (0, .1)], [enamel(MANGO)], 48)], (.9, -.47, .33), up))
    join(parts, rot=(math.radians(-7), 0, math.radians(-17))); studio(12, 0, 17, 100, (0, 0, .0))


@icon
def lapiz():
    parts = [lathe([(.33, -.62), (.33, -.62), (.33, .78), (.33, .78)], [enamel(MANGO)], 6, fine=1), lathe([(.08, -1.2), (.33, -.62)], [mat(CREAM, .5)], 64, fine=1), lathe([(0, -1.42), (.03, -1.4), (.1, -1.16), (.1, -1.16)], [ink()], 48), lathe([(.34, .72), (.36, .76), (.34, .82), (.36, .88), (.34, .94), (.36, 1.0), (.33, 1.04)], [gold()], 64), lathe([(.31, 1.02), (.33, 1.1), (.32, 1.3), (.22, 1.42), (0, 1.45)], [enamel(CORAL)], 64)]
    for p in parts[0].data.polygons: p.use_smooth = False
    b = parts[0].modifiers.new('canto', 'BEVEL'); b.width = .03; b.segments = 4
    join(parts, (0, 0, 0), (math.radians(-10), math.radians(40), 0)); studio(14, 0, 17, 100, (0, 0, 0))


def bell(a, b, c):
    return [lathe([(0, -.66), (0, -.66), (.86, -.7), (1.0, -.78), (1.09, -.68), (1.02, -.52), (.86, -.26), (.76, .14), (.68, .5), (.48, .8), (.22, .92), (0, .94)], [a]), ring(1.0, .06, b, (0, 0, -.5)), ball((0, 0, -.84), .27, c), ring(.17, .07, b, (0, 0, 1.06), (math.radians(90), 0, 0))]


def slash(z=0., y=-1.15):
    """La raya de «quitado»: coral con su filo de loza."""
    up = (math.radians(90), 0, 0); return [join([bar((-1.05, 1.02), (1.05, -1.02), .34, pearl(), .2, 0), bar((-1.05, 1.02), (1.05, -1.02), .19, enamel(CORAL), .24, .06)], (0, y, z), up)]


@icon
def campana(): join(bell(enamel(MANGO), gold(), gold()), rot=(math.radians(-8), math.radians(13), 0)); studio(10, 0, 17, 100, (0, 0, .02))


@icon
def campana_no(): join(bell(grey(), steel(), steel()) + slash(.04), rot=(math.radians(-8), 0, 0)); studio(10, 0, 17, 100, (0, 0, .02))


@icon
def rayo():
    pts = rounded([(.5, 1.35), (-.82, -.12), (-.12, -.12), (-.42, -1.35), (.86, .24), (.14, .24)], [.12, .16, .02, .12, .16, .02])
    stand([plate([pts], enamel(MANGO), .56, .09, res=12)], -20, -8); studio(10, 0, 15, 100)


@icon
def libro():
    parts = [box((1.55, .34, 2.1), china(), (.05, 0, 0), r=.05), box((1.72, .1, 2.3), enamel(CORAL), (0, -.21, 0), r=.045), box((1.72, .1, 2.3), enamel(CORAL), (0, .21, 0), r=.045), box((.14, .5, 2.3), enamel(CORAL), (-.84, 0, 0), r=.065)]
    parts += [plate([star(.46, .5, 5, .09)], leaf(), .14, .05, (.05, -.29, .1), (math.radians(90), 0, 0)), box((1.1, .06, .07), gold(), (.05, -.27, -.7), r=.025), box((1.1, .06, .07), gold(), (.05, -.27, .82), r=.025)]
    for z in (-.8, .8): parts.append(box((.17, .53, .1), gold(), (-.84, 0, z), r=.03))
    join(parts, rot=(math.radians(-8), math.radians(8), math.radians(26))); studio(14, 0, 17, 100, (0, 0, 0))


@icon
def birrete():
    parts = [lathe([(0, -.78), (0, -.78), (.78, -.78), (.84, -.72), (.8, -.3), (.74, .1), (0, .1)], [enamel('#0b8a49')]), box((2.05, 2.05, .16), enamel(GREEN), (0, 0, .16), (0, 0, math.radians(45)), .06), lathe([(0, .22), (.16, .22), (.17, .28), (.1, .34), (0, .35)], [gold()], 48), ring(.83, .05, gold(), (0, 0, -.72))]
    parts += [wire([(0, 0, .3), (.4, -.42, .3), (.82, -.86, .26), (.92, -.95, .02), (.92, -.95, -.32)], .055, gold()), lathe([(.0, 0), (.2, 0), (.19, .06), (.1, .42), (.13, .5), (.08, .58), (0, .6)], [gold()], 48)]
    parts[-1].location = (.92, -.95, -.85); join(parts, rot=(0, math.radians(-6), 0)); studio(26, 0, 18, 100, (0, 0, -.1))


@icon
def cristal():
    lathe([(0, -1.4), (0, -1.4), (.9, -1.4), (.95, -1.32), (.92, -1.2), (.72, -1.08), (.58, -.94), (.6, -.8), (.7, -.7), (0, -.7)], [gold()]); ball((0, 0, .2), 1.08, mat(VIOLET, .12))
    plate([star(.5, .36, 4, .04)], china(), .14, .034, (.12, -1.05, .28), (math.radians(96), 0, math.radians(6))); plate([star(.24, .36, 4, .03)], china(), .1, .02, (-.42, -1.0, -.12), (math.radians(84), 0, math.radians(-20))); studio(10, 0, 18, 100, (0, 0, -.06))


@icon
def gato():
    o, d, pk = enamel(ORANGE), enamel('#d9560a'), enamel(PINK); parts = [ball((0, 0, -.08), 1.12, o, (1.12, .86, .95))]
    for s in (1, -1):
        e = join([lathe([(.5, 0), (.4, .34), (.16, .72), (.07, .8), (0, .82)], [o]), lathe([(.32, .06), (.24, .34), (.08, .6), (0, .64)], [pk])], (s * .72, 0, .62), (math.radians(-6), math.radians(s * 20), 0)); e.children[1].location = (0, -.22, 0); e.scale = (1, .6, 1); parts.append(e)
        parts += [ball((s * .46, -.78, .12), .32, china(), (.9, .6, 1.05)), ball((s * .43, -.95, .1), .19, ink(), (.72, .5, 1.1)), ball((s * .43 - .06, -1.045, .19), .06, china()), ball((s * .2, -.88, -.42), .29, mat('#fff3df', .4), (1.05, .7, .85))]
        for z in (-.34, -.5): parts.append(wire([(s * .52, -.98, z), (s * .9, -.95, z + .02), (s * 1.3, -.8, z + (.1 if z > -.4 else -.04))], .022, ink()))
    for x, h in ((0, .4), (-.24, .28), (.24, .28)): parts.append(wire([(x, -.55, .94), (x * .96, -.72, .78), (x * .9, -.84, .94 - h)], .07, d))
    parts.append(ball((0, -1.12, -.24), .1, enamel(CORAL), (1.2, .8, .85))); join(parts, rot=(math.radians(-4), math.radians(-5), math.radians(-12))); studio(10, 0, 18, 100, (0, 0, .08))


@icon
def casa():
    up = (math.radians(90), 0, 0); parts = [box((1.72, 1.3, 1.35), mat('#fff1d2', .4), (0, 0, -.55), r=.1), plate([rounded([(-.82, .05), (0, .92), (.82, .05)], .06)], mat('#fff1d2', .4), 1.26, .05, (0, 0, 0), up), box((.3, .3, .8), enamel('#c8243c'), (.62, .1, .72), r=.05), box((.38, .38, .12), china(), (.62, .1, 1.14), r=.04)]
    for s in (1, -1): parts.append(box((1.62, 1.66, .2), enamel(CORAL), (s * .56, 0, .56), (0, math.radians(s * 45), 0), .08))
    parts += [plate([rounded([(-.27, -.6), (.27, -.6), (.27, .1), (.16, .3), (-.16, .3), (-.27, .1)], .09)], enamel(SKY), .12, .04, (0, -.66, -.62), up), ball((.15, -.76, -.72), .05, gold()), ring(.2, .045, gold(), (0, -.65, .28), up), ball((0, -.62, .28), .18, mat('#bfe4ff', .15), (1, .3, 1))]
    join(parts, rot=(0, 0, math.radians(-26))); studio(15, 0, 18, 100, (0, 0, .02))


@icon
def medalla():
    v, c = enamel(VIOLET), enamel(CORAL); parts = []
    for s, m in ((1, c), (-1, v)):
        q = [(s * 1.02, 1.42), (s * .3, 1.42), (-s * .26, .3), (s * .4, .1)]; parts.append(plate([rounded(q[::s], .05)], m, .12, .045, (0, 0, -.1 - .05 * s))); w = [(s * .78, 1.43), (s * .56, 1.43), (-s * .02, .3), (s * .2, .3)]; parts.append(plate([rounded(w[::s], .02)], china(), .06, .02, (0, 0, -.1 - .05 * s + .06)))
    parts.append(join([lathe([(0, -.14), (0, -.14), (.92, -.14), (1.0, -.06), (1.0, .08), (.9, .16), (.8, .1), (.78, .04), (.78, .04), (0, .04)], [gold()]), plate([star(.56, .5, 5, .1)], china(), .22, .07, (0, 0, .1))], (0, -.42, .1)))
    stand(parts, -16, -8); studio(10, 0, 17, 100)


@icon
def fiesta():
    tones = [enamel(MANGO), enamel(CORAL)]; prof = [(.02 + .74 * i / 40, -1.35 + 1.85 * i / 40) for i in range(41)]
    cone = [lathe([(0, -1.37)] + prof, tones, 96, lambda a, v, p: int((p[1] + 1.5) * 2.7 + a) % 2, 1), lathe([(.76, .5), (.8, .54), (.78, .6), (.7, .58), (.5, .3), (0, .2)], [gold(), mat('#7a1230', .5)], 96, lambda a, v, p: 1 if p[0] < .68 else 0)]
    parts = [join(cone, (-.2, 0, -.18), (math.radians(-8), math.radians(38), 0))]; random.seed(7)
    parts += [wire([(.42, -.1, .5), (.3, -.2, .85), (.62, -.2, 1.05), (.4, -.2, 1.32), (.7, -.2, 1.5)], .06, enamel(SKY)), wire([(.62, -.1, .3), (.95, -.2, .5), (1.12, -.2, .2), (1.38, -.2, .42), (1.55, -.2, .16)], .06, enamel(GREEN))]
    for x, z, r, c in ((1.0, 1.02, .13, CORAL), (1.36, .8, .1, MANGO), (.02, 1.15, .11, VIOLET), (1.2, 1.42, .1, GREEN), (.0, .78, .08, MANGO), (1.5, 1.16, .08, SKY)): parts.append(ball((x, -.25, z), r, enamel(c)))
    for x, z, a, c in ((.86, 1.4, .4, VIOLET), (1.3, -.08, .9, CORAL), (-.3, 1.0, .2, SKY)): parts.append(box((.2, .06, .2), enamel(c), (x, -.25, z), (.4, a, .3), .025))
    parts.append(join([plate([star(.24, .5, 5, .04)], leaf(), .1, .035)], (.98, -.3, .68), (math.radians(80), .3, 0))); join(parts, (-.12, 0, -.1)); studio(10, 0, 18, 100, (.1, 0, 0))


FLAME = [(.02, 1.36), (.3, .82), (.82, .34), (.98, -.32), (.74, -.92), (.0, -1.2), (-.74, -.92), (-.98, -.32), (-.86, .12), (-.6, .46), (-.44, .1), (-.28, .72)]
@icon
def llama():
    f = lambda k, dx=0., dy=0.: [(x * k + dx, y * k + dy) for x, y in smooth_loop(FLAME, 10)]
    stand([plate([f(.86)], enamel('#ff6400'), .7, .2, res=12, grow=True), plate([f(.52, .06, -.34)], enamel(MANGO), .3, .12, (0, 0, .34), res=10, grow=True), plate([f(.24, .06, -.6)], mat('#fff2b8', .3), .16, .07, (0, 0, .5), res=8, grow=True)], -16, -8); studio(10, 0, 16, 100, (0, 0, .02))


def sword(grip):
    b = plate([[(-.15, 0), (-.15, 1.5), (0, 1.78), (.15, 1.5), (.15, 0)]], steel(), .12, .05); f = plate([[(-.035, .1), (-.035, 1.35), (0, 1.45), (.035, 1.35), (.035, .1)]], mat('#b9bfe6', .3, 1., 0, name='oro de plata'), .16, .02)
    h = lathe([(.11, -.62), (.13, -.5), (.11, -.38), (.13, -.26), (.11, -.14), (.1, 0)], [enamel(grip)], 48); h.rotation_euler = (math.radians(-90), 0, 0)
    return [b, f, bar((-.36, -.02), (.36, -.02), .17, gold(), .24), h, ball((0, -.72, 0), .16, gold())]


@icon
def espadas():
    a = join(sword(CORAL), (0, 0, -.12), (0, 0, math.radians(40)), 1.08); b = join(sword(SKY), (0, 0, .12), (0, 0, math.radians(-40)), 1.08)
    stand([join([a, b], (0, -.42, 0))], -12, -10); studio(12, 0, 17, 100)


def horn(m, rim):
    g = [lathe([(0, -.72), (0, -.72), (.4, -.72), (.46, -.66), (.46, -.12), (.46, -.12), (.98, .5), (1.0, .56)], [m]), lathe([(1.0, .54), (1.05, .6), (1.0, .68), (.9, .64), (.42, .2), (0, .1)], [rim, ink()], pick=lambda a, v, p: 1 if p[0] < .86 else 0), ball((0, 0, .3), .3, china())]
    return join(g, (-.42, 0, 0), (0, math.radians(90), 0))


def waves(m):
    return [wire([(.42 + r * math.cos(math.radians(a)), 0, r * math.sin(math.radians(a))) for a in range(-46, 47, 11)], .1, m) for r in (.52, .92)]


@icon
def altavoz(): join([join([horn(enamel(SKY), china())], rot=(0, 0, math.radians(-26))), join(waves(enamel(MANGO)), (.02, -.4, 0))], (-.1, 0, 0), (math.radians(-6), math.radians(-6), 0)); studio(12, 0, 17, 100)


@icon
def altavoz_no():
    x = [bar((-.32, .32), (.32, -.32), .22, enamel(CORAL), .24), bar((-.32, -.32), (.32, .32), .22, enamel(CORAL), .24)]
    join([join([horn(grey(), china())], rot=(0, 0, math.radians(-26))), join(x, (.98, -.5, 0), (math.radians(90), 0, 0))], (-.1, 0, 0), (math.radians(-6), math.radians(-6), 0)); studio(12, 0, 17, 100)


@icon
def lupa():
    g = [ring(.8, .15, gold(), (-.26, .3, 0)), lathe([(0, -.05), (0, -.05), (.76, -.05), (.76, .02), (.5, .07), (0, .1)], [mat('#8fd0ff', .08)])]; g[1].location = (-.26, .3, 0)
    d = Vector((.707, -.707, 0)); c = Vector((-.26, .3, 0)); g += [bar(tuple((c + d * .98)[:2]), tuple((c + d * 1.12)[:2]), .24, gold(), .24), bar(tuple((c + d * 1.32)[:2]), tuple((c + d * 1.86)[:2]), .36, enamel(VIOLET), .36)]
    stand(g, -14, -10); studio(12, 0, 16, 100)


@icon
def prohibido(): stand([lathe([(0, -.24), (0, -.24), (1.0, -.24), (1.18, -.12), (1.2, .04), (1.1, .2), (.9, .26), (0, .28)], [enamel(CORAL)]), box((1.4, .44, .24), china(), (0, 0, .26), r=.11)], -16, -10); studio(12, 0, 15, 100)


def arrow(L, w, head, m, thick=.3):
    """Una flecha hacia +x."""
    return plate([rounded([(-L, -w), (L - head, -w), (L - head, -head * .92), (L, 0), (L - head, head * .92), (L - head, w), (-L, w)], [.07, .02, .08, .1, .08, .02, .07])], m, thick, .09)


@icon
def puerta():
    f = rounded([(-.78, -1.25), (.78, -1.25), (.78, 1.25), (-.78, 1.25)], .2); g = [plate([f], china(), .3, .08), plate([[(x * .78, y * .88 - .06) for x, y in f]], ink(), .3, .03, (0, 0, .02))]
    leaf = join([box((1.1, 2.05, .13), enamel(MANGO), (.55, 0, 0), r=.055), ball((.92, -.05, .12), .1, gold())] + [box((.62, .66, .07), enamel('#ffd257'), (.52, y, .06), r=.03) for y in (.48, -.5)], (-.6, -.07, .16), (0, math.radians(-52), 0))
    a = arrow(.62, .15, .42, enamel(GREEN), .28); a.location = (.86, -.16, .75); stand(g + [leaf, a], -10, -8, at=(-.18, 0, 0)); studio(12, 0, 18, 100)


@icon
def papelera():
    c, d = enamel(CORAL), enamel('#c51f3a'); parts = [lathe([(0, -1.2), (0, -1.2), (.7, -1.2), (.78, -1.12), (.95, .42), (.95, .42), (0, .42)], [c]), lathe([(0, .44), (0, .44), (1.06, .44), (1.12, .5), (1.12, .62), (1.0, .72), (.5, .8), (0, .82)], [c]), ring(1.08, .035, china(), (0, 0, .47))]
    parts.append(wire([(-.3, 0, .74), (-.3, 0, .98), (0, 0, 1.06), (.3, 0, .98), (.3, 0, .74)], .075, china()))
    for k in range(10):
        a = TAU * k / 10 + .16; lo, hi = .775, .915; parts.append(wire([(lo * math.sin(a), -lo * math.cos(a), -.92), ((lo + hi) / 2 * math.sin(a), -(lo + hi) / 2 * math.cos(a), -.35), (hi * math.sin(a), -hi * math.cos(a), .18)], .075, d))
    join(parts, rot=(0, math.radians(5), 0)); studio(17, 0, 18, 100, (0, 0, -.08))


@icon
def candado():
    b = plate([rounded([(-1.0, -.78), (1.0, -.78), (1.0, .72), (-1.0, .72)], .34, 12)], enamel(MANGO), .86, .22, res=12); k = [ball((0, .1, .42), .21, ink(), (1, 1, .4)), box((.17, .46, .12), ink(), (0, -.14, .42), r=.05)]
    s = wire([(-.58, .4, 0), (-.58, .95, 0), (-.5, 1.5, 0), (0, 1.72, 0), (.5, 1.5, 0), (.58, .95, 0), (.58, .4, 0)], .16, steel()); stand([join([b, *k, s, plate([[(x * 1.0, y * 1.0) for x, y in rounded([(-.86, -.64), (.86, -.64), (.86, .58), (-.86, .58)], .26)], [(x, y) for x, y in rounded([(-.8, -.58), (.8, -.58), (.8, .52), (-.8, .52)], .22)]], mat('#ffe394', .3), .06, .02, (0, 0, .43))], (0, -.42, 0))], -18, -9); studio(12, 0, 17, 100)


@icon
def movil():
    q = lambda w, h, r: rounded([(-w, -h), (w, -h), (w, h), (-w, h)], r, 12); a = arrow(.5, .15, .42, china(), .16); a.rotation_euler = (0, 0, math.radians(-90)); a.location = (0, .02, .2)
    stand([plate([q(.78, 1.38, .26)], china(), .3, .1), plate([q(.64, 1.16, .16)], enamel(SKY), .12, .03, (0, 0, .13)), a, box((.34, .07, .05), ink(), (0, 1.25, .15), r=.02)], -22, -10); studio(12, 0, 17, 100)


def pin(a, b): return [lathe([(0, 1.06), (.5, 1.06), (.6, 1.0), (.6, .88), (.5, .8), (.36, .72), (.33, .3), (.42, .06), (.74, -.1), (.82, -.2), (.78, -.32), (0, -.34)][::-1], [a]), lathe([(0, -1.45), (.03, -1.36), (.07, -.9), (.07, -.3)], [b], 32)]


@icon
def chincheta(): join(pin(enamel(CORAL), steel()), (0, 0, 0), (math.radians(-16), math.radians(36), 0)); studio(14, 0, 17, 100, (.06, 0, .0))


@icon
def chincheta_no(): join([join(pin(grey(), steel()), (0, 0, 0), (math.radians(-16), math.radians(36), 0))] + slash(0, -1.1)); studio(14, 0, 17, 100, (.06, 0, .0))


@icon
def leido():
    g = lambda x, z: [bar((x - .72, .02), (x - .22, -.5), .34, enamel(GREEN), .36, z), bar((x - .22, -.5), (x + .72, .62), .34, enamel(GREEN), .36, z)]
    stand(g(-.42, -.1) + g(.42, .14), -14, -10); studio(12, 0, 15, 100, (0, 0, .02))


@icon
def contesta():
    k = 1.36; pts = [(-.1, .72), (-.1, .36), (.4, .3), (.8, .06), (1.0, -.36), (.98, -.8), (.8, -.8), (.56, -.42), (.24, -.27), (-.1, -.24), (-.1, -.62), (-.92, .06)]
    stand([plate([rounded([(x * k - .05, y * k) for x, y in pts], [.1, .02, .3, .3, .3, .1, .1, .3, .2, .02, .1, .14])], enamel(SKY), .46, .13)], -16, -10); studio(12, 0, 16, 100)


@icon
def copia():
    q = lambda: rounded([(-.74, -.96), (.74, -.96), (.74, .96), (-.74, .96)], .2); a = plate([q()], mat(LILA, .32), .2, .07, (.34, .3, -.16)); b = plate([q()], enamel(SKY), .22, .08, (-.24, -.2, .08))
    stand([a, b] + [bar((-.66, y), (x, y), .13, china(), .1, .22) for y, x in ((.32, .18), (-.06, .18), (-.44, -.14))], -18, -10, 4); studio(12, 0, 16, 100)


@icon
def imagen():
    q = lambda w, h, r: rounded([(-w, -h), (w, -h), (w, h), (-w, h)], r, 12); sky = mat('#63bdff', .3); g = [plate([q(1.32, 1.08, .28)], china(), .3, .1), plate([q(1.1, .86, .14)], sky, .1, .03, (0, 0, .13)), ball((.52, .36, .2), .25, enamel(MANGO), (1, 1, .55))]
    g.append(plate([rounded([(-1.08, -.84), (1.08, -.84), (1.08, -.42), (.62, .0), (.2, -.4), (-.4, .34), (-1.08, -.32)], [.1, .1, .02, .12, .02, .14, .02])], enamel(GREEN), .22, .06, (0, 0, .2))); stand(g, -18, -10); studio(12, 0, 16, 100)


@icon
def barras():
    parts = [box((2.7, 1.0, .22), china(), (0, 0, -1.12), r=.09)] + [box((.66, .66, h), enamel(c), (x, 0, -1.02 + h / 2), r=.13) for x, h, c in ((-.82, 1.05, CORAL), (0, 2.15, GREEN), (.82, 1.6, SKY))]
    join(parts, rot=(0, 0, math.radians(-20))); studio(17, 0, 18, 100, (0, 0, -.05))


def badge(m, plus):
    b = [lathe([(0, -.14), (0, -.14), (.66, -.14), (.74, -.06), (.74, .04), (.64, .14), (0, .16)], [china()]), lathe([(0, .0), (0, .0), (.6, .0), (.6, .14), (.52, .2), (0, .22)], [m]), bar((-.24, 0), (.24, 0), .19, china(), .16, .22)]
    if plus: b.append(bar((0, -.24), (0, .24), .19, china(), .16, .22))
    return join(b, (.72, -.95, -.6), (math.radians(82), 0, 0))


@icon
def peon_mas(): pawn(SKY, (-.22, 0, .08), 1.08, -.02); badge(enamel(GREEN), True); studio(13, 0, 17, 100, (.06, 0, .02))


@icon
def peon_menos(): pawn('#8d86bd', (-.22, 0, .08), 1.08, -.02); badge(enamel(CORAL), False); studio(13, 0, 17, 100, (.06, 0, .02))


@icon
def engranaje():
    cog = [(k * math.cos(a), k * math.sin(a)) for i in range(32) for a, k in [(((i >> 2) * 45 + (-16.5, -9.5, 9.5, 16.5)[i % 4]) * math.pi / 180, 1.3 if i % 4 in (1, 2) else .98)]]
    stand([plate([rounded(cog, .07, 5), circle(.5)[::-1]], mat('#aaa4d6', .3), .52, .12), ring(.5, .07, gold(), (0, 0, .24)), lathe([(0, -.1), (.52, -.1)], [ink()])], -20, -12, 8); studio(12, 0, 16, 100)


@icon
def pausa(): stand([box((.72, 2.1, .6), pearl(), (s * .58, 0, 0), r=.26, seg=12) for s in (1, -1)], -18, -10); studio(12, 0, 16, 100)


@icon
def seguir(): stand([plate([rounded([(-.86, -1.16), (1.12, 0), (-.86, 1.16)], .3, 14)], pearl(), .6, .24, res=14)], -18, -10); studio(12, 0, 16, 100, (.06, 0, 0))


@icon
def saltar():
    t = lambda x, z: plate([rounded([(x - .5, -.9), (x + .62, 0), (x - .5, .9)], .18)], enamel(MANGO), .46, .13, (0, 0, z)); stand([t(-.72, -.08), t(.2, .08), box((.3, 1.8, .46), china(), (1.12, 0, .04), r=.13)], -16, -10); studio(12, 0, 16, 100)


def card(m, mark, tone, at, roll, k=1.):
    q = rounded([(-.78, -1.08), (.78, -1.08), (.78, 1.08), (-.78, 1.08)], .22, 10); g = [plate([q], m, .16, .06)]
    if mark: g += [text(mark, enamel(tone), 1.75, (0, -.04, .1), .14, .035), plate(band(q, .1, .055), enamel(tone), .06, .014, (0, 0, .08))]
    return join(g, at, (0, 0, math.radians(roll)), k)


@icon
def otra(): stand([card(enamel(CORAL), None, None, (-.42, .06, -.16), 16), card(pearl(), '?', '#2b28b0', (.24, -.04, .1), -7)], -14, -10); studio(12, 0, 17, 100)


@icon
def cerebro():
    a, b = enamel('#ff86a6'), enamel('#ff6a90'); parts = []
    for s in (1, -1):
        parts.append(ball((s * .5, 0, 0), .92, b, (.72, 1.1, .98)))
        for k, z in enumerate((.72, .38, .02, -.34, -.66)):
            w = math.sqrt(max(.05, 1 - (z / .98) ** 2)); pts = []
            for i in range(19): t = i / 18; ang = math.radians(-168 + 200 * t) if s == 1 else math.radians(-12 - 200 * t); wob = .075 * math.sin(i * 1.45 + k * 1.7); pts.append((s * .56 + .74 * w * math.cos(ang) * 1.0, 1.06 * w * math.sin(ang), z + wob))
            parts.append(wire(pts, .165, a if k % 2 else b))
    parts.append(lathe([(.0, -1.25), (.16, -1.25), (.2, -1.1), (.26, -.7), (0, -.6)], [b], 48)); join(parts, rot=(math.radians(6), 0, math.radians(-24))); studio(20, 0, 17, 100, (0, 0, -.08))


@icon
def curita():
    skin = enamel('#ffa662'); g = [plate([rounded([(-1.42, -.52), (1.42, -.52), (1.42, .52), (-1.42, .52)], .5, 16)], skin, .28, .11), plate([rounded([(-.5, -.49), (.5, -.49), (.5, .49), (-.5, .49)], .08)], mat('#ffe2c6', .5), .14, .05, (0, 0, .12))]
    g += [ball((x, y, .2), .06, mat('#d9803a', .5), (1, 1, .5)) for x, y in ((-.22, .22), (.22, .22), (0, 0), (-.22, -.22), (.22, -.22))]; stand(g, -12, -10, 38); studio(12, 0, 16, 100)


@icon
def loro():
    """La cara de la cotorra."""
    g, g2 = enamel('#12a85c'), enamel('#0c7f45'); parts = [ball((0, 0, -.12), 1.12, g, (1, .92, 1.12))]
    for x, a, h in ((0, 0, .72), (-.24, -26, .58), (.24, 26, .58)): parts.append(join([lathe([(.0, 0), (.13, .08), (.17, .34), (.1, .62), (0, .74)], [g2], 48)], (x, 0, .98), (math.radians(-8), math.radians(a), 0), h / .72))
    for s in (1, -1): parts += [ball((s * .47, -.72, .1), .46, china(), (1, .62, 1)), ring(.46, .085, ink(), (s * .47, -.86, .1), (math.radians(90), 0, math.radians(s * 14))), ball((s * .4, -1.0, .06), .19, ink(), (1, .5, 1)), ball((s * .4 - .06, -1.09, .13), .062, china())]
    parts += [lathe([(0, -.62), (.07, -.56), (.24, -.3), (.34, -.02), (.3, .2), (.14, .32), (0, .34)], [enamel(MANGO)], 64), wire([(-.06, -1.02, .22), (0, -1.05, .24), (.06, -1.02, .22)], .07, ink())]; parts[-2].location = (0, -1.0, -.22); parts[-2].rotation_euler = (math.radians(-14), 0, 0)
    join(parts, rot=(math.radians(-4), math.radians(-5), math.radians(-13))); studio(8, 0, 18, 100, (0, 0, .1))
