"""La casa nueva, de frente, con las cajas de la mudanza a los lados y el dado encima. Es la pantalla de la dirección vieja (`client/mudanza.html`)."""
import sys
from iconos import *

CARD, FLAP, TAPE = '#e8a75c', '#f3bd78', '#fff0cf'
UP = (math.radians(90), 0, 0)


def crate(w, h, at, turn=0):
    """Una caja de cartón cerrada, con su cinta por encima y por delante."""
    d = w * .92; m, t = mat(CARD, .55, coat=.25), mat(TAPE, .3)
    parts = [box((w, d, h), m, r=.045), box((w * .47, d * .985, .05), mat(FLAP, .55, coat=.25), (-w * .245, 0, h / 2 + .01), r=.02), box((w * .47, d * .985, .05), mat(FLAP, .55, coat=.25), (w * .245, 0, h / 2 + .01), r=.02),
             box((w * .2, d + .03, .03), t, (0, 0, h / 2 + .04), r=.012), box((w * .2, .03, h * .36), t, (0, -d / 2 - .012, h / 2 - h * .18 + .04), r=.012)]
    return join(parts, at, (0, 0, math.radians(turn)))


def mudanza():
    wall = mat('#fff3da', .4)
    # El suelo: un disco de la mesa del juego.
    lathe([(0, -1.5), (0, -1.5), (2.06, -1.5), (2.2, -1.42), (2.2, -1.3), (2.1, -1.22), (1.94, -1.2), (1.94, -1.2), (0, -1.2)], [china()], 160)
    lathe([(0, -1.26), (0, -1.26), (1.78, -1.26), (1.84, -1.2), (1.8, -1.14), (0, -1.12)], [enamel(GREEN)], 160)
    was = set(bpy.data.objects)
    # La casa.
    box((1.9, 1.3, 1.5), wall, (0, .3, -.4), r=.1)
    plate([rounded([(-.93, 0), (0, .93), (.93, 0)], .05)], wall, 1.26, .05, (0, .3, .28), UP)
    box((.32, .32, .72), enamel('#c8243c'), (.72, .55, 1.12), r=.05); box((.42, .42, .13), china(), (.72, .55, 1.46), r=.045)
    for s in (1, -1): box((1.86, 1.72, .2), enamel(CORAL), (s * .62, .25, .86), (0, math.radians(s * 45), 0), .085)
    ball((0, -.62, 1.44), .13, gold())
    door = [(-.33, -.62), (.33, -.62), (.33, .2), (.2, .44), (-.2, .44), (-.33, .2)]
    plate([rounded(band(rounded(door, .12), -.09, .001)[0], .02)], gold(), .1, .035, (0, -.37, -.54), UP)
    plate([rounded(door, .12)], enamel(SKY), .16, .04, (0, -.41, -.54), UP); ball((.2, -.52, -.6), .062, gold())
    box((.86, .34, .1), china(), (0, -.56, -1.09), r=.04)
    glow = mat('#ffcf4a', .2)
    for x in (-.64, .64):
        box((.36, .1, .42), gold(), (x, -.36, -.3), r=.045); box((.26, .12, .32), glow, (x, -.375, -.3), r=.03); box((.035, .13, .32), gold(), (x, -.38, -.3), r=.01); box((.26, .13, .035), gold(), (x, -.38, -.3), r=.01)
    ring(.24, .05, gold(), (0, -.36, .5), UP); ball((0, -.34, .5), .215, glow, (1, .3, 1))
    # Un poco más grande, sin despegarse del suelo.
    join([o for o in bpy.data.objects if o not in was], (0, 0, .184), scale=1.16)
    # Las cajas.
    crate(.86, .74, (-1.3, -.72, -.76), 9); crate(.58, .48, (-1.27, -.7, -.13), -12)
    crate(.86, .74, (1.3, -.72, -.76), -9)
    d = die((0, 0, math.radians(-33))); d.scale = (.235,) * 3; d.location = (1.3, -.72, -.12)
    studio(12, 0, 15.4, 100, (0, 0, .14))


if __name__ == '__main__':
    out, px, samples = os.path.abspath(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]); clear(); mudanza(); shoot(out, px, samples)
