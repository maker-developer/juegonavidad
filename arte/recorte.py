"""python recorte.py <carpeta de renders> <carpeta de salida>   Recorta, centra y deja cada icono en el tamaño en que se usa."""
import glob, os, re, sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageFilter

SMALL, BIG = 160, 400
# Los que también se ven grandes: láminas de reglas, avisos, cartas, minijuegos, relojes y final.
WIDE = set('guino cejas lengua beso silbido bostezo tijera cuadrado domino parchis ajedrez damas reloj3 reloj5 reloj10 dado ruleta apuesta bote trofeo robo rato15 rato30 rato45 rato60 pausa estrella regalo carbon escudo doble cambio sorpresa cohete carcel pasos vuelta comer probable reflejos bomba memoria minoria lluvia robin terremoto marea taxi cumple invita casa fiesta espadas rayo diana antifaz_claro corona crono podio medalla etiqueta huella lugar pizza paraguas micro'.split())
INK = (27, 21, 64)
# Las caras de los gestos van todas con el mismo recorte, para que midan igual lleven o no algo al lado.
FACES = set('guino cejas lengua beso silbido bostezo'.split())
# Los que no miden lo mismo que los demás.
MEDIUM = {**dict.fromkeys('manzana lucero pez luna llave inflable limon'.split(), 280), **dict.fromkeys(('medalla1', 'medalla2', 'medalla3'), 260), **dict.fromkeys('mundo cine series deportes musica cuba mezcla basta letra impostor domino cuadrado parchis ajedrez damas'.split(), 520)}


def box(im, edge=10):
    return im.getchannel('A').point(lambda v: 255 if v > edge else 0).getbbox()


def frame(b, fill=.95):
    """Un cuadrado con la pieza centrada."""
    w, h = b[2] - b[0], b[3] - b[1]; s = max(w, h) / fill; cx, cy = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    return cx - s / 2, cy - s / 2, s


def cut(im, f, px):
    x, y, s = f; k = px / s
    # Con el alfa ya multiplicado, para que el borde no arrastre negro. «RGBa» es justo eso.
    return im.convert('RGBa').transform((px * 4, px * 4), Image.AFFINE, (1 / k / 4, 0, x, 0, 1 / k / 4, y), Image.BICUBIC).resize((px, px), Image.LANCZOS).convert('RGBA')


def ring(im, w):
    """Un filo oscuro alrededor, para lo que va encima de una foto."""
    a = im.getchannel('A'); big = a.filter(ImageFilter.MaxFilter(2 * w + 1)).filter(ImageFilter.GaussianBlur(w * .35)); under = Image.new('RGBA', im.size, INK + (0,)); under.putalpha(big)
    return Image.alpha_composite(under, im)


# Cuánto aire lleva cada tira alrededor de la pieza quieta: lo mismo que pone Horno.tsx.
ROOM = {'rueda': 1.08, 'giro': 1, 'salto': 1.56, 'charla': 1.04}


def strip(files, px, out, q, room):
    ims = [Image.open(f).convert('RGBA') for f in files]; f = frame(box(ims[0]), .95 / room); w = Image.new('RGBA', (px * len(ims), px))
    for i, im in enumerate(ims): w.paste(cut(im, f, px), (px * i, 0))
    w.save(out, 'WEBP', quality=q, method=6, alpha_quality=60)


def still(f, dst):
    """Un icono, en chico y, si hace falta, en grande."""
    k = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGBA'); at = (im.width * .248, im.height * .236, im.width * .528) if k in FACES else frame(box(im), .9 if k == 'corona' else .95)
    for px, name, q in ((SMALL, k, 76), (BIG, k + '-g', 70)):
        if px == BIG:
            if k not in WIDE and k not in MEDIUM: continue
            px = MEDIUM.get(k, px)
        o = cut(im, at, px)
        if k == 'corona': o = ring(o, max(2, round(px * .022)))
        o.save(os.path.join(dst, name + '.webp'), 'WEBP', quality=q, method=6, alpha_quality=60)


def pedestal(f, dst, w=400):
    """El pedestal del podio en tres partes: la tapa y el pie guardan su proporción, y el cuerpo, de unas pocas líneas, se estira."""
    im = Image.open(f).convert('RGBA'); im = im.crop(box(im)); h = round(im.height * w / im.width); im = im.resize((w, h), Image.LANCZOS); top, foot = round(w * .36), round(w * .3)
    for name, y0, y1, tall in (('tapa', 0, top, None), ('cuerpo', top - 1, h - foot + 1, 24), ('pie', h - foot, h, None)):
        o = im.crop((0, y0, w, y1)); o = o.resize((w, tall), Image.BOX) if tall else o
        o.save(os.path.join(dst, f'{os.path.basename(f)[:-4]}-{name}.webp'), 'WEBP', quality=78, method=6, alpha_quality=70)


def button(src, dst):
    """El pulsador: los tres estados caen en el mismo sitio."""
    b = [(n, Image.open(os.path.join(src, f'boton_{n}.png')).convert('RGBA')) for n in ('dado', 'espera', 'ya')]; at = frame([f(x) for f, x in zip((min, min, max, max), zip(*(box(im) for _, im in b)))], .99)
    for n, im in b: cut(im, at, 720).save(os.path.join(dst, f'boton_{n}.webp'), 'WEBP', quality=70, method=6, alpha_quality=60)


if __name__ == '__main__':
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); shots = lambda k: sorted(glob.glob(os.path.join(src, k + '[0-9][0-9].png')))
    with ProcessPoolExecutor() as ex:
        jobs = [ex.submit(still, f, dst) for f in sorted(glob.glob(os.path.join(src, '*.png'))) if 'boton_' not in f and 'peana' not in f and (not re.search(r'\d\d\.png$', f) or 'rato' in f)]
        # Las animaciones: todas las fotos en una tira, con el mismo recorte. La primera es la pieza quieta.
        jobs += [ex.submit(strip, shots(k), px, os.path.join(dst, name + '.webp'), q, ROOM[k]) for k, name, px, q in (('rueda', 'rueda', 112, 76), ('rueda', 'rueda-g', 208, 66), ('salto', 'salto', 160, 76), ('charla', 'charla', 112, 76), ('giro', 'giro-g', 208, 66))]
        jobs += [ex.submit(pedestal, f, dst) for f in glob.glob(os.path.join(src, 'peana?.png'))]
        jobs.append(ex.submit(button, src, dst)); [j.result() for j in jobs]
    print(f'{len(os.listdir(dst))} fotos, {sum(os.path.getsize(os.path.join(dst, f)) for f in os.listdir(dst)) // 1024} KB')
