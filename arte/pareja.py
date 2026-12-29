"""La portada del dominó: el doble seis de pie y, detrás, otra ficha asomando."""
from impostor import *
from domino import ivory, ebony, paint, brass, slab, carve, dimple, EBONY, IVORY

SPOTS = {1: [(0, 0)], 2: [(-.24, .24), (.24, -.24)], 4: [(-.24, .24), (.24, .24), (-.24, -.24), (.24, -.24)], 6: [(x, y) for x in (-.24, .24) for y in (-.27, 0, .27)]}
SPOTS[3] = SPOTS[2] + SPOTS[1]; SPOTS[5] = SPOTS[4] + SPOTS[1]


def tile(a, b):
    """Una ficha entera, con sus puntos tallados, tumbada boca arriba."""
    top = EBONY + IVORY; back = slab(1, 2, EBONY / 2, EBONY, ebony(), r=.15, edge=.06); o = slab(1, 2, EBONY + IVORY / 2, IVORY, ivory(), r=.15, edge=.07)
    cuts = [box((.8, .045, .07), paint(), (0, 0, top), r=.012, seg=3)] + [dimple(x, y + s, top, .118) for n, s in ((a, .5), (b, -.5)) for x, y in SPOTS[n]]
    carve(o, cuts); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH')
    for c in cuts: bpy.data.objects.remove(c, do_unlink=True)
    pin = lathe([(0, top - .02), (.105, top - .02), (.107, top + .012), (.09, top + .034), (.05, top + .048), (0, top + .05)], [brass()], 96)
    return [back, o, pin]


@icon
def domino():
    stand(tile(5, 3), yaw=-20, pitch=-6, roll=-21, scale=1.13, at=(.62, .55, .16))
    stand(tile(6, 6), yaw=-15, pitch=-8, roll=13, scale=1.27, at=(-.34, -.35, -.06))
    studio(11, 0, 17, 100, (0, 0, .1))
