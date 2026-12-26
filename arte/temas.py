"""Los temas de la partida: el globo de esmalte, la isla, el cine, el gramófono, el televisor, los balones y el abanico de cartas."""
import numpy as np, shapely
from partida import *

# Contornos a mano alzada, en grados (longitud, latitud).
LAND = {
    'norte': [(-168, 66), (-156, 71), (-140, 70), (-125, 70), (-110, 68), (-95, 72), (-84, 69), (-88, 64), (-94, 60), (-92, 57), (-82, 55), (-80, 51), (-78, 55), (-77, 60), (-74, 62), (-66, 59), (-60, 55), (-56, 52), (-61, 50), (-66, 49), (-64, 46), (-61, 45), (-67, 44), (-70, 42), (-74, 40), (-76, 36), (-81, 31), (-80, 25.5), (-82.5, 28), (-85, 30), (-90, 29.5), (-97, 27), (-97, 21), (-94, 18), (-91, 19), (-89, 21.5), (-86.5, 20.5), (-88.5, 16), (-83, 15), (-83, 10), (-78, 9.5), (-77, 7), (-81, 6.5), (-85, 9.5), (-88, 12.5), (-94, 15.5), (-105, 19.5), (-110, 26), (-117, 33), (-122, 37), (-124.5, 42), (-124, 48), (-131, 54), (-138, 59), (-148, 60.5), (-156, 57), (-164, 54), (-158, 59), (-166, 62)],
    'sur': [(-78, 8), (-72, 12), (-62, 10.5), (-52, 5), (-50, 0), (-44, -2.5), (-35, -6), (-37.5, -12), (-39, -18), (-42, -23), (-48, -27), (-53, -33), (-57, -37), (-62, -40), (-65, -44), (-66, -49), (-68, -54), (-73, -53), (-75, -47), (-73, -38), (-71, -30), (-70, -19), (-76, -14), (-81, -6), (-80, 0), (-78, 3)],
    'africa': [(-6, 35.5), (3, 37), (10, 37), (11, 33), (20, 31), (25, 32), (32, 31), (35, 27), (38, 20), (43, 12), (51, 12), (48, 6), (41, -2), (39, -7), (41, -15), (35, -20), (35, -25), (31, -30), (26, -34), (19, -35), (16, -28), (12, -18), (13, -9), (9, -1), (9, 4), (4, 6), (-4, 5), (-8, 4.5), (-13, 9), (-17, 14), (-17, 21), (-13, 27), (-10, 31)],
    'eurasia': [(-9, 43.5), (-9.5, 37), (-4, 36.5), (0, 39), (3, 42.5), (8, 44), (12, 43), (16, 39.5), (18, 40.5), (13, 45), (19, 42), (21, 37), (24, 38), (25, 40.5), (28, 37), (36, 36), (35, 31), (35, 28), (43, 13), (52, 17), (59, 22), (56, 26), (50, 29), (57, 27), (67, 25), (72, 20), (77, 8), (80, 15), (88, 21), (95, 16), (98, 9), (103, 1), (104, 10), (108, 14), (108, 21), (117, 24), (122, 30), (120, 37), (127, 35), (130, 43), (140, 50), (156, 52), (163, 58), (178, 64), (178, 69), (140, 72), (100, 77), (68, 70), (44, 67), (28, 71), (15, 68), (5, 62), (6, 58.5), (11, 59), (13, 56), (17, 58), (18, 61), (22, 65), (25, 64), (22, 60.5), (28, 60), (22, 57), (19, 54.5), (10, 54.5), (9, 57), (8, 54), (3, 51.5), (-3, 48.5), (-1, 45), (-2, 43.5)],
    'groenlandia': [(-46, 60), (-40, 65), (-23, 70), (-20, 77), (-32, 83), (-58, 82), (-70, 78), (-56, 71), (-52, 64)],
    'islandia': [(-24, 66), (-16, 67), (-13, 65), (-19, 63)], 'bretana': [(-5, 50), (1.5, 51.5), (0, 54.5), (-3, 59), (-7, 57), (-4, 54)], 'madagascar': [(44, -25), (47.5, -25), (50.5, -15), (44, -17)],
    'antillas': [(-85, 22.5), (-79, 23.5), (-73, 20.3), (-68.500, 19.5), (-72, 17.8), (-77, 19.7), (-82, 21.5)],
}
sphere = lambda lon, lat, R: (R * math.cos(math.radians(lat)) * math.sin(math.radians(lon)), -R * math.cos(math.radians(lat)) * math.cos(math.radians(lon)), R * math.sin(math.radians(lat)))


def globe(R=1.24, lon=-38, lat=16):
    """Esmalte alveolado: el mar y la tierra se funden por separado, con un hilo de oro en cada costa."""
    lands = {k: Polygon(v).buffer(2.2, quad_segs=6).buffer(-3.2, quad_segs=6).buffer(1.6, quad_segs=6).buffer(0) for k, v in LAND.items()}
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=8, radius=R); o = bpy.context.object; me = o.data; n = len(me.vertices)
    co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); la = np.degrees(np.arcsin(np.clip(co[:, 2] / R, -1, 1))); lo = np.degrees(np.arctan2(co[:, 0], -co[:, 1]))
    pts = shapely.points(lo, la); h = np.zeros(n); inside = np.zeros(n, bool)
    for g in lands.values():
        i = shapely.contains_xy(g, lo, la); d = shapely.distance(g.boundary, pts[i]); t = np.clip(d / 3.2, 0, 1); h[i] = t * t * (3 - 2 * t); inside |= i
    me.vertices.foreach_set('co', (co * (1 + h * .035)[:, None]).ravel())
    ice = la > 79 - 3 * np.sin(np.radians(lo * 3))
    for m in (enamel(SKY), enamel(GREEN), china()): me.materials.append(m)
    tri = np.empty(len(me.polygons) * 3, int); me.polygons.foreach_get('vertices', tri); tri = tri.reshape(-1, 3); me.polygons.foreach_set('material_index', np.where(ice[tri].sum(1) > 1, 2, np.where(inside[tri].sum(1) > 1, 1, 0))); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update()
    parts = [o]
    for g in lands.values():
        for p in getattr(g, 'geoms', [g]): L = p.exterior.length; parts.append(wire([sphere(*p.exterior.interpolate(L * i / max(12, int(L / 1.6)), normalized=False).coords[0], R + .008) for i in range(max(12, int(L / 1.6)))], .0165, gold(), True))
    return join([join(parts, rot=(0, 0, math.radians(-lon)))], rot=(math.radians(lat), 0, 0))


def plane():
    """Un avioncito de loza y esmalte, con la nariz hacia +x."""
    b = lathe([(0, -.62), (0, -.62), (.07, -.56), (.15, -.2), (.17, .2), (.13, .46), (0, .6)], [china()], 48); b.rotation_euler = (0, math.radians(90), 0); up = rounded([(-.02, .06), (.24, .06), (-.06, .86), (-.24, .86)], .04); r = enamel(CORAL)
    return [b, plate([up], r, .06, .026), plate([[(x, -y) for x, y in up][::-1]], r, .06, .026), plate([rounded([(-.58, 0), (-.36, 0), (-.5, .34), (-.62, .34)], .03)], r, .06, .026, (0, 0, .1), UP), plate([rounded([(-.6, -.34), (-.5, -.34), (-.38, 0), (-.5, .34), (-.6, .34)], .03)], r, .05, .022, (0, 0, .03)), ball((.34, 0, .09), .1, mat('#2a2580', .12), (1, .8, .7))]


@icon
def mundo():
    globe(); t = (math.radians(13), math.radians(-19), 0); R = 1.8; ring(R, .042, gold(), rot=t)
    a = math.radians(-58); q = Euler(t).to_matrix(); at = q @ Vector((R * math.cos(a), R * math.sin(a), 0)); fly = q @ Vector((-math.sin(a), math.cos(a), 0)); n = q @ Vector((0, 0, 1)); m = Matrix((fly, n.cross(fly), n)).transposed()
    join(plane(), at, m.to_euler(), .86); studio(10, 0, 19, 150)


@icon
def cuba():
    g = [lathe([(0, -1.12), (0, -1.12), (1.5, -1.12), (1.62, -1.02), (1.6, -.86), (1.5, -.8), (0, -.8)], [enamel(SKY)]), ring(1.6, .045, gold(), (0, 0, -1.0)), lathe([(0, -.84), (0, -.84), (1.3, -.84), (1.22, -.72), (.8, -.6), (0, -.54)], [mat('#ffdf9e', .5, coat=.3)])]
    for i in range(26): a = TAU * i / 26; g.append(ball((1.32 * math.cos(a), 1.32 * math.sin(a), -.8), .085 + .03 * (i % 3), china(), (1, 1, .55)))
    trunk = [(-.62, .34, -.7), (-.66, .32, -.2), (-.58, .3, .35), (-.38, .28, .86)]; g.append(wire(trunk, .15, mat('#a65a26', .4), taper=[1.25, 1, .85, .72]))
    for k in range(9): t = k / 8; i = min(2, int(t * 3)); f = t * 3 - i; p, q = Vector(trunk[i]), Vector(trunk[i + 1]); c = p.lerp(q, f); g.append(ring(.145 - .055 * t, .028, mat('#7c3c14', .4), c, (0, math.radians(-4 + 22 * t), 0)))
    top = Vector((-.36, .28, .9)); leaf_ = [(0, 0), (.2, .13), (.55, .19), (.9, .14), (1.12, 0), (.9, -.14), (.55, -.19), (.2, -.13)]
    for k in range(8): g.append(frond(top, TAU * k / 8 + .25, 1.12 - .12 * (k % 2), .5 + .22 * (k % 2), GREEN if k % 2 else '#0a8f4e'))
    for x, y in ((-.13, -.12), (.12, -.13), (0, .1)): g.append(ball(top + Vector((x, y, -.12)), .12, mat('#7c3c14', .3)))
    g.append(join(car(), (.22, -.44, -.36), (0, 0, math.radians(-24)), .6)); join(g, (0, 0, .06), (0, 0, 0)); studio(17, 0, 20, 180, (0, 0, -.02))


def frond(at, turn, L, drop, color):
    """Una penca: sale hacia arriba, cae y se afina, con el nervio marcado."""
    bm = bmesh.new(); N, W = 26, 8; rows = []
    for i in range(N + 1):
        t = i / N; x = L * t; z = .34 * math.sin(t * math.pi * .62) * L - drop * t ** 2.2; w = .25 * L * math.sin(math.pi * min(1, .1 + t * .9)) ** .72 * (1 if i % 2 else .8)
        rows.append([bm.verts.new((x, w * (j / W * 2 - 1), z - .28 * w * abs(j / W * 2 - 1) ** 1.4)) for j in range(W + 1)])
    for i in range(N):
        for j in range(W): bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
    me = bpy.data.meshes.new('penca'); bm.to_mesh(me); bm.free(); o = link('penca', me, [enamel(color)]); s = o.modifiers.new('grosor', 'SOLIDIFY'); s.thickness = .05; s.offset = 0; b = o.modifiers.new('canto', 'BEVEL'); b.width = .018; b.segments = 3
    o.location = at; o.rotation_euler = (0, 0, turn); return o


def car():
    """Un clásico de los cincuenta: larga la nariz, aletas detrás, techo blanco y cromados."""
    r, w, glass, st = enamel(CORAL), china(), mat('#2a2580', .12), steel(); p = [box((3.3, 1.36, .5), r, (0, 0, -.3), r=.24, seg=12), box((3.36, 1.2, .16), w, (0, 0, -.42), r=.07), box((1.2, 1.24, .36), r, (1.02, 0, -.06), r=.17, seg=12), box((1.0, 1.24, .32), r, (-1.14, 0, -.08), r=.15, seg=12), box((1.5, 1.08, .48), glass, (-.14, 0, .22), r=.2, seg=12), box((1.2, 1.12, .17), w, (-.2, 0, .44), r=.085, seg=10)]
    for x in (-.78, -.08, .56): p.append(box((.085, 1.13, .44), w, (x, 0, .22), (0, math.radians(0 if abs(x) < .3 else (-20 if x > 0 else 18)), 0), .035))
    for s in (1, -1): p += [plate([rounded([(-1.72, -.16), (-.7, -.1), (-1.0, .1), (-1.7, .34)], [.05, .05, .1, .06])], r, .16, .07, (0, s * .56, 0), UP), ball((1.62, s * .46, -.12), .17, mat('#fff6d0', .2), (.55, 1, 1)), ring(.17, .035, st, (1.64, s * .46, -.12), (0, math.radians(90), 0)), ball((-1.66, s * .52, -.12), .1, enamel('#d2123a'), (.6, 1, 1))]
    p += [box((.16, 1.3, .15), st, (1.66, 0, -.42), r=.07), box((.16, 1.3, .15), st, (-1.68, 0, -.42), r=.07), box((.1, .56, .16), st, (1.64, 0, -.16), r=.04)]
    for x in (-1.0, 1.02):
        for s in (1, -1): p += [join([ring(.25, .125, ink(), (0, 0, 0)), ring(.235, .05, w, (0, 0, .1)), lathe([(0, -.1), (.17, -.1), (.17, .1), (0, .13)], [st], 48)], (x, s * .62, -.54), (math.radians(-90 * s), 0, 0))]
    return p


@icon
def mezcla():
    def big(m, face, at, roll): q = lambda w, h, r: rounded([(-w, -h), (w, -h), (w, h), (-w, h)], r, 12); return join([plate([q(.78, 1.08, .2)], china(), .16, .05), plate([q(.66, .96, .13)], m, .06, .02, (0, 0, .075)), *face], at, (0, 0, math.radians(roll)))
    small = globe(.46, -50, 10); small.location = (.13, .2, .3); small.rotation_euler = (math.radians(-80), 0, 0)
    sun = [plate([star(.5, .56, 5, .08)], leaf(), .22, .07, (-.13, .2, .16), res=10)]
    stand([big(enamel(CORAL), sun, (-1.06, -.16, -.2), 21), big(enamel(INDIGO), [small], (1.06, -.16, -.2), -21), big(enamel(MANGO), [text('?', ink(), 1.5, (0, -.02, .16), .14, .035)], (0, .14, .1), 0)], -8, -8, at=(0, .3, .08))
    d = die((0, 0, math.radians(28))); join(d if isinstance(d, (list, tuple)) else [d], (.7, -1.0, -.98), (0, 0, 0), .42); studio(12, 0, 19, 150)


def slate():
    """La claqueta, con la pala abierta. Mira hacia +z."""
    q = lambda w, h, r, y=0: rounded([(-w, y - h), (w, y - h), (w, y + h), (-w, y + h)], r, 10); i, w = ink(), china()
    def stick(at, turn, flip):
        s = [plate([q(1.36, .2, .08)], i, .3, .07)]
        for k in range(4): x = -1.14 + .62 * k; a, b = (.16, 0) if flip else (0, .16); s.append(plate([rounded([(x + a, -.16), (x + .26 + a, -.16), (x + .26 + b, .16), (x + b, .16)], .02)], w, .05, .02, (0, 0, .15)))
        return join(s, at, (0, 0, math.radians(turn)))
    hinge = (-1.18, .72, 0); arm = join([stick((1.18, .2, 0), 0, True)], hinge, (0, 0, math.radians(21)))
    face = [plate([q(1.36, .84, .16, -.36)], i, .3, .07), plate([star(.4, .52, 5, .07)], leaf(), .14, .05, (-.72, -.42, .17)), *[bar((-.08, y), (x, y), .11, pearl(), .06, .15) for y, x in ((-.12, 1.02), (-.42, 1.02), (-.72, .56))]]
    return [*face, stick((0, .52, 0), 0, False), arm, join([lathe([(0, 0), (0, 0), (.13, 0), (.13, .05), (.08, .09), (0, .09)], [gold()], 48)], (-1.18, .62, .16))]


def popcorn(at, k=1.):
    """Un cubo de palomitas a rayas, rebosando."""
    rnd = random.Random(4); r, w, corn, butter = enamel(CORAL), china(), mat('#fff0cb', .42, coat=.35, sss=.2), mat('#ffd35c', .4, coat=.4)
    p = [lathe([(0, -1), (0, -1), (.56, -1), (.6, -.96), (.82, .4), (.82, .4), (.76, .4), (.7, .1), (0, .1)], [r, w], 160, lambda a, t, q: int(a * 16) % 2, 3), ring(.8, .045, w, (0, 0, .4))]
    for i in range(46):
        f = math.sqrt((i + .5) / 46); a = i * 2.39996; x, y, z = .74 * f * math.cos(a), .74 * f * math.sin(a), .42 + .46 * (1 - f * f) + rnd.uniform(-.04, .05); s = rnd.uniform(.85, 1.15)
        for _ in range(4): d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.6, 1))).normalized() * .085 * s; p.append(ball((x + d.x, y + d.y, z + d.z), .098 * s, corn))
        p.append(ball((x, y, z + .03), .062, butter))
    return join(p, at, (0, math.radians(5), 0), k)


@icon
def cine():
    spool = lambda z: plate([circle(1.0), circle(.13), *[circle(.25, .57 * math.cos(TAU * i / 5 + .31), .57 * math.sin(TAU * i / 5 + .31)) for i in range(5)]], leaf(), .13, .05, (0, 0, z), res=10)
    stand([spool(.16), spool(-.16), join([lathe([(0, -.12), (0, -.12), (.8, -.12), (.8, .12), (.8, .12), (0, .12)], [ink()])])], -10, -6, 0, .94, (.84, .72, .72))
    stand(slate(), -14, -8, -4, 1.06, (-.3, 0, .06)); popcorn((1.06, -1.0, -.62), .74); studio(11, 0, 19, 150, (.06, 0, .1))


@icon
def series():
    up = (math.radians(90), 0, 0); r, w, g = enamel(CORAL), china(), gold()
    p = [box((3.0, 1.15, 2.06), r, r=.42, seg=14), box((1.98, .3, 1.58), w, (-.34, -.5, 0), r=.13, seg=10), box((1.76, .26, 1.36), mat('#2f2a9c', .1), (-.34, -.57, 0), r=.12, seg=10), plate([rounded([(-.32, -.42), (.46, 0), (-.32, .42)], .12)], enamel(MANGO), .2, .075, (-.36, -.74, 0), up, res=12)]
    for z in (.5, .06): p.append(join([lathe([(0, 0), (0, 0), (.2, 0), (.22, .05), (.2, .17), (.13, .2), (0, .2)], [g], 48), bar((0, -.1), (0, .1), .05, ink(), .05, .2)], (1.04, -.56, z), (math.radians(90), 0, math.radians(0))))
    for z in (-.36, -.52, -.68): p.append(bar((.86, z), (1.22, z), .07, ink(), .06, 0)); o = p[-1]; o.location = (1.04, -.58, z); o.rotation_euler = up
    for s in (1, -1): p += [wire([(s * .08, .1, .95), (s * .4, .1, 1.35), (s * .86, .1, 1.94)], .05, steel()), ball((s * .88, .1, 1.97), .13, enamel(MANGO)), join([lathe([(0, -.42), (.07, -.42), (.09, -.36), (.15, 0), (.15, 0)], [g], 48)], (s * .98, -.1, -.98), (0, math.radians(-s * 13), 0))]
    p.append(lathe([(0, .98), (0, .98), (.34, .98), (.3, 1.08), (.14, 1.14), (0, 1.15)], [g], 64)); p[-1].location = (0, .1, 0)
    join(p, (-.12, .1, .0), (math.radians(-5), 0, math.radians(-15)))
    q = lambda a, b, c: rounded([(-a, -b), (a, -b), (a, b), (-a, b)], c, 10); m = [plate([q(.3, .74, .17)], ink(), .24, .08, res=10), join([lathe([(0, 0), (0, 0), (.1, 0), (.1, .04), (.06, .06), (0, .06)], [enamel(CORAL)], 32)], (0, .52, .1)), join([lathe([(0, 0), (0, 0), (.17, 0), (.17, .04), (.12, .06), (0, .06)], [w], 48)], (0, .16, .1))]
    for i, c in enumerate((MANGO, SKY, GREEN, WHITE, WHITE, WHITE)): m.append(ball((-.11 + .22 * (i % 2), -.18 - .2 * (i // 2), .12), .062, enamel(c), (1, 1, .55)))
    stand(m, 14, -14, -14, 1., (1.36, -1.02, -.66)); studio(10, 0, 19, 150, (.08, 0, .16))


def horn(R=1.2, L=1.7, petals=8):
    """La bocina, abierta en pétalos, con un nervio de oro entre uno y otro. Sale de (0, 0, 0) hacia +z."""
    N, H = petals * 24, 60; bm = bmesh.new()
    at = lambda a, t: ((lambda r, z: (r * math.cos(a), r * math.sin(a), z))((.09 + .15 * t + (R - .24) * t ** 3.1) * (1 + .075 * t ** 6 * math.cos(petals * a)), L * t - .1 * t ** 8 * (1 - math.cos(petals * a))))
    rows = [[bm.verts.new(at(TAU * i / N, j / H)) for i in range(N)] for j in range(H + 1)]
    for j in range(H):
        for i in range(N): bm.faces.new((rows[j][i], rows[j][(i + 1) % N], rows[j + 1][(i + 1) % N], rows[j + 1][i]))
    me = bpy.data.meshes.new('bocina'); bm.to_mesh(me); bm.free(); o = link('bocina', me, [enamel(CORAL)]); s = o.modifiers.new('grosor', 'SOLIDIFY'); s.thickness = .035; s.offset = 0
    ribs = [wire([(lambda q: (q[0], q[1], q[2] + .015))(at(TAU * (k + .5) / petals, .3 + .7 * i / 9)) for i in range(10)], .016, gold(), taper=[.5] + [1] * 9) for k in range(petals)]
    return [o, *ribs, wire([at(TAU * i / 160, 1) for i in range(160)], .045, gold(), True), ring(.105, .04, gold(), (0, 0, .02))]


def note(color, pair=False):
    """Una nota, o dos unidas. Mira hacia +z."""
    m = enamel(color); head = lambda x, y: join([ball((0, 0, 0), .2, m, (1.22, .9, .7))], (x, y, 0), (0, 0, math.radians(24)))
    if pair: return [head(-.36, -.5), head(.36, -.34), bar((-.16, -.46), (-.16, .42), .085, m, .1), bar((.56, -.3), (.56, .58), .085, m, .1), plate([rounded([(-.2, .3), (.6, .46), (.6, .7), (-.2, .54)], .03)], m, .13, .04)]
    return [head(0, -.5), bar((.2, -.46), (.2, .5), .085, m, .1), plate([rounded([(.16, .54), (.16, .22), (.44, .06), (.52, -.16), (.6, .08), (.46, .28)], [.03, .03, .1, .02, .1, .1])], m, .12, .04)]


@icon
def musica():
    g = gold(); base = [box((2.3, 2.0, .56), enamel(INDIGO), (0, 0, -1.1), r=.13, seg=10), box((2.42, 2.12, .13), g, (0, 0, -1.36), r=.055), box((2.36, 2.06, .1), g, (0, 0, -.82), r=.045), *[ball((x, y, -1.5), .14, g) for x in (-.95, .95) for y in (-.8, .8)], plate([star(.21, .52, 5, .035)], leaf(), .1, .035, (-.1, -1.02, -1.1), (math.radians(90), 0, 0))]
    disc = [lathe([(0, -.05), (0, -.05), (.92, -.05), (.95, 0), (.92, .05), (.92, .05), (0, .05)], [mat('#120d30', .16)]), *[ring(r, .011, mat('#3a3370', .2), (0, 0, .052)) for r in (.46, .54, .62, .7, .78, .86)], lathe([(0, .05), (0, .05), (.34, .05), (.34, .075), (0, .075)], [enamel(CORAL)], 64), ring(.34, .016, g, (0, 0, .07)), ball((0, 0, .1), .05, g)]
    base.append(join(disc, (-.12, -.08, -.68)))
    # El brazo sale de atrás, sube y entra en la bocina; la aguja baja al disco.
    mouth = Vector((.42, .5, .34)); aim = Vector((-.46, -.92, .42)).normalized()
    base += [lathe([(0, -.78), (0, -.78), (.24, -.78), (.24, -.7), (.13, -.62), (.12, -.5)], [g], 48), wire([(.72, .72, -.6), (.72, .74, -.1), (.68, .72, .22), (.56, .62, .32), tuple(mouth)], .1, g), wire([(.7, .72, -.44), (.62, .5, -.3), (.34, .1, -.36), (.16, -.12, -.44)], .05, g), join([lathe([(0, -.05), (0, -.05), (.15, -.05), (.17, 0), (.15, .05), (.15, .05), (0, .05)], [g], 48)], (.12, -.16, -.46), (math.radians(80), 0, math.radians(35))), wire([(1.15, -.2, -1.1), (1.38, -.2, -1.1), (1.42, -.2, -1.1), (1.42, -.2, -.74), (1.5, -.2, -.72)], .045, g), ball((1.56, -.2, -.72), .12, enamel(CORAL))]
    base[-6].location = (.72, .72, 0); h = join(horn(), mouth, aim.to_track_quat('Z', 'Y').to_euler()); base.append(h)
    join(base, (.1, 0, -.08), (0, 0, math.radians(-20)))
    stand(note(VIOLET, True), -12, -6, 6, .8, (1.42, -.3, 1.02)); stand(note(VIOLET), 10, -6, -12, .66, (-1.62, -.6, -.2)); studio(14, 0, 20, 150, (.02, 0, .02))


def skin(R, relief, mats, sub=7):
    """Una bola con relieve. `relief(puntos)` da cuánto sube cada punto y de qué material es."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); o = bpy.context.object; me = o.data; co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); co /= np.linalg.norm(co, axis=1)[:, None]
    me.vertices.foreach_set('co', (co * (R * (1 + relief(co)[0]))[:, None]).ravel())
    for m in mats: me.materials.append(m)
    tri = np.empty(len(me.polygons) * 3, int); me.polygons.foreach_get('vertices', tri); c = co[tri.reshape(-1, 3)].mean(1); c /= np.linalg.norm(c, axis=1)[:, None]
    me.polygons.foreach_set('material_index', relief(c)[1]); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.update(); return o


def football(R=1.):
    """Veinte hexágonos y doce pentágonos, cada gajo hinchado y cosido al de al lado."""
    g = (1 + 5 ** .5) / 2; five = np.array([v for s in (1, -1) for t in (g, -g) for v in ((0, s, t), (s, t, 0), (t, 0, s))]); five /= np.linalg.norm(five, axis=1)[:, None]; near = five @ five.T > .4
    six = np.array([five[i] + five[j] + five[k] for i in range(12) for j in range(i) for k in range(j) if near[i, j] and near[j, k] and near[i, k]]); six /= np.linalg.norm(six, axis=1)[:, None]; faces = np.vstack((five / 2.32744, six / 2.26728))
    def relief(p): v = p @ faces.T; q = np.sort(v, 1); t = np.clip((q[:, -1] - q[:, -2]) / .02, 0, 1); return -.045 * (1 - t) ** 2, (v.argmax(1) >= 12).astype(int)
    return skin(R, relief, [ink(), china()])


def basketball(R=1.):
    def relief(p):
        d = np.minimum.reduce([np.abs(p[:, 0]), np.abs(p[:, 2]), np.abs(np.abs(p[:, 0]) - math.cos(math.radians(47)))]); return -.03 * np.clip(1 - d / .034, 0, 1) ** .6, (d < .024).astype(int)
    return skin(R, relief, [mat('#ff7410', .36, coat=.7), ink()], 8)


def tennis(R=1.):
    f = lambda t: Vector((.72 * math.cos(t) + .28 * math.cos(3 * t), .72 * math.sin(t) - .28 * math.sin(3 * t), .9 * math.sin(2 * t))).normalized() * R * .995
    return [ball((0, 0, 0), R, mat('#d8f020', .62, coat=.25)), wire([tuple(f(TAU * i / 90)) for i in range(90)], R * .05, china(), True)]


def cup():
    """Una copa de oro con su peana, para detrás de los balones."""
    g = gold(); p = [lathe([(0, -.42), (0, -.42), (.2, -.42), (.52, -.22), (.8, .14), (.92, .6), (.95, 1.06), (1.02, 1.12), (1.02, 1.2), (.94, 1.24), (.88, 1.18), (.84, 1.02), (.8, .6), (.62, .2), (0, 0)], [g]), lathe([(.42, -1), (.4, -.94), (.24, -.82), (.13, -.68), (.13, -.6), (.22, -.55), (.22, -.48), (.13, -.44), (.13, -.36)], [g]), lathe([(0, -1.42), (0, -1.42), (.72, -1.42), (.78, -1.36), (.78, -1.3), (.68, -1.08), (.62, -1.0), (.62, -1.0), (0, -.98)], [ink()])]
    for s in (1, -1): p.append(wire([(s * .86, 0, .98), (s * 1.12, 0, 1.06), (s * 1.46, 0, .92), (s * 1.42, 0, .42), (s * 1.02, 0, .1), (s * .62, 0, -.06)], .085, g, taper=[.9, 1, 1.15, 1.1, .95, .8]))
    return [*p, plate([star(.42, .5, 5, .09)], enamel(CORAL), .2, .075, (0, -.93, .56), (math.radians(99), 0, 0))]


@icon
def deportes():
    join(cup(), (.02, .95, .42), (0, 0, math.radians(-6)), 1.02)
    join([football(1.0)], (-.82, -.35, -.62), (math.radians(8), math.radians(-14), math.radians(12))); join([basketball(.94)], (.98, -.2, -.6), (math.radians(14), math.radians(20), math.radians(-24)))
    join(tennis(.44), (.12, -1.2, -1.0), (math.radians(30), math.radians(24), 0)); studio(13, 0, 20, 150, (.05, 0, .08))
