"""python domino.py <carpeta> [muestras]   La ficha de dominó vista desde arriba, de pie y tumbada, su dorso y un punto grabado.

La cámara mira algo inclinada, así que se ve el canto de abajo; luego se estira lo justo para que la cara mida exactamente 1 × 2.
Las caras no se fotografían una a una: `fichas.py` pone los puntos sobre la ficha lisa.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *

TILT = 21.8
IVORY, EBONY = .27, .17


def ivory():
    """Hueso pulido: una veta muy suave y algo de luz por dentro."""
    m = mat('#f3e7cf', .3, 0, 1., .16, name='marfil'); nt = m.node_tree
    if 'veta' in nt.nodes: return m
    co, sc, no, ra = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeMapping'), nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeValToRGB')
    no.name = 'veta'; sc.inputs['Scale'].default_value = (6, 1.4, 3); no.inputs['Scale'].default_value = 2.2; no.inputs['Detail'].default_value = 5; no.inputs['Distortion'].default_value = .5
    e = ra.color_ramp.elements; e[0].position = .32; e[0].color = lin('#efe1c6'); e[1].position = .74; e[1].color = lin('#f8eedb')
    nt.links.new(co.outputs['Object'], sc.inputs[0]); nt.links.new(sc.outputs[0], no.inputs[0]); nt.links.new(no.outputs[0], ra.inputs[0]); nt.links.new(ra.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


ebony = lambda: mat('#1b0a08', .34, 0, .55, name='ébano')
paint = lambda: mat('#14100f', .2, 0, 1., name='tinta')
brass = lambda: mat('#e9b354', .22, 1., .3, name='latón')


def slab(w, h, z, t, m, r=.12, edge=.055):
    o = plate([rounded([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], r, 10)], m, t, edge, at=(0, 0, z))
    if o.type == 'MESH': return o
    # Para tallarla tiene que ser una malla, no una curva.
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH'); return bpy.context.object


def carve(o, cutters):
    for c in cutters:
        b = o.modifiers.new('talla', 'BOOLEAN'); b.object = c; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; b.material_mode = 'TRANSFER'; c.hide_render = True


def dimple(x, y, top, r=.108):
    """El hueco de un punto: poco hondo, con la tinta dentro."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=r * 1.32, location=(x, y, top + r * .86)); o = bpy.context.object
    for p in o.data.polygons: p.use_smooth = True
    o.data.materials.append(paint()); return o


def face(w, h):
    """La ficha lisa: marfil arriba, ébano debajo, la raya del medio y el pasador de latón."""
    top = EBONY + IVORY
    slab(w, h, EBONY / 2, EBONY, ebony(), edge=.05)
    o = slab(w, h, EBONY + IVORY / 2, IVORY, ivory())
    line = box((.8, .036, .06), paint(), (0, 0, top), r=.012, seg=3) if h > w else box((.036, .8, .06), paint(), (0, 0, top), r=.012, seg=3)
    carve(o, [line])
    lathe([(0, top - .02), (.098, top - .02), (.1, top + .012), (.086, top + .03), (.05, top + .043), (0, top + .046)], [brass()], 96)


def back(w, h):
    """El dorso: ébano pulido con un filo de latón y un rombo en el centro."""
    slab(w, h, IVORY / 2, IVORY, ivory()); top = EBONY + IVORY
    slab(w, h, IVORY + EBONY / 2, EBONY, ebony())
    a, b = w / 2 - .12, h / 2 - .12
    wire([(x, y, top + .002) for x, y in rounded([(-a, -b), (a, -b), (a, b), (-a, b)], .06, 8)], .011, brass(), closed=True)
    plate([rounded([(0, -.27), (.16, 0), (0, .27), (-.16, 0)], .02, 5)], brass(), .03, .012, at=(0, 0, top + .004))
    plate([rounded([(0, -.15), (.088, 0), (0, .15), (-.088, 0)], .012, 5)], ebony(), .03, .01, at=(0, 0, top + .014))


def pip():
    """Un punto solo, sobre un trozo de marfil que después se recorta."""
    top = EBONY + IVORY; o = slab(1.96, 1.96, EBONY + IVORY / 2, IVORY, ivory()); carve(o, [dimple(0, 0, top)])


def lamp():
    """La luz de la mesa: arriba a la izquierda, como la sombra que pone la hoja de estilos."""
    sc = bpy.context.scene; w = bpy.data.worlds.new('sala'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.92, .86, .8, 1); bg.inputs[1].default_value = .52

    def area(at, size, watts, color, sy=None, glossy=True):
        l = bpy.data.lights.new('luz', 'AREA'); l.energy = watts; l.color = color; l.size = size
        if sy: l.shape = 'RECTANGLE'; l.size_y = sy
        o = bpy.data.objects.new('luz', l); o.location = at; sc.collection.objects.link(o); look(o, (0, 0, .4)); o.visible_glossy = glossy
    area((-4.4, 4.6, 5.6), 2.6, 610, (1, .95, .86))
    area((4.8, -4.2, 5.), 4.5, 120, (.84, .9, 1), glossy=False)
    area((-.5, -6.2, 2.6), 5, 90, (1, .92, .84), sy=1.4)


def eye(span):
    sc = bpy.context.scene; cam = bpy.data.cameras.new('cámara'); cam.type = 'ORTHO'; cam.ortho_scale = span
    c = bpy.data.objects.new('cámara', cam); sc.collection.objects.link(c); sc.camera = c; a = math.radians(90 - TILT)
    c.location = Vector((0, 0, EBONY + IVORY)) + Vector((0, -math.cos(a), math.sin(a))) * 12; look(c, (0, 0, EBONY + IVORY))


# Cada foto y cuánto abarca: la cara ocupa siempre 1 × 2 en el centro, menos la rendija que separa una ficha de otra.
W, H = .965, 1.965
SHOTS = {'ficha-v': (lambda: face(W, H), 2.5), 'ficha-h': (lambda: face(H, W), 2.5), 'dorso-v': (lambda: back(W, H), 2.5), 'dorso-h': (lambda: back(H, W), 2.5), 'punto': (pip, .4)}

if __name__ == '__main__':
    out = os.path.abspath(sys.argv[1]); os.makedirs(out, exist_ok=True); n = int(sys.argv[2]) if len(sys.argv) > 2 else 96; px = int(sys.argv[3]) if len(sys.argv) > 3 else 900
    for k, (make, span) in SHOTS.items():
        clear(); make(); lamp(); eye(span); shoot(os.path.join(out, k + '.png'), px if k != 'punto' else px // 2, n)
