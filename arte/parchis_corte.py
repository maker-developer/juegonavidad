"""python parchis_corte.py <carpeta de renders> <carpeta de salida>   Deja el tablero, las fichas y las caras del dado como se usan."""
import glob, os, sys
import numpy as np
from PIL import Image


def lift(im, k):
    """Más luz sin perder color: sube el canal más alto y los otros dos le siguen. Sin esto, el rojo y el verde se apagan sobre su propia casilla."""
    a = np.asarray(im).astype('float32') / 255; m = a[..., :3].max(-1, keepdims=True); f = (1 - (1 - m) ** k) / np.maximum(m, 1e-3)
    a[..., :3] = np.clip(a[..., :3] * f, 0, 1); return Image.fromarray((a * 255).round().astype('uint8'), 'RGBA')


if __name__ == '__main__':
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True)
    for f in sorted(glob.glob(os.path.join(src, '*-[0-6].png'))):
        k = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGBA')
        if k.startswith('ficha'): im = lift(im, 1.35)
        # La cara del dado viene con margen: se queda en 132 píxeles.
        if k.startswith('dado'): im = im.crop((14, 8, 146, 140))
        im.save(os.path.join(dst, k + '.webp'), 'WEBP', quality=86, method=6, alpha_quality=90)
