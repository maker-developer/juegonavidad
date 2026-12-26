"""Las casillas del tablero, los minijuegos y las cartas."""
from objetos import *

UP = (math.radians(90), 0, 0)


@icon
def estrella(): stand([plate([star(1.42, .6, 5, .2)], pearl(), .6, .17, res=12)], -18, -10, 4); studio(12, 0, 16, 100, (0, 0, -.06))


@icon
def regalo():
    r = enamel(CORAL); parts = [box((1.9, 1.9, 1.5), china(), (0, 0, -.5), r=.12), box((2.1, 2.1, .46), china(), (0, 0, .4), r=.11), box((.42, 1.94, 1.52), r, (0, 0, -.5), r=.06), box((1.94, .42, 1.52), r, (0, 0, -.5), r=.06), box((.44, 2.14, .48), r, (0, 0, .41), r=.06), box((2.14, .44, .48), r, (0, 0, .41), r=.06), ball((0, 0, .82), .2, r, (1, 1, .8))]
    for s in (1, -1): parts.append(wire([(s * .08, 0, .72), (s * .3, -.1, 1.12), (s * .74, -.14, 1.34), (s * .98, -.1, 1.02), (s * .62, 0, .76), (s * .1, 0, .72)], .14, r, True))
    join(parts, (0, 0, -.12), (0, 0, math.radians(-32))); studio(20, 0, 18, 100, (0, 0, 0))


@icon
def carbon():
    m = mat('#262b42', .3, 0, .7); random.seed(11); parts = []
    for at, r, k in (((0, 0, .05), 1.12, 2), ((-1.02, -.5, -.62), .42, 1), ((.95, -.62, -.66), .36, 1)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=k, radius=r, location=at); o = bpy.context.object; o.data.materials.append(m)
        for v in o.data.vertices: v.co *= 1 + random.uniform(-.16, .12)
        b = o.modifiers.new('canto', 'BEVEL'); b.width = .045 * r; b.segments = 3; parts.append(o)
    join(parts); studio(16, 0, 17, 100, (0, 0, -.02))


@icon
def escudo():
    pts = [(0, 1.32), (.5, 1.12), (1.06, 1.02), (1.08, .2), (.84, -.52), (.4, -1.06), (0, -1.34), (-.4, -1.06), (-.84, -.52), (-1.08, .2), (-1.06, 1.02), (-.5, 1.12)]
    o = rounded(pts, [.05, .3, .2, .3, .3, .3, .1, .3, .3, .3, .2, .3], 6); c = [bar((-.44, .02), (-.1, -.36), .26, china(), .22, .3), bar((-.1, -.36), (.5, .44), .26, china(), .22, .3)]
    stand([plate([o], china(), .42, .14), plate([[(x * .82, y * .83) for x, y in o]], enamel(SKY), .3, .1, (0, 0, .14)), *c], -20, -8); studio(12, 0, 16, 100)


@icon
def doble(): stand([lathe([(0, -.2), (0, -.2), (1.14, -.2), (1.28, -.08), (1.28, .1), (1.14, .22), (1.02, .16), (1.0, .08), (1.0, .08), (0, .08)], [gold(), enamel(ORANGE)], pick=lambda a, v, p: 1 if p[0] < .99 else 0), text('×2', china(), 1.35, (-.02, 0, .13), .2, .04)], -18, -10); studio(12, 0, 16, 100)


@icon
def cambio():
    a, b = arrow(1.2, .24, .62, pearl(), .42), arrow(1.2, .24, .62, mat('#8be9f2', .3), .42); a.location = (.08, .56, 0); b.location = (-.08, -.56, 0); b.rotation_euler = (0, 0, math.pi)
    stand([a, b], -18, -10); studio(12, 0, 16, 100)


@icon
def sorpresa(): stand([card(enamel(PINK), None, None, (.36, .06, -.16), -15), card(pearl(), '?', '#e0248c', (-.22, -.04, .1), 8)], -14, -10); studio(12, 0, 17, 100)


@icon
def cohete():
    b = lathe([(0, -.86), (0, -.86), (.42, -.86), (.56, -.4), (.6, .1), (.5, .66), (.42, .86)], [china()]); n = lathe([(.42, .86), (.42, .86), (.3, 1.12), (.14, 1.34), (0, 1.42)], [enamel(CORAL)]); parts = [b, n, ring(.415, .045, gold(), (0, 0, .87)), lathe([(0, -1.02), (.3, -1.02), (.36, -.94), (.36, -.84)], [ink()], 64)]
    parts += [ring(.24, .065, gold(), (0, -.555, .32), UP), ball((0, -.5, .32), .235, enamel(SKY), (1, .5, 1))]
    fin = lambda: plate([rounded([(.42, -.2), (1.0, -.72), (1.0, -1.16), (.4, -.8)], [.02, .16, .1, .02])], enamel(CORAL), .16, .06, (0, 0, 0), UP)
    for a in (0, 180, 262): parts.append(join([fin()], (0, 0, 0), (0, 0, math.radians(a))))
    f = [(x * .42, y * .55) for x, y in smooth_loop(FLAME, 8)]; parts += [plate([[(x, -y) for x, y in f][::-1]], enamel(MANGO), .4, .13, (0, 0, -1.42), UP, 10, True), plate([[(x * .5, -y * .55) for x, y in f][::-1]], mat('#fff2b8', .3), .2, .07, (0, -.22, -1.24), UP, 8, True)]
    join(parts, (-.06, 0, -.02), (math.radians(-10), math.radians(36), 0)); studio(12, 0, 19, 100, (0, 0, .02))


@icon
def carcel():
    q = lambda w, r: rounded([(-w, -w), (w, -w), (w, w), (-w, w)], r, 12); g = [plate([q(1.26, .34)], ink(), .3, .08, (0, 0, -.34)), plate([q(1.3, .36), q(1.02, .2)[::-1]], steel(), .5, .08), ball((0, -.06, -.1), .66, enamel(MANGO), (1, 1, .55))]
    g += [ball((s * .22, .08, .26), .085, ink(), (1, 1.2, .5)) for s in (1, -1)] + [join([wire([(-.24, -.44, .22), (-.1, -.3, .28), (.1, -.3, .28), (.24, -.44, .22)], .045, ink())])]
    for x in (-.52, 0, .52): c = lathe([(.1, -1.1), (.1, 1.1)], [steel()], 32); c.rotation_euler = UP; c.location = (x, 0, .1); g.append(c)
    stand(g, -20, -10); studio(12, 0, 16, 100)


@icon
def pasos():
    def shoe(s):
        o = smooth_loop([(0, 1.0), (.36, .84), (.44, .4), (.3, 0), (.26, -.16), (-.26, -.16), (-.32, .1), (-.42, .45), (-.32, .84)], 8); h = smooth_loop([(.25, -.36), (.26, -.7), (0, -.94), (-.26, -.7), (-.25, -.36)], 8); return [plate([o], pearl(), .3, .1, res=10), plate([h], pearl(), .3, .1, res=10)]
    stand([join(shoe(1), (-.55, -.42, 0), (0, 0, math.radians(8))), join(shoe(-1), (.55, .36, 0), (0, 0, math.radians(-8)))], -14, -14); studio(14, 0, 16, 100)


@icon
def vuelta():
    """La bandera de cuadros, con su onda."""
    W, H, nx, ny = 2.0, 1.4, 60, 36; bm = bmesh.new(); f = lambda i, j: (-.86 + W * i / nx, -.16 * math.sin(i / nx * 5.2) * (i / nx) ** .6, 1.2 - H * j / ny - .1 * (i / nx) ** 2); v = [[bm.verts.new(f(i, j)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx): bm.faces.new((v[j][i], v[j + 1][i], v[j + 1][i + 1], v[j][i + 1])).material_index = (i * 5 // nx + j * 4 // ny) % 2
    me = bpy.data.meshes.new('tela'); bm.to_mesh(me); bm.free(); o = link('tela', me, [china(), ink()]); s = o.modifiers.new('grosor', 'SOLIDIFY'); s.thickness = .09
    pole = lathe([(0, -1.45), (.085, -1.45), (.085, 1.28), (0, 1.28)], [gold()], 48, fine=1); pole.location = (-.92, 0, 0); join([o, pole, ball((-.92, 0, 1.36), .16, enamel(CORAL))], (0, 0, 0), (math.radians(-4), math.radians(7), math.radians(-12))); studio(10, 0, 17, 100)


@icon
def comer(): pawn(CORAL, (.34, .1, .1), 1.02, .04); join([pawn(SKY, (0, 0, 0), .84)], (-.66, -.62, -.62), (math.radians(20), math.radians(-82), math.radians(-14))); studio(20, 0, 17, 100, (-.05, 0, -.02))


@icon
def probable():
    parts = [box((2.2, 1.5, 1.3), china(), (0, 0, -.62), r=.14), box((2.36, 1.66, .26), enamel(SKY), (0, 0, .08), r=.1), box((1.3, .2, .06), ink(), (0, 0, .2), r=.025)]
    parts.append(join([plate([rounded([(-.52, -.75), (.52, -.75), (.52, .75), (-.52, .75)], .12)], enamel(MANGO), .1, .04), bar((-.24, .16), (-.06, -.04), .15, ink(), .08, .07), bar((-.06, -.04), (.27, .36), .15, ink(), .08, .07)], (0, 0, .72), (math.radians(90), math.radians(-5), 0)))
    parts.append(plate([star(.34, .5, 5, .06)], leaf(), .12, .04, (0, -.76, -.62), UP)); join(parts, rot=(0, 0, math.radians(-22))); studio(18, 0, 18, 100, (0, 0, .06))


def button(tone, down=0.):
    """Un pulsador: base de loza, aro de oro y la cúpula, que baja al apretarla."""
    lathe([(0, -.72), (0, -.72), (1.24, -.72), (1.34, -.62), (1.3, -.34), (1.14, -.16), (0, -.16)], [china()]); ring(1.02, .09, gold(), (0, 0, -.14)); lathe([(.95, -.2)] * 2 + [(r, z - down) for r, z in ((.95, .08), (.88, .34), (.68, .54), (.36, .66), (0, .7))], [enamel(tone)])


@icon
def reflejos(): button(GREEN); studio(28, 0, 17, 100, (0, 0, -.1))


# El del minijuego se ve desde más arriba, a pantalla completa: esperar, ya y apretado.
for _n, _c, _d in (('boton_espera', VIOLET, 0), ('boton_ya', GREEN, 0), ('boton_dado', GREEN, .3)):
    ICONS[_n] = (lambda c, d: lambda: (button(c, d), studio(56, 0, 17, 100, (0, 0, -.06))))(_c, _d)


@icon
def bomba():
    parts = [ball((0, 0, -.2), 1.06, mat('#221b52', .16)), lathe([(.0, .7), (.36, .7), (.38, .78), (.36, 1.0), (.3, 1.04), (0, 1.04)], [gold()], 64), wire([(0, 0, .98), (.02, 0, 1.24), (.3, 0, 1.44), (.62, 0, 1.24), (.84, 0, 1.36)], .06, mat('#f0dcae', .7))]
    s = join([plate([star(.42, .46, 7, .05)], enamel(CORAL), .14, .05), plate([star(.25, .5, 7, .03)], enamel(MANGO), .14, .05, (0, 0, .09))], (.92, -.02, 1.42), UP); parts.append(s); join(parts, (-.1, 0, -.1), (0, math.radians(10), 0)); studio(12, 0, 18, 100, (0, 0, .1))


@icon
def memoria():
    parts = [ball((0, 0, 0), 1.18, china()), join([lathe([(.7, .9), (.7, 1.0), (.62, 1.09), (.34, 1.2), (0, 1.23)], [mat('#0aa7b5', .15)]), lathe([(.36, 1.1), (.36, 1.18), (.24, 1.24), (0, 1.27)], [ink()]), ball((-.2, .2, 1.22), .13, pearl(), (1, 1, .4))], (0, 0, 0), (math.radians(98), 0, math.radians(-14)))]
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=64, radius=1.27); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < .5], context='VERTS'); me = bpy.data.meshes.new('párpado'); bm.to_mesh(me); bm.free(); lid = link('párpado', me, [enamel(VIOLET)]); s = lid.modifiers.new('grosor', 'SOLIDIFY'); s.thickness = .1; b = lid.modifiers.new('canto', 'BEVEL'); b.width = .035; b.segments = 5; lid.rotation_euler = (math.radians(12), 0, math.radians(-14)); parts.append(lid)
    join(parts); studio(8, 0, 17, 100, (0, 0, .03))


@icon
def minoria():
    parts = [lathe([(0, -1.35), (0, -1.35), (.72, -1.35), (.76, -1.26), (.5, -1.14), (.14, -1.04), (.08, -.8), (.08, .98), (.0, .98)], [gold()]), ball((0, 0, 1.12), .17, enamel(CORAL)), bar((-1.12, -.24), (1.12, .24), .13, gold(), .13)]
    parts[-1].rotation_euler = (math.radians(90), math.radians(-12), 0); parts[-1].location = (0, 0, .82)
    for s, m, z in ((-1, enamel(MANGO), .58), (1, china(), 1.05)):
        x = s * 1.08; parts.append(lathe([(0, -.3), (.28, -.26), (.5, -.06), (.54, .04), (.48, .04), (.3, -.1), (0, -.16)], [m])); parts[-1].location = (x, 0, z - 1.02)
        for dx, dy in ((-.48, 0), (.48, 0), (0, -.48)): parts.append(wire([(x, 0, z), (x + dx, dy, z - .98)], .018, steel()))
    parts += [ball((-1.2, -.1, -.36), .16, enamel(CORAL)), ball((-.92, -.08, -.36), .16, enamel(SKY)), ball((-1.06, .1, -.24), .16, enamel(GREEN)), ball((1.08, 0, .06), .16, enamel(VIOLET))]; join(parts, rot=(0, 0, math.radians(-14))); studio(14, 0, 18, 100, (0, 0, -.08))


@icon
def lluvia():
    coin((-.74, 0, .28), (math.radians(70), math.radians(16), math.radians(-24)), .56); coin((.76, .1, .5), (math.radians(64), math.radians(-20), math.radians(22)), .5); coin((.12, -.3, -.7), (math.radians(74), math.radians(-8), math.radians(-10)), .66)
    for x, z in ((-.9, 1.12), (.62, 1.3), (.08, .42)): b = lathe([(0, -.24), (.05, -.2), (.055, .2), (0, .24)], [china()], 32); b.location = (x, 0, z)
    studio(12, 0, 17, 100, (0, 0, .02))


@icon
def robin():
    g = []
    for x, c, a, dy in ((-.68, GREEN, 90, .14), (.68, CORAL, -90, -.14)): p = arrow(1.16, .24, .64, enamel(c), .44); p.rotation_euler = (0, 0, math.radians(a)); p.location = (x, dy, 0); g.append(p)
    stand(g, -18, -10); studio(12, 0, 16, 100)


@icon
def terremoto():
    crack = [(.1, 1.3), (-.22, .56), (.3, .2), (-.26, -.24), (.24, -.62), (-.04, -1.3)]; s = 1.28
    for d, m, r in ((-1, enamel(INDIGO), 7), (1, enamel(VIOLET), -7)):
        q = rounded([(d * s, -s), (d * s, s)] + crack, [.3, .3, .02, .03, .03, .03, .03, .02], 8)[::-d]; k = [(x * .9 + d * .1, y * .9) for x, y in q]
        join([plate([q], china(), .4, .06, (0, 0, -.12)), plate([k], m, .3, .06, (0, 0, .12))], (d * .17, .16 * d, .1 * d), (math.radians(80), math.radians(-r), math.radians(-12)))
    wire([(x * .9, -.2, y * .8) for x, y in crack], .06, enamel(MANGO)); studio(12, 0, 17, 100)


@icon
def marea():
    w = [(-1.42, -1.05), (1.42, -1.05), (1.42, -.5), (.86, -.42), (.5, -.1), (.52, .3), (.82, .42), (1.12, .22), (1.2, .52), (.96, .92), (.42, 1.1), (-.3, .92), (-.86, .36), (-1.22, -.4)]; q = smooth_loop(w, 8)
    f = [(-1.42, -1.05), (1.42, -1.05), (1.42, -.74), (.96, -.56), (.5, -.78), (.02, -.56), (-.46, -.78), (-.94, -.56), (-1.42, -.76)]; parts = [plate([q], enamel(SKY), .8, .2, res=12), plate([smooth_loop(f, 8)], enamel('#0f56d8'), .4, .12, (0, 0, .4), res=10)]
    foam = [(1.12, .3, .2), (1.2, .58, .17), (1.0, .88, .2), (.66, 1.06, .18), (.3, 1.12, .17), (-.06, 1.04, .14)]; parts += [ball((x, y, .22), r, china()) for x, y, r in foam]; stand(parts, -18, -10, at=(0, 0, .02)); studio(12, 0, 17, 100)


@icon
def taxi():
    y, w = enamel(MANGO), mat('#2a2580', .12); parts = [box((2.9, 1.25, .66), y, (0, 0, -.42), r=.24, seg=12), box((1.6, 1.12, .7), y, (-.06, 0, .16), r=.26, seg=12), box((1.24, 1.14, .4), w, (-.06, 0, .16), r=.1), box((1.66, .9, .4), w, (-.06, 0, .16), r=.1), box((.14, 1.17, .44), y, (-.06, 0, .16), r=.03), box((.56, .3, .24), china(), (-.06, 0, .6), r=.08)]
    for x in (-.86, .86):
        for s in (1, -1): parts += [join([ring(.24, .13, ink(), (0, 0, 0)), lathe([(0, -.1), (.17, -.1), (.17, .08), (0, .1)], [steel()], 48)], (x, s * .6, -.74), (math.radians(-90 * s), 0, 0))]
    for i in range(13): parts.append(box((.17, .04, .12), ink() if i % 2 else china(), (-1.02 + .17 * i, -.625, -.33), r=.01))
    parts += [box((.08, .26, .16), mat('#fff6d0', .2), (1.42, y_, -.34), r=.03) for y_ in (-.4, .4)]; join(parts, (0, 0, .12), (0, 0, math.radians(-30))); studio(17, 0, 19, 100, (0, 0, -.02))


@icon
def cumple():
    parts = [lathe([(0, -1.12), (0, -1.12), (1.3, -1.12), (1.38, -1.04), (1.3, -.96), (0, -.96)], [mat(LILA, .3)]), lathe([(0, -.96), (0, -.96), (1.02, -.96), (1.06, -.9), (1.06, .1), (.98, .2), (0, .22)], [enamel(PINK)]), lathe([(1.0, -.02), (1.1, .0), (1.12, .12), (1.04, .25), (.8, .3), (0, .3)], [china()])]
    for k in range(12): a = TAU * k / 12; h = (.34, .2, .27)[k % 3]; parts.append(wire([(1.04 * math.sin(a), -1.04 * math.cos(a), .12), (1.07 * math.sin(a), -1.07 * math.cos(a), .02), (1.06 * math.sin(a), -1.06 * math.cos(a), -h)], .13, china()))
    for x, y_, c in ((-.5, .1, SKY), (0, -.16, GREEN), (.5, .1, VIOLET)): parts += [lathe([(0, .28), (.08, .28), (.08, .82), (0, .84)], [enamel(c)], 32, fine=1), lathe([(0, .86), (.1, .98), (.09, 1.08), (.03, 1.24), (0, 1.28)], [mat('#ffb000', .3)], 32)]; parts[-1].location = parts[-2].location = (x, y_, 0)
    join(parts, (0, 0, -.06)); studio(18, 0, 18, 100, (0, 0, .02))


@icon
def invita():
    v = enamel(VIOLET); parts = [box((2.4, .8, 1.66), v, (0, 0, -.34), r=.24, seg=12), box((2.44, .86, .1), mat('#a37cff', .3), (0, 0, .22), r=.04), box((.92, .9, .62), mat('#a37cff', .3), (.86, -.04, -.34), r=.2, seg=12), join([lathe([(0, 0), (.17, 0), (.17, .08), (.1, .12), (0, .12)], [gold()], 48)], (.7, -.49, -.34), UP)]
    join(parts, rot=(math.radians(-5), 0, math.radians(-18))); coin((-.5, .1, .66), (math.radians(78), math.radians(-14), math.radians(-18)), .52); coin((.36, .16, .74), (math.radians(78), math.radians(12), math.radians(-18)), .5); studio(13, 0, 18, 100, (0, 0, -.04))
