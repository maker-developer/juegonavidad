"""El taller de los iconos: materiales, formas, luz y cámara. Se usa con Blender como módulo de Python (`pip install bpy`)."""
import math, os, random
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
from shapely.geometry import Polygon

TAU = math.pi * 2
# Los colores del juego, un punto más vivos: el barniz los aclara al reflejar la luz.
INK, WHITE, LILA, CORAL, MANGO, GREEN, SKY, VIOLET, INDIGO = '#17113a', '#f4f2ff', '#cfc9f5', '#f8304c', '#ffbd05', '#0fb05f', '#1f78ff', '#6f41f2', '#3b38c4'


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]


def mat(color, rough=.28, metal=0., coat=1., sss=0., name=''):
    key = f'{name}{color}{rough}{metal}{coat}{sss}'
    if key in bpy.data.materials: return bpy.data.materials[key]
    m = bpy.data.materials.new(key); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .035
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.35, .3, .45); b.inputs['Subsurface Scale'].default_value = .25
    return m


enamel = lambda c: mat(c, .3)
gold = lambda: mat('#ffbe3d', .2, 1., 0., name='oro')
# El oro de las piezas planas: menos espejo, para que no se quede oscuro.
leaf = lambda: mat('#ffb52b', .36, .5, .8, name='oro plano')
china = lambda: mat(WHITE, .32, 0, 1., .25, name='loza')
# Para lo blanco que mira de frente: con la loza se quemaría y perdería el relieve.
pearl = lambda: mat('#c6bfee', .34, 0, 1., .2, name='nácar')
ink = lambda: mat(INK, .25)
steel = lambda: mat('#e6e9fb', .2, 1., 0., name='oro de plata')
grey = lambda: mat('#a39dcb', .34)
PINK, ORANGE, CREAM = '#ff6f9c', '#ff7410', '#ffe3b0'


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')


def link(name, me, mats=(), smooth=True):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for m in mats: o.data.materials.append(m)
    if smooth and hasattr(me, 'polygons'):
        for p in me.polygons: p.use_smooth = True
    return o


def lathe(profile, mats, seg=128, pick=None, fine=4):
    """Torno: `profile` son puntos (radio, altura) de abajo arriba. `pick(ángulo, tramo)` da el material de cada cara."""
    bm = bmesh.new(); pts = smooth(profile, fine) if fine > 1 else profile; rings = []
    for r, z in pts: rings.append([bm.verts.new((max(r, 1e-4) * math.cos(TAU * i / seg), max(r, 1e-4) * math.sin(TAU * i / seg), z)) for i in range(seg)])
    for j in range(len(rings) - 1):
        for i in range(seg):
            f = bm.faces.new((rings[j][i], rings[j][(i + 1) % seg], rings[j + 1][(i + 1) % seg], rings[j + 1][i]))
            if pick: f.material_index = pick((i + .5) / seg, j / max(1, len(rings) - 2), pts[j])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('torno'); bm.to_mesh(me); bm.free()
    return link('torno', me, mats)


def smooth(p, n):
    """Curva que pasa por los puntos. Un punto repetido es una esquina."""
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
        if b == c: continue
        if a == b: a = (2 * b[0] - c[0], 2 * b[1] - c[1])
        if c == d: d = (2 * c[0] - b[0], 2 * c[1] - b[1])
        for k in range(n):
            t = k / n; f = lambda q: .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)
            out.append((max(0, f(0)), f(1)))
    return out + [p[-1]]


def ball(at, r, m, squash=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=40, radius=r, location=at); o = bpy.context.object; o.scale = squash; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    return o


def ring(R, r, m, at=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=128, minor_segments=24, location=at, rotation=rot); o = bpy.context.object; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    return o


def box(size, m, at=(0, 0, 0), rot=(0, 0, 0), r=.1, seg=8):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(m); b = o.modifiers.new('canto', 'BEVEL'); b.width = r; b.segments = seg; b.limit_method = 'NONE'
    for p in o.data.polygons: p.use_smooth = True
    w = o.modifiers.new('liso', 'WEIGHTED_NORMAL'); w.keep_sharp = False
    return o


def shrink(loops, r, soft):
    """El contorno metido `r` hacia dentro, sin pliegues: las esquinas más cerradas que el canto se abren."""
    was = Polygon(loops[0], loops[1:]).buffer(0); g = was.buffer(-r, quad_segs=24); g = g.buffer(-soft, quad_segs=16).buffer(soft, quad_segs=16)
    # Una parte más fina que el canto desaparece: se avisa para bajarle el redondeo.
    thin = was.difference(g.buffer(r + soft * 2)); lost = max((x.area for x in getattr(thin, 'geoms', [thin])), default=0) / was.area
    if lost > .01: print(f'FINO: se pierde el {lost:.0%} de un recorte con canto {r}', flush=True)
    out = []
    for p in getattr(g, 'geoms', [g]):
        for l in [p.exterior, *p.interiors]: out.append([q for q in l.simplify(.0008).coords][:-1])
    return out


def band(loop, inset, width):
    """Un ribete del mismo ancho en todo el contorno."""
    g = Polygon(loop).buffer(0); return [list(g.buffer(-d, quad_segs=16).exterior.coords)[:-1] for d in (inset, inset + width)]


def plate(loops, m, thick=.12, round_=.08, at=(0, 0, 0), rot=(0, 0, 0), res=8, grow=False):
    """Una pieza recortada: `loops` son contornos cerrados (el primero, el de fuera; los demás, agujeros), con el canto redondeado. Mira hacia +z."""
    cu = bpy.data.curves.new('chapa', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = max(0, thick / 2 - round_); cu.bevel_depth = round_; cu.bevel_resolution = res
    # Se dibuja el borde de la cara de arriba, y el canto sale hacia fuera desde ahí.
    for pts in loops if grow else shrink(loops, round_, min(.05, round_ * .5)):
        s = cu.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for q, (x, y) in zip(s.points, pts): q.co = (x, y, 0, 1)
    o = bpy.data.objects.new('chapa', cu); bpy.context.scene.collection.objects.link(o); cu.materials.append(m); o.location = at; o.rotation_euler = rot
    return o


def wire(pts, r, m, closed=False, taper=None):
    """Un tubo que pasa por esos puntos."""
    cu = bpy.data.curves.new('tubo', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 10; cu.use_fill_caps = True; cu.resolution_u = 24
    s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_cyclic_u = closed; s.use_endpoint_u = not closed; s.order_u = 4
    for i, (q, p) in enumerate(zip(s.points, pts)): q.co = (*p, 1); q.radius = taper[i] if taper else 1
    o = bpy.data.objects.new('tubo', cu); bpy.context.scene.collection.objects.link(o); cu.materials.append(m)
    return o


def rounded(pts, r, n=8):
    """Redondea las esquinas de un polígono. `r`: un radio, o uno por esquina."""
    out = []; k = len(pts)
    for i in range(k):
        a, b, c = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % k]); q = r[i] if isinstance(r, (list, tuple)) else r
        u, v = (a - b), (c - b); d = min(q, u.length * .49, v.length * .49); p0, p1 = b + u.normalized() * d, b + v.normalized() * d
        for j in range(n + 1): t = j / n; out.append(tuple(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t))
    return out


def star(R=1., inner=.5, tips=5, r=.12, turn=0.):
    return rounded([((R if i % 2 == 0 else R * inner) * math.sin(math.pi * i / tips + turn), (R if i % 2 == 0 else R * inner) * math.cos(math.pi * i / tips + turn)) for i in range(tips * 2)], r)


def circle(R=1., x=0., y=0., n=96, sx=1., sy=1.):
    return [(x + R * sx * math.cos(TAU * i / n), y + R * sy * math.sin(TAU * i / n)) for i in range(n)]


def join(objs, at=(0, 0, 0), rot=(0, 0, 0), scale=1.):
    """Cuelga varias piezas de un punto, para moverlas juntas."""
    e = bpy.data.objects.new('grupo', None); bpy.context.scene.collection.objects.link(e)
    for o in objs:
        if o.parent is None: o.parent = e
    e.location = at; e.rotation_euler = rot; e.scale = (scale,) * 3
    return e


def stand(parts, yaw=-16, pitch=-10, roll=0, scale=1., at=(0, 0, 0)):
    """Pone de pie lo que se modeló mirando hacia +z, con su giro."""
    return join([join(parts, rot=(0, 0, math.radians(roll)))], at, (math.radians(90 + pitch), 0, math.radians(yaw)), scale)


def bar(a, b, w, m, thick=.3, z=0., r=None):
    """Una barra redondeada de un punto a otro, en el plano."""
    (x0, y0), (x1, y1) = a, b; L = math.hypot(x1 - x0, y1 - y0) + w
    return box((L, w, thick), m, ((x0 + x1) / 2, (y0 + y1) / 2, z), (0, 0, math.atan2(y1 - y0, x1 - x0)), min(w, thick) * .46 if r is None else r, 10)


def solid(verts, faces, m, thick=.06, r=.02):
    """Una malla de caras planas con su grosor."""
    me = bpy.data.meshes.new('pliego'); me.from_pydata(verts, [], faces); me.update(); o = link('pliego', me, [m], False)
    s = o.modifiers.new('grosor', 'SOLIDIFY'); s.thickness = thick; s.offset = 0; b = o.modifiers.new('canto', 'BEVEL'); b.width = r; b.segments = 3
    return o


def text(s, m, size=1., at=(0, 0, 0), thick=.2, r=.05):
    """Con la letra de los títulos."""
    here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ios', 'Sabichoso', 'Recursos', 'Shrikhand-Regular.ttf')
    cu = bpy.data.curves.new('letra', 'FONT'); cu.body = s; cu.font = bpy.data.fonts.load(os.path.abspath(here)); cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.extrude = max(0, thick / 2 - r); cu.bevel_depth = r; cu.bevel_resolution = 6; cu.offset = -r * .5; cu.resolution_u = 24
    o = bpy.data.objects.new('letra', cu); bpy.context.scene.collection.objects.link(o); cu.materials.append(m); o.location = at
    return o


def look(o, target):
    o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()


def studio(rise=24, side=0, dist=14, lens=100, aim=(0, 0, 0), power=1.08, ortho=0, strips=()):
    """La luz es la del inicio: el sol arriba a la izquierda, el cielo lila y un filo claro por detrás."""
    sc = bpy.context.scene
    w = bpy.data.worlds.new('cielo'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']
    # Un cielo en degradado: claro arriba, violeta abajo.
    tc, sep, ramp = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs[2], ramp.inputs[0]); nt.links.new(ramp.outputs[0], bg.inputs[0])
    e = ramp.color_ramp.elements; e[0].position = .0; e[0].color = (.2, .15, .5, 1); e[1].position = .72; e[1].color = (1., .98, 1., 1); x = e.new(.42); x.color = (.66, .6, .95, 1)
    bg.inputs[1].default_value = .8 * power

    def area(at, size, watts, color, target=(0, 0, 0), sy=None):
        l = bpy.data.lights.new('luz', 'AREA'); l.energy = watts * power; l.color = color; l.size = size
        if sy: l.shape = 'RECTANGLE'; l.size_y = sy
        o = bpy.data.objects.new('luz', l); o.location = at; bpy.context.scene.collection.objects.link(o); look(o, target); return o
    area((-4.2, -5.2, 7.2), 3.2, 960, (1, .97, .92))
    # De frente y muy grande, solo para el oro: es lo que se refleja en sus caras planas.
    front = area((-1.5, -13, -1.2), 14, 1050, (1, .96, .9)); only = bpy.data.collections.new('oro'); front.light_linking.receiver_collection = only
    for o in bpy.data.objects:
        if o.type in ('MESH', 'CURVE') and any(m and m.name.startswith('oro') for m in o.data.materials): only.objects.link(o)
    # Sin oro no hace falta, y en lo redondo se vería reflejada como un cuadrado.
    if not only.objects: bpy.data.objects.remove(front)
    # El relleno no se refleja: en las caras planas se vería su recorte.
    area((5.5, -3.8, 2.2), 4.5, 150, (.8, .82, 1)).visible_glossy = False
    area((3.2, 5.6, 4.6), 3., 420, (.86, .88, 1))
    area((-6, 3.5, 1.5), 2.6, 150, (1, .8, .95))
    # Una tira larga arriba: el brillo que recorre los cantos.
    area((0, -1.5, 8.5), 7, 190, (1, 1, 1), sy=1.2)
    # Tiras de pie, a los lados: la raya de luz que baja por un cilindro.
    for at, wide, watts, color in strips: area(at, wide, watts, color, (0, 0, at[2]), sy=12)
    cam = bpy.data.cameras.new('cámara'); cam.lens = lens
    if ortho: cam.type = 'ORTHO'; cam.ortho_scale = ortho
    c = bpy.data.objects.new('cámara', cam); sc.collection.objects.link(c); sc.camera = c
    a, b = math.radians(rise), math.radians(side); c.location = Vector(aim) + Vector((math.sin(b) * math.cos(a), -math.cos(b) * math.cos(a), math.sin(a))) * dist; look(c, aim)


def shoot(path, px=640, samples=160):
    sc = bpy.context.scene; r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = .02
    sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.max_bounces = 6; sc.cycles.sample_clamp_indirect = 4
    r.film_transparent = True; r.resolution_x = r.resolution_y = px; r.resolution_percentage = 100; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = path
    # Colores tal cual, sin apagar: los iconos van al lado de los de la interfaz.
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = -.12
    bpy.ops.render.render(write_still=True)
