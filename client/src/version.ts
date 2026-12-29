import { viewNow } from './chat.ts';
import { sheetNow } from './cuenta.ts';
import { build } from './fallos.ts';
import { layered } from './layers.ts';
import { onStrange, roomNow, socket, voices } from './net.ts';

/*
 * Al publicar una versión nueva, quien tenía la página abierta se queda con la de antes: un juego que esa página no conoce la rompería.
 * El servidor dice al conectar cuál es la publicada. Si es otra, la página se vuelve a cargar sola en cuanto no estorbe:
 * en el inicio o en la sala, sin nada abierto encima, sin escribir y sin voz. A mitad de una partida no, salvo que no la pueda pintar.
 */

/** La publicada, cuando no es la de esta página. */
let latest = '';
let trying = false;
let wait = 0;

const quiet = () => {
  const r = roomNow();
  return (!r || r.phase === 'lobby') && !voices() && !viewNow() && !sheetNow() && !layered()
    && !document.querySelector('dialog[open]') && !document.fullscreenElement && !document.activeElement?.matches('input, textarea');
};

/** Vuelve a cargar. Si ya hay otra versión, se suelta antes la página guardada para abrir sin señal (sw.js): es la vieja, y con la red lenta saldría otra vez. */
export async function fresh() {
  try { if (latest) for (const k of await caches.keys()) await (await caches.open(k)).delete('/'); } catch { /* sin copia guardada */ }
  location.reload();
}

async function update(must = false) {
  if (!latest || trying || Date.now() < wait || !(must || quiet())) return;
  trying = true;
  wait = Date.now() + 30_000;
  try {
    // Una vez por versión: si no llegara a cambiar, no se recarga sin parar. Y solo cuando ya se puede traer.
    if (sessionStorage.getItem('version') !== latest && (await (await fetch('/', { cache: 'no-store' })).text()).includes(latest) && (must || quiet())) {
      sessionStorage.setItem('version', latest);
      await fresh();
    }
  } catch { /* sin señal, o en modo privado: se queda como está */ }
  trying = false;
}

socket.on('version', (v: string) => {
  latest = v && v !== build && build !== 'desarrollo' ? v : '';
  wait = 0;
  void update();
});
onStrange(() => void update(true));
setInterval(() => void update(), 4000);
document.addEventListener('visibilitychange', () => void update());
