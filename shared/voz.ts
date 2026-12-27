import type { RoomView } from './types.ts';

/*
 * La voz en vivo: lo que se dicen el servidor (`server/microfono.ts`) y los aparatos (`client/src/microfono.ts`).
 *
 * `voz:hola` {tab, mic}      «aquí estoy», al entrar, al volver y cada vez que se abre o se cierra el micrófono.
 * `voz:gente` Crew           quién está, quién tiene el micrófono abierto y quién comparte casa.
 * `voz:a` / `voz:de`         lo que dos teléfonos necesitan para conectarse entre sí. El servidor solo lo pasa.
 * `voz:pide` {ids}           a quiénes hay que traerme por el servidor, porque directo no llegan (todavía).
 * `voz:hace-falta` {on}      a quien habla: alguien te oye por el servidor, manda también por aquí.
 * `voz:trozo`                40 ms de voz por el servidor.
 * `voz:habla` {id, on}       está hablando: su foto se ilumina, también en la TV.
 * `voz:calla` Hush           ahora no se oye, porque hay una respuesta en juego.
 * `voz:juntos` {ids}         quiénes están en mi mismo cuarto: ya se oyen en persona. Los demás de la sala, no.
 */

/** Alguien de la sala con la voz lista. `tab`: desde qué aparato; si abre el juego en otro, manda el último. */
export interface Mate { id: string; tab: string; mic: boolean; on: boolean }
export interface Crew {
  people: Mate[];
  /** Quienes están a mi lado: el teléfono no repite su voz. Lo dijo alguien o, mientras nadie lo diga, entran por mi misma conexión. */
  near: string[];
  /** Antes de abrir el micrófono hay que preguntar quién está al lado: no se sabe y puede que haya alguien. */
  ask: boolean;
  /** ¿Puede ir la voz por el servidor? Tiene un tope al mes. */
  relay: boolean;
  hush: Hush;
}
/** `yo`: estoy respondiendo y no oigo a los demás. `todos`: respondemos todos a la vez y nadie oye a nadie. */
export type Hush = '' | 'yo' | 'todos';

/**
 * Quien está respondiendo no oye a los demás hasta que contesta: podrían soplarle. Es la regla del chat de la sala, y además quien roba
 * y los minijuegos en los que hay una respuesta buena.
 * `spot` lo dice la mesa (`room.onTheSpot`); `all`, si en ese juego responden todos a la vez. Un juego nuevo queda cubierto con eso.
 */
export function hushOf(r: RoomView, id: string, spot: boolean, all: boolean): Hush {
  const [t, g] = [r.turn, r.mini];
  // En El impostor la mesa sigue hablando: solo quien cayó y dice la palabra se queda sin oír. Si cayeron dos, se oyen para ponerse de acuerdo.
  if (r.phase === 'guess') return r.impostor?.caught?.length === 1 && r.impostor.caught[0] === id ? 'yo' : '';
  if (r.phase === 'finalAsk' || r.phase === 'tieAsk' || (spot && all)) return 'todos';
  if (spot) return r.phase === 'answer' && t && t.answer !== null ? '' : 'yo';
  if (r.phase === 'stealAnswer') return t?.thiefId === id && t.thiefAnswer === null ? 'yo' : '';
  // La bomba pasa de mano en mano a gritos: esa se queda abierta.
  if (r.phase === 'miniAsk' && g && (g.question || g.range) && !g.holder && (!g.duel || g.duel.includes(id))) return r.players.find((p) => p.id === id)?.done ? '' : 'yo';
  return '';
}

// ───────── Los trozos que pasan por el servidor ─────────

/** 40 milisegundos a 16 kHz con 4 bits por muestra, y 4 bytes delante: por dónde iba la onda, el paso, y el número de trozo con la marca de «terminé». */
export const RATE = 16_000;
export const FRAME = 640;
export const BYTES = 4 + FRAME / 2;

const STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449,
  494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493,
  10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
];
const SHIFT = [-1, -1, -1, -1, 2, 4, 6, 8];
const short = (v: number) => (v > 32767 ? 32767 : v < -32768 ? -32768 : v);
const rung = (v: number) => (v < 0 ? 0 : v > 88 ? 88 : v);

/** Comprime trozos seguidos de una misma voz (IMA ADPCM). Cada trozo se entiende solo: si uno se pierde, el siguiente suena bien. */
export class Packer {
  private step = 0;
  private n = 0;
  pack(pcm: Float32Array, last = false): Uint8Array {
    const out = new Uint8Array(BYTES);
    let was = short(Math.round((pcm[0] || 0) * 32767)), i = this.step;
    out[0] = was & 255; out[1] = (was >> 8) & 255; out[2] = i; out[3] = ((this.n++ & 127) << 1) | (last ? 1 : 0);
    for (let k = 0; k < FRAME; k++) {
      let gap = Math.round((pcm[k] || 0) * 32767) - was, code = 0, s = STEPS[i];
      if (gap < 0) { code = 8; gap = -gap; }
      let move = s >> 3;
      if (gap >= s) { code |= 4; gap -= s; move += s; }
      s >>= 1;
      if (gap >= s) { code |= 2; gap -= s; move += s; }
      s >>= 1;
      if (gap >= s) { code |= 1; move += s; }
      was = short(code & 8 ? was - move : was + move);
      i = rung(i + SHIFT[code & 7]);
      out[4 + (k >> 1)] |= k & 1 ? code << 4 : code;
    }
    this.step = i;
    return out;
  }
}
export interface Piece { pcm: Float32Array; n: number; last: boolean }
export function unpack(b: Uint8Array): Piece | null {
  if (b.length !== BYTES || b[2] > 88) return null;
  const pcm = new Float32Array(FRAME);
  let was = ((b[0] | (b[1] << 8)) << 16) >> 16, i = b[2];
  for (let k = 0; k < FRAME; k++) {
    const code = k & 1 ? b[4 + (k >> 1)] >> 4 : b[4 + (k >> 1)] & 15, s = STEPS[i];
    let move = s >> 3;
    if (code & 4) move += s;
    if (code & 2) move += s >> 1;
    if (code & 1) move += s >> 2;
    was = short(code & 8 ? was - move : was + move);
    i = rung(i + SHIFT[code & 7]);
    pcm[k] = was / 32768;
  }
  return { pcm, n: b[3] >> 1, last: !!(b[3] & 1) };
}
