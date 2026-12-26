"""Los temas de la partida: el globo de esmalte, la isla y el abanico de cartas."""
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
