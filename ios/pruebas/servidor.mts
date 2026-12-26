/**
 * El servidor de verdad, con lo raro asegurado: al terminar el primer turno sale lo que diga EXTRAS, en orden
 * (minijuegos, `carta`, `carcel` o `reto`, que es escoger rival para un duelo), y la final acaba en empate.
 */
import { Room } from '../../server/game.ts';

const R = Room.prototype as any;
const extras = (process.env.EXTRAS ?? '').split(',').filter(Boolean);
const seguir = R.afterLanding;
R.afterLanding = function () {
  if (this.turnCount < 1 || this.move?.again) return seguir.call(this);
  this.pendientes ??= [...extras];
  this.jugada ??= this.move;
  const que = this.pendientes.shift();
  if (!que) return seguir.call(this);
  const p = this.get(this.turn.targetId);
  this.mini = null;
  this.move = { ...this.jugada, pick: null, card: null };
  if (que === 'carta') {
    this.deck = [{ id: 'terremoto', title: '¡Terremoto!', text: 'Todas las fichas cambian de sitio' }];
    return this.openCard(p);
  }
  if (que === 'carcel') {
    p.jail = true;
    Object.assign(this.move, { icon: 'carcel', text: `${p.name} va a la cárcel: si falla la próxima, no tira` });
    return this.go('landed', 4000, () => this.afterLanding());
  }
  if (que === 'reto') {
    this.move.pick = 'duelo';
    const rival = this.live().find((x: any) => x !== p).id;
    return this.go('pick', 6000, () => this.picked(rival));
  }
  this.miniQueue = [que];
  this.startMini(true);
  // Una ronda basta para verlo; en la prueba de toques, los reflejos llevan las suyas por si se escapa alguna.
  if (!process.env.PRIMERO) this.mini.total = que === 'memoria' ? 2 : 1;
};
const cerrar = R.finalClose;
R.finalClose = function () {
  cerrar.call(this);
  this.players.forEach((p: any, i: number) => { if (i < 3) p.score = 640; else p.score = Math.min(p.score, 520 - i * 70); });
  this.changed();
};
// PRIMERO=1: el primer turno es de quien juega con la app, para que la prueba de toques no dependa de la ruleta.
if (process.env.PRIMERO) {
  const alAzar = R.pickOne;
  R.pickOne = function (lista: any[]) {
    return (this.turnCount === 0 && lista.find((x) => x?.bot === false)) || alAzar.call(this, lista);
  };
}
await import('../../server/index.ts');
