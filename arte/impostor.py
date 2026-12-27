"""El impostor: un peón con sombrero, antifaz y el cuello del abrigo subido."""
from basta import *
from iconos import mask


@icon
def impostor():
    skin = china(); coat = enamel(VIOLET); felt = enamel('#2a2368')
    body = [
        lathe([(0, -1.5), (0, -1.5), (1.04, -1.5), (1.12, -1.4), (1.08, -1.2), (.84, -.86), (.62, -.42), (.5, -.1), (0, -.1)], [coat]),
        ring(1.07, .085, gold(), (0, 0, -1.34)),
        # El cuello subido
        lathe([(.42, -.34), (.42, -.34), (.7, -.3), (.86, .06), (.8, .1), (.6, -.12), (.42, -.2)], [coat]),
        ball((0, 0, .44), .8, skin),
        # El sombrero: ala, copa y cinta
        lathe([(0, .84), (.6, .82), (1.16, .74), (1.3, .8), (1.26, .9), (1.02, .92), (.74, .98), (0, 1.0)], [felt]),
        lathe([(.76, .92), (.76, .92), (.72, 1.34), (.64, 1.62), (.44, 1.72), (.2, 1.62), (0, 1.58)], [felt]),
        ring(.755, .1, gold(), (0, 0, 1.03)),
        join(mask(ink(), .22, rim=False), (0, -.75, .5), (0, 0, 0), .6),
    ]
    join(body, rot=(math.radians(-4), math.radians(7), math.radians(-14))); studio(11, 0, 17, 100, (0, 0, .1))
