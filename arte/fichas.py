"""python fichas.py <renders de domino.py> <carpeta de salida>   Recorta la ficha y su dorso, monta los puntos de cada mitad y teje la madera y el paño."""
import os, sys
import numpy as np
from PIL import Image

U = 144
# Lo que asoma alrededor de la cara, en caras: a los lados, arriba y, con el canto, abajo. Es lo mismo que pone `domino.css`.
SIDE, TOP, FOOT = .04, .04, .24
SPAN, STRETCH = 2.5, 1.077
D, E = .27, .29
PIPS = {'1': [(0, 0)], '2v': [(-D, -D), (D, D)], '2h': [(D, -D), (-D, D)], '3v': [(-D, -D), (0, 0), (D, D)], '3h': [(D, -D), (0, 0), (-D, D)],
        '4': [(-D, -D), (D, -D), (-D, D), (D, D)], '5': [(-D, -D), (D, -D), (0, 0), (-D, D), (D, D)],
        '6v': [(x, y) for x in (-D, D) for y in (-E, 0, E)], '6h': [(x, y) for y in (-D, D) for x in (-E, 0, E)]}


def body(src, w, h):
    """La cara, de `w` × `h`, en el centro de la foto; se estira para deshacer la inclinación de la cámara."""
    im = Image.open(src).convert('RGBa'); k = im.width / SPAN; c = im.width / 2
    x0, x1 = c - (w / 2 + SIDE) * k, c + (w / 2 + SIDE) * k; y0, y1 = c - (h / 2 + TOP) / STRETCH * k, c + (h / 2 + FOOT) / STRETCH * k
    return im.resize((round((w + 2 * SIDE) * U), round((h + TOP + FOOT) * U)), Image.LANCZOS, box=(x0, y0, x1, y1)).convert('RGBA')


def dot(src, r=.108, span=.4):
    """El punto, con un borde que se funde en el marfil."""
    im = Image.open(src).convert('RGB'); n = im.width; px = round(span * U); y, x = np.mgrid[0:n, 0:n]; k = n / span
    d = np.hypot((x - n / 2) / k, (y - n / 2) / k * STRETCH) / r; a = np.clip((1.1 - d) / .1, 0, 1)
    o = np.dstack([np.asarray(im), (a * 255).astype('uint8')]).astype('uint8'); out = Image.fromarray(o, 'RGBA').convert('RGBa')
    return out.resize((px, round(px * STRETCH)), Image.LANCZOS)


def half(d, spots):
    o = Image.new('RGBa', (U, U))
    for x, y in spots: o.paste(d, (round((.5 + x) * U - d.width / 2), round((.5 + y) * U - d.height / 2)), d.getchannel('a'))
    return o.convert('RGBA')


def weave(h, w, ax, ay, power, seed):
    """Ruido que casa consigo mismo por los cuatro lados, estirado a lo largo."""
    rng = np.random.default_rng(seed); f = np.fft.fft2(rng.standard_normal((h, w))); ky, kx = np.meshgrid(np.fft.fftfreq(h) * h * ay, np.fft.fftfreq(w) * w * ax, indexing='ij')
    k = np.hypot(kx, ky); k[0, 0] = 1; f *= k ** -power; f[0, 0] = 0; n = np.real(np.fft.ifft2(f)); return (n - n.mean()) / n.std()


def ramp(t, stops):
    xs = [s[0] for s in stops]; cs = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops]); return np.dstack([np.interp(t, xs, cs[:, i]) for i in range(3)])


def wood(w=720, h=240):
    """Nogal: vetas largas que se ondulan, y los poros, rayitas oscuras."""
    y = np.mgrid[0:h, 0:w][0] / h; warp = weave(h, w, 7, 1, 1.9, 4) * .05
    rings = np.sin((y + warp) * 2 * np.pi * 9 + weave(h, w, 9, 1, 2.1, 8) * 1.3); fine = weave(h, w, 26, 1, .95, 15); pores = np.clip(weave(h, w, 15, 1, .35, 23) - 1.5, 0, 2)
    t = np.clip(.5 + rings * .13 + fine * .11 + weave(h, w, 4, 1, 2.2, 31) * .1 - pores * .24, 0, 1)
    return Image.fromarray(ramp(t, [(0, '#1d0d07'), (.32, '#3c1f12'), (.6, '#5d3520'), (.85, '#7d4d2f'), (1, '#96643f')]).astype('uint8'))


def cloth(n=132):
    """El paño: solo la trama, en claro y oscuro, para ponerla sobre cualquier color."""
    t = weave(n, n, 1, 1, .28, 3) * .6 + weave(n, n, 1, 3.5, .5, 5) * .35 + weave(n, n, 3.5, 1, .5, 6) * .35
    o = np.zeros((n, n, 4), 'uint8'); o[..., :3] = np.where(t > 0, 255, 0)[..., None]; o[..., 3] = np.clip(np.abs(t) * np.where(t > 0, 9, 17), 0, 60); return Image.fromarray(o, 'RGBA')


if __name__ == '__main__':
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); save = lambda im, k, q=82, **x: im.save(os.path.join(dst, k + '.webp'), 'WEBP', quality=q, method=6, **x)
    for k in ('ficha', 'dorso'):
        for o, (w, h) in (('v', (1, 2)), ('h', (2, 1))): save(body(os.path.join(src, f'{k}-{o}.png'), w, h), f'{k}-{o}', alpha_quality=80)
    d = dot(os.path.join(src, 'punto.png'))
    for k, spots in PIPS.items(): save(half(d, spots), 'pip' + k, 84, alpha_quality=80)
    # Los largueros de los lados llevan la veta de arriba abajo.
    save(wood(), 'nogal', 72); save(wood(360, 120).rotate(90, expand=True), 'nogal-v', 70); save(cloth(), 'pano', 40, alpha_quality=38)
    names = [f'{k}-{o}' for k in ('ficha', 'dorso') for o in 'vh'] + ['pip' + k for k in PIPS] + ['nogal', 'nogal-v', 'pano']
    print({k: os.path.getsize(os.path.join(dst, k + '.webp')) for k in names})
