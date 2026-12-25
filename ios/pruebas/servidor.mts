/** El servidor de verdad, con lo raro asegurado: en cada partida salen los dos minijuegos y un desempate. */
import { Room } from '../../server/game.ts';

const R = Room.prototype as any;
const seguir = R.afterLanding;
R.afterLanding = function () {
  this.vistos ??= new Set<string>();
  const kind = this.turnCount === 2 ? 'relampago' : this.turnCount === 3 ? 'probable' : null;
  if (kind && !this.move?.again && !this.vistos.has(kind)) {
    this.vistos.add(kind);
    this.miniQueue = [kind];
    this.startMini();
    this.mini.total = 2;
    return;
  }
  seguir.call(this);
};
const cerrar = R.finalClose;
R.finalClose = function () {
  cerrar.call(this);
  this.players.forEach((p: any, i: number) => { if (i < 3) p.score = 640; else p.score = Math.min(p.score, 520 - i * 70); });
  this.changed();
};
await import('../../server/index.ts');
