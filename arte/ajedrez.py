"""python ajedrez.py <carpeta> <piezas|tablero> [muestras] [px] [cuáles] [elevación]   Las piezas del ajedrez y su tablero.

Una casilla mide 1. Las piezas se tornean, menos la cabeza del caballo, que se esculpe con volúmenes que se funden.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parchis import *
import numpy as np

E = 50


def boxwood():
    """Marfil para las blancas: cálido, con algo de luz por dentro."""
    m = mat('#f4e6c8', .3, 0, 1., .12, name='boj'); nt = m.node_tree
    if 'veta' in nt.nodes: return m
    co, sc, no, ra = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeMapping'), nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeValToRGB')
    no.name = 'veta'; sc.inputs['Scale'].default_value = (5, 5, .9); no.inputs['Scale'].default_value = 2.4; no.inputs['Detail'].default_value = 4; no.inputs['Distortion'].default_value = .4
    e = ra.color_ramp.elements; e[0].position = .3; e[0].color = lin('#efdcb8'); e[1].position = .75; e[1].color = lin('#f9edd6')
    nt.links.new(co.outputs['Object'], sc.inputs[0]); nt.links.new(sc.outputs[0], no.inputs[0]); nt.links.new(no.outputs[0], ra.inputs[0]); nt.links.new(ra.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


blackwood = lambda: mat('#241a1c', .3, 0, 1., name='ébano de torno')
WOOD = [boxwood, blackwood]
# El oro de los remates: con poco espejo, para que no refleje la mesa y se quede pardo.
glint = lambda: mat('#ffbf3a', .3, .5, .7, name='oro de remate')


def arc(r, z, a, b, n=9, x=0.):
    """Trozo de circunferencia, en grados desde abajo: 0 es el polo de abajo y 180 el de arriba."""
    return [(x + r * math.sin(math.radians(a + (b - a) * i / (n - 1))), z - r * math.cos(math.radians(a + (b - a) * i / (n - 1)))) for i in range(n)]


def foot(R):
    """La basa: un canto grueso, un escalón y la curva que sube al fuste."""
    return [(0, 0), (R - .03, 0), (R - .03, 0), (R - .006, .012), (R, .04), (R, .085), (R - .012, .115), (R - .045, .132), (R - .045, .132), (R - .05, .15), (R - .065, .172), (R - .1, .195)]


def collar(R, z, h=.05):
    """El anillo del cuello."""
    return ring(R, h / 2, brass(), (0, 0, z))


def carved(o, cutters):
    """Le quita a la pieza lo que ocupen esos cuerpos."""
    for c in cutters:
        b = o.modifiers.new('talla', 'BOOLEAN'); b.object = c; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; b.material_mode = 'TRANSFER'; c.hide_render = True; c.hide_set(True)
    return o


def pawn(m):
    R = .3
    lathe(foot(R) + [(.15, .27), (.118, .36), (.108, .46), (.112, .52), (.112, .52), (.17, .535), (.19, .555), (.19, .575), (.17, .595), (.1, .612), (.1, .612)] + arc(.182, .77, 34, 180, 14), [m()])
    collar(R - .052, .142, .035)


def rook(m):
    R = .335
    o = lathe(foot(R) + [(.21, .27), (.183, .4), (.176, .54), (.186, .66), (.2, .7), (.2, .7), (.238, .722), (.248, .75), (.238, .778), (.215, .79), (.215, .79), (.225, .81), (.262, .85), (.272, .885), (.272, 1.03), (.262, 1.05), (.245, 1.055), (.245, 1.055), (.2, 1.055), (.19, 1.05), (.185, 1.03), (.185, .93), (.185, .93), (0, .93)], [m()])
    carved(o, [box((.7, .105, .3), m(), (0, 0, 1.09), (0, 0, math.radians(a)), r=.012, seg=3) for a in (30, 90, 150)])
    collar(R - .052, .142, .035); collar(.232, .748, .03)


def bishop(m):
    R = .335
    o = lathe(foot(R) + [(.17, .28), (.13, .42), (.112, .58), (.116, .7), (.116, .7), (.19, .715), (.215, .738), (.215, .76), (.19, .78), (.125, .795), (.125, .795), (.155, .81), (.165, .828), (.155, .846), (.115, .86), (.115, .86), (.16, .9), (.198, .98), (.2, 1.05), (.178, 1.14), (.13, 1.23), (.075, 1.29), (.045, 1.315)], [m()])
    # El corte de la mitra, hacia quien mira.
    carved(o, [box((.6, .42, .058), m(), (.17, -.2, 1.2), (math.radians(34), math.radians(-33), math.radians(-10)), r=.01, seg=3)])
    ball((0, 0, 1.35), .066, glint()); collar(R - .052, .142, .035); collar(.17, .75, .028)


def queen(m):
    R = .365
    o = lathe(foot(R) + [(.195, .29), (.15, .45), (.128, .64), (.132, .84), (.132, .84), (.215, .858), (.242, .882), (.242, .905), (.215, .928), (.145, .945), (.145, .945), (.178, .962), (.186, .982), (.175, 1.), (.13, 1.018), (.13, 1.018), (.145, 1.1), (.185, 1.22), (.232, 1.32), (.262, 1.375), (.262, 1.375), (.235, 1.385), (.22, 1.375), (.215, 1.35), (.215, 1.35), (.19, 1.37), (.12, 1.42), (.05, 1.445), (0, 1.45)], [m()])
    n = 9
    carved(o, [ball((.268 * math.cos(TAU * (i + .5) / n), .268 * math.sin(TAU * (i + .5) / n), 1.41), .066, m()) for i in range(n)])
    ball((0, 0, 1.495), .078, glint()); collar(R - .052, .142, .035); collar(.19, .893, .03)


def king(m):
    R = .375
    lathe(foot(R) + [(.21, .3), (.165, .47), (.145, .68), (.15, .92), (.15, .92), (.23, .938), (.258, .962), (.258, .988), (.23, 1.012), (.16, 1.03), (.16, 1.03), (.195, 1.048), (.203, 1.068), (.19, 1.088), (.15, 1.105), (.15, 1.105), (.165, 1.19), (.205, 1.32), (.238, 1.42), (.244, 1.45), (.244, 1.45), (.225, 1.472), (.15, 1.505), (.06, 1.525), (0, 1.53)], [m()])
    # La cruz: abre hacia las puntas, para que se lea desde lejos.
    a, w, L = .042, .08, .16
    arm = [(-a, -a), (-w, -L), (w, -L), (a, -a), (L, -w), (L, w), (a, a), (w, L), (-w, L), (-a, a), (-L, w), (-L, -w)]
    plate([arm], glint(), .09, .022, at=(0, 0, 1.68), rot=(math.radians(90 - (90 - E) * .5), 0, 0), grow=False)
    ball((0, 0, 1.53), .056, glint(), (1, 1, .7)); collar(R - .052, .142, .035); collar(.2, .975, .03)


# ───────── El caballo ─────────

def blend(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def horse():
    """La cabeza: cuello, quijada, hocico, orejas y crines que se funden, y luego se convierten en malla. Mira a la izquierda."""
    from skimage.measure import marching_cubes
    lo, hi, step = np.array([-.5, -.26, .12]), np.array([.42, .26, 1.4]), .0085
    X, Y, Z = np.meshgrid(*[np.arange(a, b, step) for a, b in zip(lo, hi)], indexing='ij')

    def cone(p, q, r0, r1, flat=1.):
        """Una cápsula que va de un punto a otro, de un radio a otro. `flat`: lo que se estrecha de lado a lado."""
        p, q = np.array(p, float), np.array(q, float); d = q - p; y = Y / flat
        t = np.clip(((X - p[0]) * d[0] + (y - p[1] / flat) * d[1] / flat + (Z - p[2]) * d[2]) / (d[0] ** 2 + (d[1] / flat) ** 2 + d[2] ** 2), 0, 1)
        return (np.sqrt((X - p[0] - t * d[0]) ** 2 + (y - p[1] / flat - t * d[1] / flat) ** 2 + (Z - p[2] - t * d[2]) ** 2) - (r0 + (r1 - r0) * t)) * min(1, flat)

    neck = [(.0, .2, .25), (.045, .36, .225), (.085, .54, .195), (.085, .72, .175), (.045, .88, .16), (-.03, 1., .135)]
    f = None
    for (x0, z0, r0), (x1, z1, r1) in zip(neck, neck[1:]):
        c = cone((x0, 0, z0), (x1, 0, z1), r0, r1, .8); f = c if f is None else blend(f, c, .05)
    # La frente baja recta hasta el hocico, que se ensancha un poco al final.
    f = blend(f, cone((-.04, 0, .985), (-.2, 0, .8), .128, .098, .82), .05); f = blend(f, cone((-.2, 0, .8), (-.315, 0, .665), .096, .082, .86), .03)
    f = blend(f, cone((-.33, 0, .665), (-.3, 0, .62), .07, .064, .95), .03)
    # La quijada y el pecho.
    f = blend(f, cone((-.085, .0, .845), (-.12, .0, .81), .135, .12, .86), .035); f = blend(f, cone((-.1, 0, .32), (-.12, 0, .42), .13, .09, .9), .08)
    for s in (-1, 1):
        f = blend(f, cone((-.005, s * .068, 1.06), (.01, s * .088, 1.225), .052, .012), .022)
        # Las cejas.
        f = blend(f, cone((-.115, s * .088, .985), (-.17, s * .082, .925), .026, .02), .02)
    # Las crines: mechones que caen por detrás, de la frente a la base.
    for i in range(8):
        t = i / 7; x, z = .05 + .2 * math.sin(t * 2.0 + .25) - .035 * t, 1.09 - .72 * t
        f = blend(f, cone((x - .06, 0, z + .03), (x + .055, 0, z - .06), .062, .03, .82), .012)
    f = blend(f, cone((-.055, 0, 1.13), (-.125, 0, 1.03), .05, .026, .9), .014)
    # Ojos, ollares y boca, hundidos.
    for s in (-1, 1):
        f = np.maximum(f, -(np.sqrt((X + .142) ** 2 + (Y - s * .118) ** 2 + (Z - .925) ** 2) - .032)); f = np.maximum(f, -(np.sqrt((X + .368) ** 2 + (Y - s * .058) ** 2 + (Z - .69) ** 2) - .024))
    cut = cone((-.42, 0, .612), (-.25, 0, .7), .013, .011, 1); f = np.maximum(f, -np.where(np.abs(Y) < .2, np.hypot(X - np.clip(X, -.42, -.25), (Z - (.612 + (np.clip(X, -.42, -.25) + .42) * .52))) - .0125, cut))
    v, t, _, _ = marching_cubes(f, 0, spacing=(step,) * 3); v += lo
    me = bpy.data.meshes.new('caballo'); me.from_pydata(v.tolist(), [], t[:, ::-1].tolist()); me.update()
    return me


def knight(m):
    R = .345
    lathe(foot(R) + [(.262, .2), (.262, .2), (.272, .215), (.268, .235), (.23, .25), (0, .25)], [m()])
    o = link('caballo', horse(), [m()]); w = o.modifiers.new('suave', 'SMOOTH'); w.factor = .5; w.iterations = 3
    for s in (-1, 1): ball((-.138, s * .098, .927), .024, brass() if m is blackwood else paint())
    o.rotation_euler = (0, 0, math.radians(TURN)); collar(R - .052, .142, .035)
    for x in bpy.data.objects:
        if x.type == 'MESH' and abs(x.location.x + .138) < 1e-3: p = Matrix.Rotation(math.radians(TURN), 3, 'Z') @ x.location; x.location = p


def cup(_=None):
    """La campana que esconde un peón o una ficha, para ver quién lleva las blancas."""
    lathe([(0, .02), (.44, .02), (.44, .02), (.47, 0), (.5, .012), (.515, .05), (.515, .1), (.495, .135), (.465, .15), (.465, .15), (.462, .3), (.45, .5), (.41, .7), (.33, .86), (.21, .965), (.1, 1.01), (.1, 1.01), (.075, 1.03), (.062, 1.06), (.07, 1.09), (0, 1.1)], [rosewood()])
    ring(.468, .024, gilt(), (0, 0, .155)); ring(.088, .02, gilt(), (0, 0, 1.018)); ball((0, 0, 1.165), .1, glint())


TURN = 24
PIECES = {'P': pawn, 'N': knight, 'B': bishop, 'R': rook, 'Q': queen, 'K': king, 'C': cup}


def light():
    """La luz del tablero: el sol arriba a la izquierda, algo de frente, y un filo que separa cada pieza de la de detrás."""
    sc = bpy.context.scene; w = bpy.data.worlds.new('sala'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.95, .9, .86, 1); bg.inputs[1].default_value = .55

    def area(at, size, watts, color, sy=None, glossy=True):
        l = bpy.data.lights.new('luz', 'AREA'); l.energy = watts; l.color = color; l.size = size
        if sy: l.shape = 'RECTANGLE'; l.size_y = sy
        o = bpy.data.objects.new('luz', l); o.location = at; sc.collection.objects.link(o); look(o, (0, 0, .7)); o.visible_glossy = glossy
    area((-4.6, -3.4, 6.2), 2.4, 640, (1, .96, .89))
    area((5, -4.5, 3.4), 4.5, 130, (.82, .88, 1), glossy=False)
    area((3.4, 5.2, 4.2), 2.6, 330, (1, .94, .84))
    area((-5.4, 1.5, 2.2), 1.2, 120, (1, .95, .9), sy=5)


def view(span, elev, aim):
    sc = bpy.context.scene; cam = bpy.data.cameras.new('cámara'); cam.type = 'ORTHO'; cam.ortho_scale = span
    c = bpy.data.objects.new('cámara', cam); sc.collection.objects.link(c); sc.camera = c; a = math.radians(elev); c.location = Vector(aim) + Vector((0, -math.cos(a), math.sin(a))) * 14; look(c, aim)


# ───────── Las fichas de las damas ─────────

ruby = lambda: mat('#b5071d', .24, 0, 1., name='rubí')


def disc(m, z=0., flat=False):
    """Una ficha torneada: el canto estriado como una moneda, un aro de latón y los surcos de la cara."""
    h, R = .25, .43
    side = [(0, 0), (R - .035, 0), (R - .035, 0), (R - .008, .014), (R, .04), (R, h - .04), (R - .008, h - .014), (R - .035, h), (R - .035, h)]
    top = [(.352, h + .004), (.338, h - .012), (.338, h - .012), (.31, h - .016), (0, h - .016)] if flat else [(.352, h + .004), (.338, h - .012), (.338, h - .012), (.272, h - .014), (.255, h - .002), (.225, h + .004), (.195, h - .002), (.18, h - .02), (.18, h - .02), (.12, h - .03), (0, h - .034)]
    o = lathe(side + top, [m], 240)
    for v in o.data.vertices:
        r = math.hypot(v.co.x, v.co.y)
        if r > R - .02 and .03 < v.co.z < h - .03: k = 1 - .014 * (.5 + .5 * math.cos(48 * math.atan2(v.co.y, v.co.x))); v.co.x *= k; v.co.y *= k
    return join([o, ring(.345, .014, gilt(), (0, 0, h - .004))], (0, 0, z))


def dama(c):
    m = [boxwood, ruby][c](); disc(m, 0, False)


def reina(c):
    """Coronada: dos fichas, una sobre otra, y la corona de oro."""
    m = [boxwood, ruby][c](); disc(m); disc(m, .255, True); z = .255 + .25 - .016
    crown = rounded([(-.2, -.15), (.2, -.15), (.262, .1), (.125, .01), (0, .19), (-.125, .01), (-.262, .1)], [.02, .02, .012, .03, .012, .03, .012], 6)
    plate([crown], glint(), .07, .018, at=(0, 0, z + .012))
    for x, y, r in ((-.262, .118, .036), (0, .212, .042), (.262, .118, .036)): ball((x, y, z + .025), r, glint(), (1, 1, .8))
    for x in (-.11, 0, .11): ball((x, -.088, z + .05), .024, [ruby, boxwood][c](), (1, 1, .6))


# ───────── El tablero ─────────

FRAME = .5


def grain(name, dark, light, scale=(.5, 7, 1), rough=.32, coat=.8):
    """Una madera con la veta a lo ancho. Cada casilla sale de un sitio distinto de la tabla."""
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = mat(light, rough, 0, coat, name=name); m.name = name; nt = m.node_tree
    co, info, add, sc, no, ra = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeObjectInfo'), nt.nodes.new('ShaderNodeVectorMath'), nt.nodes.new('ShaderNodeMapping'), nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeValToRGB')
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 57.
    sc.inputs['Scale'].default_value = scale; no.inputs['Scale'].default_value = 2.1; no.inputs['Detail'].default_value = 7; no.inputs['Roughness'].default_value = .62; no.inputs['Distortion'].default_value = .5
    e = ra.color_ramp.elements; e[0].position = .3; e[0].color = lin(dark); e[1].position = .68; e[1].color = lin(light)
    nt.links.new(info.outputs['Random'], mul.inputs[0]); nt.links.new(co.outputs['Object'], sc.inputs[0]); nt.links.new(sc.outputs[0], add.inputs[0]); nt.links.new(mul.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], no.inputs[0]); nt.links.new(no.outputs[0], ra.inputs[0]); nt.links.new(ra.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


maple = lambda: grain('arce', '#c9965a', '#e3b97f')
rosewood = lambda: grain('palisandro', '#4a2413', '#7a4424')
bone = lambda: grain('hueso', '#d9c092', '#ead6ab', (.35, 4, 1))
jet = lambda: grain('azabache', '#0c0706', '#1c1210', (.5, 7, 1), .42, .45)


def field(kind, n):
    """El tablero visto desde arriba, con el centro en el 0. La casilla de abajo a la derecha es clara en el ajedrez; en las damas clásicas, oscura."""
    parts, h = [], n / 2; light, dark = (maple, rosewood) if kind == 'ajedrez' else (bone, jet)
    for r in range(n):
        for f in range(n):
            on = (r + f) % 2 == (1 if kind == 'damas' and n == 8 else 0)
            parts.append(box((1, 1, .2), (dark if on else light)(), (f - h + .5, r - h + .5, .1), r=.018, seg=3))
    k = n / 8; w = FRAME * k; o = h + w; i = h + .1 * k
    whole = Polygon(rounded([(-o, -o), (o, -o), (o, o), (-o, o)], .3 * k, 24))
    for q in range(4):
        # A inglete: las caras de arriba se tocan, y el canto redondo sale hacia fuera.
        rail = turned([(-o, -o), (o, -o), (i, -i), (-i, -i)], q); g = Polygon(rail).buffer(0).intersection(whole.buffer(-.05 * k, quad_segs=24))
        parts.append(plate([list(g.exterior.coords)[:-1]], walnut(q % 2 == 1), .5 * k, .05 * k, at=(0, 0, .16), grow=True))
    # Un filo de latón pegado a las casillas y otro, más fino, por el borde de fuera.
    a, b = h + .05 * k, o - .075 * k; z = .16 + .25 * k
    parts.append(plate([rounded([(-a - .02 * k, -a - .02 * k), (a + .02 * k, -a - .02 * k), (a + .02 * k, a + .02 * k), (-a - .02 * k, a + .02 * k)], .05 * k, 6), rounded([(-h, -h), (h, -h), (h, h), (-h, h)], .012, 3)[::-1]], gilt(), .3 * k, .012 * k, at=(0, 0, .13 * k), grow=True))
    parts.append(wire([(x, y, z) for x, y in rounded([(-b, -b), (b, -b), (b, b), (-b, b)], .225 * k, 16)], .015 * k, gilt(), closed=True))
    return join(parts, scale=.271 / k)


@icon
def ajedrez():
    """La portada: el caballo de marfil y, detrás, el rey de ébano."""
    a = set(bpy.data.objects); king(blackwood); k = join([o for o in bpy.data.objects if o not in a], (.4, .5, 0)); a = set(bpy.data.objects); knight(boxwood); join([o for o in bpy.data.objects if o not in a and o is not k], (-.3, -.3, 0), scale=1.14)
    studio(17, -6, 17, 100, (.03, 0, .94), ortho=2.5)


@icon
def damas():
    """La portada: una ficha de marfil tumbada y otra de rubí, coronada, de pie contra ella."""
    a = set(bpy.data.objects); dama(0); w = join([o for o in bpy.data.objects if o not in a and o.parent is None]); a = set(bpy.data.objects); reina(1); r = join([o for o in bpy.data.objects if o not in a and o.parent is None])
    w.location = (.27, .5, .13); w.rotation_euler = (math.radians(82), 0, math.radians(14)); r.location = (-.17, -.2, -.07); r.rotation_euler = (math.radians(73), math.radians(-5), math.radians(-22))
    studio(12, 0, 17, 100, (.06, 0, .03), ortho=1.9)


def pulse(minutes):
    """El reloj de dos esferas: la porción de color es el tiempo que le queda a cada quien. Un botón está pulsado, como en la mesa."""
    white, rim = mat('#d5cef6', .34, 0, 1., .2, name='esmalte claro'), gold(); up = (math.radians(90), 0, 0)
    box((2.74, .92, 1.5), white, (0, 0, 0), r=.36, seg=14); box((2.3, .8, .2), rim, (0, 0, -.77), r=.09)
    a = math.radians(6 * minutes)
    for x in (-.655, .655):
        ring(.535, .085, rim, (x, -.45, -.02), up); plate([circle(.53)], mat('#fbf9ff', .4, 0, .6, name='esfera'), .05, .02, (x, -.455, -.02), up)
        slice_ = [(0, 0)] + [(.45 * math.sin(-a * i / 24), .45 * math.cos(-a * i / 24)) for i in range(25)]
        plate([slice_], mat('#ff3d57', .4, 0, .6, name='porción'), .03, .008, (x, -.49, -.02), up)
        for i in range(12):
            t, big = TAU * i / 12, i % 3 == 0; o = bar((.47 * math.sin(t), .47 * math.cos(t)), ((.385 if big else .425) * math.sin(t), (.385 if big else .425) * math.cos(t)), .045 if big else .03, ink(), .03, .06); join([o], (x, -.45, -.02), up)
        hands = [bar((0, -.07), (0, .4), .07, ink(), .04, .1, .018), bar((0, 0), (0, .25), .085, ink(), .04, .085, .018)]
        hands[0].rotation_euler = (0, 0, math.pi / 2 + a); hands[0].location = (-.165 * math.sin(a), .165 * math.cos(a), .1); hands[1].rotation_euler = (0, 0, math.pi / 2 + a / 12); hands[1].location = (-.125 * math.sin(a / 12), .125 * math.cos(a / 12), .085)
        join(hands, (x, -.45, -.02), up); ball((x, -.57, -.02), .06, rim)
    for x, h in ((-.655, .3), (.655, .13)):
        o = lathe([(0, 0), (.27, 0), (.27, h - .07), (.25, h - .02), (.2, h), (0, h)], [mat('#ff3d57', .26)] if h > .2 else [rim], fine=3); o.location = (x, 0, .72); lathe([(0, 0), (.34, 0), (.34, .05), (.31, .08), (0, .08)], [rim], fine=2).location = (x, 0, .71)
    studio(15, -14, 17, 100, (0, 0, .05), ortho=3.22)


for _n in (3, 5, 10): ICONS[f'reloj{_n}'] = lambda n=_n: pulse(n)


if __name__ == '__main__':
    out, what = os.path.abspath(sys.argv[1]), sys.argv[2]; os.makedirs(out, exist_ok=True)
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 96; px = int(sys.argv[4]) if len(sys.argv) > 4 else 480; which = sys.argv[5] if len(sys.argv) > 5 else 'PNBRQK'; E = float(sys.argv[6]) if len(sys.argv) > 6 else E
    if what == 'damas':
        for k, make in (('f', dama), ('d', reina)):
            for c in (0, 1):
                clear(); make(c); lamp(); view(1.24, 90 - TILT, (0, 0, .2))
                t = box((40, 40, .02), mat('#4a2c1c', .5, 0, 0, name='mesa'), (0, 0, -.02), r=.004, seg=2); t.visible_camera = False
                bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = .42
                shoot(os.path.join(out, f"{'br'[c]}{k}.png"), px, n)
        sys.exit()
    if what == 'tablero':
        for kind, m in [x for x in (('ajedrez', 8), ('damas', 8), ('damas', 10)) if len(sys.argv) < 6 or sys.argv[5] == f'{x[0]}-{x[1]}']:
            clear(); field(kind, m); lamp(); above(8 * .271 * (1 + 2 * FRAME / 8)); bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = .6
            for l in bpy.data.lights: l.energy *= 1.12
            shoot(os.path.join(out, f'tablero-{kind}-{m}.png'), px, n)
        sys.exit()
    for k in which:
        for c in (0, 1) if k != 'C' else (0,):
            clear(); PIECES[k](WOOD[c]); light(); view(1.8, E, (0, 0, .62))
            # Lo que refleja el pie es el tablero, no el cielo.
            t = box((40, 40, .02), mat('#6b4a30', .5, 0, 0, name='mesa'), (0, 0, -.02), r=.004, seg=2); t.visible_camera = False
            shoot(os.path.join(out, f"{'wb'[c]}{k}.png"), px, n)
