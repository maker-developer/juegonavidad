"""python hornear.py <carpeta> <píxeles> <muestras> [nombre…]   Saca del horno los iconos que se pidan, o todos."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from impostor import *
from microfono import *
from pareja import *
from gestos import *
from vivo import *
from parchis import *
from ajedrez import ajedrez, damas

if __name__ == '__main__':
    out, px, samples = os.path.abspath(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
    for name in sys.argv[4:] or ICONS:
        try: clear(); ICONS[name](); shoot(os.path.join(out, name + '.png'), px, samples)
        except Exception as e: print(f'FALLO {name}: {type(e).__name__}: {e}', flush=True)
