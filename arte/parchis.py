"""python parchis.py <carpeta> <tablero|ficha|dado> [muestras] [px] [cuáles]   El tablero del parchís, uno por cada color que puede quedar abajo a la derecha, las cuatro fichas y las seis caras del dado.

Las medidas son las de `client/src/tablon.ts`: casillas de 2 × 1, brazos de 6 × 8, casas de 7 × 7 y la meta de 4 × 4, con el centro en el 0.
El tablero se ve desde arriba, sin inclinar, para que cada casilla caiga justo donde la pone el código; las fichas, con la inclinación del dominó.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pareja import *
from domino import ivory, brass, lamp, TILT
from shapely.geometry import LineString, Point
from shapely.ops import unary_union

# Amarillo, azul, rojo y verde, en el orden del turno.
COLORS = ['#ffc208', '#0638c4', '#c90a1e', '#02803a']
FRAME = .72
SPAN = 20 + 2 * FRAME
K = .12


def turned(p, k):
    """Un cuarto de vuelta a la izquierda, `k` veces."""
    for _ in range(k % 4): p = [(-y, x) for x, y in p]
    return p


def cells():
    """Las casillas de un brazo, el de abajo: su número en el círculo o en el pasillo, y su contorno."""
    ring, lane = {}, {}
    for i in range(8):
        y = -10 + i; a = [(1, y), (3, y), (3, y + 1), (1, y + 1)] if i < 7 else [(1, -3), (3, -3), (2, -2), (1, -2)]
        ring[i + 1] = a; ring[67 - i] = [(-x, q) for x, q in reversed(a)]
        lane[i] = [(-1, y), (1, y), (1, y + 1), (-1, y + 1)]
    ring[68] = lane.pop(0)
    return ring, lane


def emblem(c, r=1.):
    """La marca de cada color, para quien no distingue el rojo del verde: estrella, gota, corazón y trébol."""
    if c == 0: p = star(1.08, .52, 5, .16)
    elif c == 1: p = rounded([(0, 1.12)] + [(.74 * math.cos(math.radians(a)), -.27 + .74 * math.sin(math.radians(a))) for a in range(32, -213, -7)], [.16] + [.02] * 35)
    elif c == 2: p = [(16 * math.sin(t) ** 3 / 16.6, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t) + 2) / 16.6) for t in [TAU * i / 72 for i in range(72)]]
    else: p = list(unary_union([Point(.47 * math.cos(a), .47 * math.sin(a)).buffer(.47, quad_segs=16) for a in [math.pi / 4 + math.pi / 2 * i for i in range(4)]]).buffer(-.05).buffer(.05).exterior.coords)[:-1]
    return [(x * r, y * r) for x, y in p]


def walnut(up):
    """El nogal de la mesa del dominó, con la veta a lo largo de cada listón."""
    key = f'nogal{up}'
    if key in bpy.data.materials: return bpy.data.materials[key]
    m = mat('#5d3520', .34, 0, .9, name=key); m.name = key; nt = m.node_tree
    im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'client', 'src', 'domino', 'nogal.webp'))
    co, mp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2 if up else 0); mp.inputs['Scale'].default_value = (.115, .34, 1)
    nt.links.new(co.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], im.inputs[0]); nt.links.new(im.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def glaze(c):
    """Esmalte al fuego: el vidrio no queda del todo liso, y la luz lo recorre."""
    m = mat(COLORS[c], .24, 0, .8, name='esmalte'); nt = m.node_tree
    if 'onda' in nt.nodes: return m
    co, no, bu = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeBump')
    no.name = 'onda'; no.inputs['Scale'].default_value = .9; no.inputs['Detail'].default_value = 1.; bu.inputs['Strength'].default_value = .16; bu.inputs['Distance'].default_value = .5
    nt.links.new(co.outputs['Object'], no.inputs[0]); nt.links.new(no.outputs[0], bu.inputs['Height']); b = nt.nodes['Principled BSDF']; nt.links.new(bu.outputs[0], b.inputs['Coat Normal'])
    return m


# De frente, el latón pulido solo refleja el techo y se ve pardo: con menos espejo conserva su color.
gilt = lambda: mat('#f3b542', .3, .55, .6, name='latón de frente')
plaque = lambda: mat('#1d1210', .3, 0, .7, name='placa')


def tile(p, m, z=.16, gap=.045, soft=.05):
    return plate([list(Polygon(p).buffer(-gap, join_style=2).exterior.coords)[:-1]], m, z, soft, at=(0, 0, z / 2))


def inlay(loops, m, at, top, up=.03, r=.012):
    return plate(loops, m, up * 2, r, at=(at[0], at[1], top))


def mid(p):
    c = Polygon(p).centroid; return c.x, c.y


def board(seat):
    """El tablero visto por quien lleva el color `seat`: su casa, abajo a la derecha."""
    parts, lines = [], []
    ring, lane = cells()
    for k in range(4):
        c = (seat + k) % 4
        for n, p in ring.items():
            q = turned(p, k); lines.append(q); safe = n in (5, 63, 68)
            # La salida de este color está en su brazo; los otros dos seguros, uno a cada lado.
            parts.append(tile(q, glaze(c) if n == 5 else ivory()))
            x, y = mid(q)
            if n == 5: parts.append(inlay([[(a + 0, b) for a, b in emblem(c, .35)]], ivory(), (x, y), .16))
            elif safe: parts.append(inlay([circle(.37), circle(.28)[::-1]], gilt(), (x, y), .16))
        for n, p in lane.items():
            q = turned(p, k); lines.append(q); parts.append(tile(q, glaze(c)))
        # La meta de este color, con su marca.
        q = turned([(-2, -2), (2, -2), (0, 0)], k); lines.append(q); parts.append(tile(q, glaze(c))); x, y = turned([(0, -1.28)], k)[0]
        parts.append(inlay([emblem(c, .42)], gilt(), (x, y), .16, .02))
        # La casa: esmalte hondo, la bandeja de marfil con sus cuatro huecos y el sitio de la foto. El nombre va en la tira de fuera.
        hx, hy = turned([(6.5, -6.5)], k)[0]; out = 1 if hy > 0 else -1
        q = [(hx - 3.5, hy - 3.5), (hx + 3.5, hy - 3.5), (hx + 3.5, hy + 3.5), (hx - 3.5, hy + 3.5)]; lines.append(q)
        cy = hy - out * .68; w, h = 6.4, 5.04
        tray = rounded([(hx - w / 2, cy - h / 2), (hx + w / 2, cy - h / 2), (hx + w / 2, cy + h / 2), (hx - w / 2, cy + h / 2)], .85, 14)
        frame = list(Polygon(q).buffer(-.045, join_style=2).exterior.coords)[:-1]
        parts.append(plate([frame, tray[::-1]], glaze(c), .3, .06, at=(0, 0, .15), grow=False))
        parts.append(plate([list(Polygon(tray).buffer(.05).exterior.coords)[:-1]], ivory(), .06, .01, at=(0, 0, .03)))
        parts.append(wire([(x, y, .3) for x, y in list(Polygon(tray).buffer(.07, quad_segs=16).exterior.coords)[:-1]], .05, gilt(), closed=True))
        for dx in (-2.35, 2.35):
            for dy in (-1.62, 1.62): parts.append(inlay([circle(.66), circle(.57)[::-1]], gilt(), (hx + dx, cy + dy), .06, .03))
        parts.append(inlay([circle(1.54), circle(1.43)[::-1]], gilt(), (hx, cy), .06, .035))
        a, b = hy + out * 2.08, hy + out * 3.24
        parts.append(plate([rounded([(hx - 3.2, min(a, b)), (hx + 3.2, min(a, b)), (hx + 3.2, max(a, b)), (hx - 3.2, max(a, b))], .42, 12)], plaque(), .08, .025, at=(0, 0, .31)))
        parts.append(wire([(x, y, .335) for x, y in rounded([(hx - 3.2, min(a, b)), (hx + 3.2, min(a, b)), (hx + 3.2, max(a, b)), (hx - 3.2, max(a, b))], .42, 12)], .035, gilt(), closed=True))
    # Los filos de latón, de una pieza: van justo entre casilla y casilla.
    net = unary_union([LineString(p + [p[0]]).buffer(.045, cap_style=3, join_style=2) for p in lines])
    parts.append(plate([list(net.exterior.coords)[:-1]] + [list(i.coords)[:-1] for i in net.interiors], gilt(), .18, .018, at=(0, 0, .09), grow=True))
    parts.append(box((20, 20, .02), brass(), (0, 0, -.01), r=.004, seg=2))
    # El marco: cuatro listones a inglete, un filo de latón por dentro y un clavo en cada esquina.
    o, i = 10 + FRAME, 10.02
    for k in range(4):
        rail = turned([(-o, -o), (o, -o), (i, -i), (-i, -i)], k); whole = Polygon(rounded([(-o, -o), (o, -o), (o, o), (-o, o)], .9, 16))
        g = Polygon(rail).buffer(0).intersection(whole); parts.append(plate([list(g.exterior.coords)[:-1]], walnut(k % 2 == 1), .9, .07, at=(0, 0, .3)))
        x, y = turned([(o - .46, -o + .46)], k)[0]; parts.append(ball((x, y, .74), .13, brass(), (1, 1, .5)))
    parts.append(wire([(x, y, .72) for x, y in rounded([(-i, -i), (i, -i), (i, i), (-i, i)], .05, 4)], .05, gilt(), closed=True))
    return join(parts, scale=K)


def above(span):
    sc = bpy.context.scene; cam = bpy.data.cameras.new('cámara'); cam.type = 'ORTHO'; cam.ortho_scale = span
    c = bpy.data.objects.new('cámara', cam); sc.collection.objects.link(c); sc.camera = c; c.location = (0, 0, 9); c.rotation_euler = (0, 0, 0)


def token(c):
    """Una ficha torneada: canto grueso, un aro de latón y, en el hueco de arriba, su marca en marfil."""
    h = .4
    lathe([(0, 0), (.44, 0), (.44, 0), (.49, .03), (.5, .09), (.5, h - .1), (.485, h - .03), (.45, h), (.4, h + .004), (.375, h - .012), (.375, h - .012), (.36, h - .05), (.34, h - .062), (0, h - .062)], [glaze(c)], 128)
    ring(.378, .017, brass(), (0, 0, h - .004))
    plate([emblem(c, .235)], ivory(), .06, .016, at=(0, 0, h - .05))


def face(n):
    """Un dado con la cara que cuenta hacia arriba. Los lados van lisos: en pequeño, sus puntos confundirían."""
    s, r = .245, .125 if n > 1 else .19
    spots = {1: [(0, 0)], 2: [(-s, s), (s, -s)], 3: [(-s, s), (0, 0), (s, -s)], 4: [(-s, s), (s, s), (-s, -s), (s, -s)], 5: [(-s, s), (s, s), (-s, -s), (s, -s), (0, 0)], 6: [(-s, s), (-s, 0), (-s, -s), (s, s), (s, 0), (s, -s)]}[n]
    d = box((1, 1, .8), china(), (0, 0, .4), r=.17, seg=12); d.modifiers.remove(d.modifiers['liso']); deep = .06; R = (r * r + deep * deep) / (2 * deep)
    cut = [ball((x, y, .8 + R - deep), R, mat('#d9102f', .3, coat=.6) if n == 1 else mat('#120d30', .25)) for x, y in spots]
    bpy.ops.object.select_all(action='DESELECT')
    for c in cut: c.select_set(True)
    bpy.context.view_layer.objects.active = cut[0]; bpy.ops.object.join(); c = bpy.context.object; c.hide_render = True; c.hide_set(True)
    m = d.modifiers.new('puntos', 'BOOLEAN'); m.object = c; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.material_mode = 'TRANSFER'; m.use_self = True


@icon
def parchis():
    """La portada: las cuatro fichas juntas, cada una en la esquina de su casa."""
    crew = []
    for (m, c), (x, y) in zip([(MANGO, 0), (SKY, 1), (CORAL, 2), (GREEN, 3)], [(.6, -.6), (.6, .6), (-.6, .6), (-.6, -.6)]):
        disc = lathe([(0, 0), (.46, 0), (.46, 0), (.535, .035), (.56, .11), (.56, .27), (.535, .345), (.48, .38), (.44, .383), (.415, .37), (.415, .37), (.4, .33), (.38, .318), (0, .318)], [enamel(m)], 128)
        crew.append(join([disc, ring(.425, .022, gold(), (0, 0, .375)), plate([emblem(c, .29)], china(), .09, .03, at=(0, 0, .335))], (x, y, 0)))
    stand(crew, yaw=-20, pitch=-14, roll=0, scale=2.05)
    studio(12, 0, 17, 100, (0, 0, .02))


def slant(span):
    """La cámara del dominó, a la altura de la ficha."""
    sc = bpy.context.scene; cam = bpy.data.cameras.new('cámara'); cam.type = 'ORTHO'; cam.ortho_scale = span
    c = bpy.data.objects.new('cámara', cam); sc.collection.objects.link(c); sc.camera = c; a = math.radians(90 - TILT); aim = Vector((0, 0, .2))
    c.location = aim + Vector((0, -math.cos(a), math.sin(a))) * 12; look(c, aim)


if __name__ == '__main__':
    out, what = os.path.abspath(sys.argv[1]), sys.argv[2]; os.makedirs(out, exist_ok=True)
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 96; px = int(sys.argv[4]) if len(sys.argv) > 4 else (1320 if what == 'tablero' else 320)
    for c in [int(x) for x in sys.argv[5]] if len(sys.argv) > 5 else range(1, 7) if what == 'dado' else range(4):
        clear()
        if what == 'tablero':
            board(c); lamp(); above(SPAN * K); bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = .6
            for l in bpy.data.lights: l.energy *= 1.16
        elif what == 'dado': face(c); studio(90 - TILT, 0, 12, 100, (0, 0, .36), ortho=1.4)
        else:
            token(c); lamp(); slant(1.3)
            # El canto refleja la mesa, no el cielo: si no, se queda pálido.
            table = box((40, 40, .02), mat('#4a2c1c', .5, 0, 0, name='mesa'), (0, 0, -.02), r=.004, seg=2); table.visible_camera = False
            bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = .36
            for l in bpy.data.lights:
                if l.energy < 100: l.energy *= .3
        shoot(os.path.join(out, f'{what}-{c}.png'), px, n)
