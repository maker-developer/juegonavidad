"""El micrófono de la voz en vivo: abierto, con su rejilla de acero y su aro de oro, y apagado, gris y con la raya de «quitado»."""
from basta import *


def capsule(body, trim, net):
    """La cápsula: abajo esmalte, arriba una rejilla de verdad sobre un fondo oscuro. Alargada, para que no parezca un globo terráqueo."""
    R, foot, waist, top = .66, -.86, -.02, 1.5
    g = [lathe([(0, foot), (0, foot), (R * .5, foot + .06), (R * .86, foot + .24), (R, foot + .5), (R, waist), (R, waist), (0, waist)], [body])]
    dome = [(R * .93 * math.cos(a), top - R + R * .93 * math.sin(a)) for a in (math.radians(d) for d in range(0, 91, 6))]
    g.append(lathe([(R * .93, waist), *dome], [ink()], fine=1))
    at = lambda d: (R * math.cos(math.radians(d)), top - R + R * math.sin(math.radians(d)))
    # Las varillas van tumbadas, como en los micrófonos de la radio; de pie, solo unas pocas.
    g += [ring(r, .062, net, (0, 0, z)) for r, z in ((R, .27), (R, .53), (R, .79), at(24), at(50))]
    for i in range(6):
        t = TAU * (i + .5) / 6
        g.append(wire([(r * math.cos(t), r * math.sin(t), z) for r, z in [(R, waist), *(at(d) for d in range(0, 91, 15))]], .05, net))
    g += [ring(R + .03, .12, trim, (0, 0, waist)), lathe([(0, top - .06), (.2, top - .06), (.22, top), (.14, top + .06), (0, top + .07)], [net])]
    return g


def cradle(m):
    """La horquilla, el pie y la base."""
    R, z, w = 1.04, -.2, .14; arc = [(R * math.sin(math.radians(a)), 0, z - R * math.cos(math.radians(a))) for a in range(-90, 91, 12)]
    return [wire([(-R, 0, .12), (-R, 0, 0), *arc, (R, 0, 0), (R, 0, .12)], w, m), ball((-R, 0, .12), .175, m), ball((R, 0, .12), .175, m), lathe([(w, -1.62), (w, -1.62), (w, -1.16), (w, -1.16)], [m], fine=1),
            lathe([(0, -1.78), (0, -1.78), (.6, -1.78), (.72, -1.7), (.7, -1.58), (.34, -1.5), (0, -1.48)], [m])]


def mic(body, trim, net, arm): return [join(capsule(body, trim, net) + cradle(arm), (0, 0, .14))]


@icon
def micro(): join(mic(enamel(CORAL), gold(), steel(), gold()), rot=(math.radians(-6), math.radians(9), 0)); studio(9, 0, 17, 100, (0, 0, -.02))


@icon
def micro_no(): join([join(mic(grey(), steel(), steel(), steel()))] + slash(-.02, -1.4), rot=(math.radians(-6), 0, 0)); studio(9, 0, 17, 100, (0, 0, -.02))


if __name__ == '__main__':
    import sys
    out, px, samples = os.path.abspath(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for name in sys.argv[4:] or ('micro', 'micro_no'): clear(); ICONS[name](); shoot(os.path.join(out, name + '.png'), px, samples)
