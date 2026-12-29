"""python abc.py <salida.webp>   Las letras del dado, en una sola imagen: cada punto guarda lo lejos que está del borde. Así salen nítidas a cualquier tamaño."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

LETTERS, CELL, COLS, ROWS, BIG, SPREAD = 'ABCDEFGHJLMNOPRSTV', 128, 8, 4, 4, 11
FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ios', 'Sabichoso', 'Recursos', 'Shrikhand-Regular.ttf')


def far(inside):
    """A cuántos puntos queda el más cercano de fuera, en cada punto de dentro."""
    n = inside.shape[0]; d = np.where(inside, 1e9, 0.)
    # Primero por columnas y luego por filas: es exacto y basta con numpy.
    for y in range(1, n): d[y] = np.minimum(d[y], d[y - 1] + 1)
    for y in range(n - 2, -1, -1): d[y] = np.minimum(d[y], d[y + 1] + 1)
    d2 = np.minimum(d, 4096) ** 2; x = np.arange(n); reach = SPREAD * BIG + 2; out = d2.copy()
    for k in range(1, reach + 1):
        out[:, k:] = np.minimum(out[:, k:], d2[:, :-k] + k * k); out[:, :-k] = np.minimum(out[:, :-k], d2[:, k:] + k * k)
    return np.sqrt(out)


def glyph(c):
    n = CELL * BIG; f = ImageFont.truetype(FONT, int(n * .98)); im = Image.new('L', (n, n)); d = ImageDraw.Draw(im); x0, y0, x1, y1 = d.textbbox((0, 0), c, font=f)
    # Todas del mismo alto; las muy anchas se estrechan un poco.
    room = n - 2 * SPREAD * BIG; k = min(1, room / max(x1 - x0, y1 - y0)); f = ImageFont.truetype(FONT, int(n * .98 * k)); x0, y0, x1, y1 = d.textbbox((0, 0), c, font=f)
    d.text(((n - x0 - x1) / 2, (n - y0 - y1) / 2), c, font=f, fill=255); a = np.asarray(im) > 127
    v = (far(a) - far(~a)) / BIG; v = v.reshape(CELL, BIG, CELL, BIG).mean((1, 3))
    return np.clip(.5 + v / SPREAD / 2, 0, 1), k


w = np.zeros((CELL * ROWS, CELL * COLS))
for i, c in enumerate(LETTERS):
    g, k = glyph(c); x, y = i % COLS * CELL, i // COLS * CELL; w[y:y + CELL, x:x + CELL] = g; print(c, round(k, 2), end=' ')
Image.fromarray((w * 255).round().astype('uint8')).convert('RGB').save(sys.argv[1], 'WEBP', quality=88, method=6); print(os.path.getsize(sys.argv[1]))
