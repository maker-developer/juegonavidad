"""La cámara de «En vivo»: sus dos carretes, el parasol y la luz roja encendida."""
from basta import *


def reel(R, at):
    """Un carrete de frente: oro por fuera, cinco agujeros y su eje."""
    up = (math.radians(90), 0, 0)
    c = [lathe([(0, -.14), (0, -.14), (R * .9, -.14), (R, -.07), (R, .07), (R * .9, .14), (R * .9, .14), (R * .78, .14), (R * .78, .14), (R * .74, .08), (R * .74, .08), (0, .08)], [gold()], 96)]
    for i in range(5): a = TAU * i / 5 + .3; c.append(lathe([(0, 0), (0, 0), (R * .19, 0), (R * .19, .1), (R * .16, .12), (0, .12)], [ink()], 40)); c[-1].location = (R * .46 * math.cos(a), R * .46 * math.sin(a), 0)
    c.append(ball((0, 0, .1), R * .15, enamel(CORAL), (1, 1, .7)))
    return join(c, at, up)


@icon
def vivo():
    side = (0, math.radians(90), 0)
    parts = [box((1.85, .92, 1.2), enamel(CORAL), (-.28, 0, -.46), r=.28, seg=12), box((1.87, .94, .2), china(), (-.28, 0, -.42), r=.08), reel(.6, (-.76, 0, .62)), reel(.48, (.36, 0, .56))]
    parts.append(join([lathe([(0, 0), (0, 0), (.3, 0), (.3, 0), (.32, .12), (.62, .66), (.66, .72), (.62, .77), (.55, .74), (.3, .3), (.3, .3), (0, .3)], [mat('#2c2366', .3)]), ring(.33, .06, gold(), (0, 0, .1)), ball((0, 0, .32), .27, enamel(SKY), (1, 1, .5))], (.6, 0, -.46), side))
    parts += [ball((-.86, -.47, -.74), .13, enamel(MANGO), (1, .6, 1))]
    join(parts, rot=(math.radians(-7), 0, math.radians(-22))); studio(12, 0, 17, 100, (.02, 0, .0))
