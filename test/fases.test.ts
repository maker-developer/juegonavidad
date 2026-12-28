process.env.TIME_SCALE = '0.002';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Game, Phase } from '../shared/types.ts';

const { Room } = await import('../server/game.ts');

const OWN: Record<Exclude<Game, 'preguntas'>, Phase[]> = {
  basta: ['toss', 'letter', 'write', 'stop', 'check', 'marks', 'round', 'suddenIntro', 'sudden', 'suddenEnd'],
  impostor: ['secret', 'clue', 'vote', 'tally', 'unmask', 'guess', 'close'],
  domino: ['deal', 'tile', 'draw', 'pass', 'count'],
  cuadrado: ['sign', 'swap', 'show'],
  parchis: ['first', 'throw', 'tumble', 'move', 'walk', 'stuck', 'burn', 'crown'],
};

test('al empezar, ningún aviso lleva la fase de otro juego ni una partida a medias', () => {
  for (const game of ['preguntas', 'basta', 'impostor', 'domino', 'cuadrado', 'parchis'] as const) for (let people = 1; people <= 6; people++) {
    const seen: string[] = [];
    const room = new Room('AAAA', (r) => {
      const v = r.view(r.players[0]?.id ?? null);
      seen.push(v.phase);
      for (const [other, phases] of Object.entries(OWN)) assert.ok(other === v.game || !phases.includes(v.phase), `${game} con ${people}: sale «${v.phase}»`);
      if (v.phase !== 'lobby' && game !== 'preguntas') assert.ok(v[game], `${game} con ${people}: «${v.phase}» sin sus datos`);
    });
    for (let i = 0; i < people; i++) room.join(`Persona ${i}`, null);
    room.act(room.players[0], { type: 'start', game, minutes: 5 });
    assert.equal(seen.filter((p) => p !== 'lobby').length, room.phase === 'lobby' ? 0 : 1, `${game} con ${people}: un solo aviso al empezar`);
    room.destroy();
  }
});
