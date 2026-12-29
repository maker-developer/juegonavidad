"""python ajedrez_corte.py <carpeta de renders> <carpeta de salida>   Deja las piezas, las fichas y los tableros de los dos juegos como se usan.

Todas las piezas de un juego salen con el mismo recorte: así la página las pone con las mismas medidas (ver Piezas3d en client/src/Escaque.tsx)."""
import os, sys
from PIL import Image

# De una casilla: lo que se ve desde el centro del render hacia cada lado, y cuánto mide el render.
CHESS, DAMAS = (1.8, .55, .86, .80), (1.24, .46, .53, .49)

if __name__ == '__main__':
    src, dst = sys.argv[1:3]
    for game, names, (span, side, up, down) in (('ajedrez', [c + k for c in 'wb' for k in 'PNBRQK'] + ['wC'], CHESS), ('damas', ['bf', 'bd', 'rf', 'rd'], DAMAS)):
        out = os.path.join(dst, game); os.makedirs(out, exist_ok=True)
        for k in names:
            im = Image.open(os.path.join(src, k + '.png')).convert('RGBA'); u = im.width / span; c = im.width / 2
            im = im.crop(tuple(round(v) for v in (c - side * u, c - up * u, c + side * u, c + down * u)))
            im.save(os.path.join(out, ('campana' if k == 'wC' else k) + '.webp'), 'WEBP', quality=84, method=6, alpha_quality=90)
    for k in ('ajedrez-8', 'damas-8', 'damas-10'):
        game, n = k.split('-'); im = Image.open(os.path.join(src, f'tablero-{k}.png')).convert('RGBA')
        im.save(os.path.join(dst, game, f'tablero-{n}.webp'), 'WEBP', quality=84, method=6, alpha_quality=80)
