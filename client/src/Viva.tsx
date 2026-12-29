import { useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { BAD, GOOD, RING, busy, cradle, type MesaProps } from './Escena.tsx';
import { drawDice } from './dado3d.ts';
import { project, sheet, studio, type Camera, type V3 } from './estudio.ts';
import { CELLS, RISE, SUNNY, drawTable, paintSheet, prepare } from './mesa3d.ts';
import { useAsleep } from './net.ts';
import { clack, pop, tap } from './sound.ts';
import { ART } from './tiles.tsx';
import { calm } from './transicion.ts';
import { Life } from './vida.ts';

/** Una sola vida para toda la visita: al volver al inicio todo sigue donde estaba. */
const life = new Life();
let seen = -1e9;
/** Puntos por píxel. Si el teléfono no llega, baja. */
let fine = Math.min(2.5, window.devicePixelRatio || 1);
let giveUp = () => {};

/** Deja la mesa modelada y pintada antes de enseñarla. `flat`: qué hacer si luego no puede con ella. */
export async function ready(flat: () => void) {
  const g = studio();
  if (!g) throw new Error('sin WebGL');
  giveUp = flat;
  const box = document.createElement('div'), root = createRoot(box);
  flushSync(() => root.render(<>{CELLS.map((k) => <i key={k}>{ART[k as keyof typeof ART]}</i>)}</>));
  const icons = Object.fromEntries([...box.children].map((e, i) => [CELLS[i], e.firstElementChild as SVGSVGElement]));
  await prepare(g, await paintSheet(icons), RING);
  root.unmount();
  // El primer dibujo es el más lento: se hace donde nadie lo ve.
  sheet.width = sheet.height = 256;
  picture(g, { rise: RISE, far: 82, unit: 4, x: 0, y: 0, w: 256, h: 256 });
}
function picture(g: WebGLRenderingContext, cam: Camera) {
  g.viewport(0, 0, cam.w, cam.h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.enable(g.DEPTH_TEST);
  const glasses = drawTable(g, life.table, cam);
  if (life.table.grow > 0.01) drawDice(g, [life.table.die!], cam, (p) => { g.uniform3fv(p.to('uSky'), SUNNY[0]); g.uniform3fv(p.to('uBack'), SUNNY[1]); g.uniform3fv(p.to('uFloor'), SUNNY[2]); });
  glasses();
}

/** La mesa en 3D. */
export function Viva({ face, spark }: MesaProps) {
  const host = useRef<HTMLDivElement>(null);
  const medal = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const zs = useRef<HTMLSpanElement>(null);
  const hurry = useRef<() => void>(() => {});
  const asleep = useAsleep();
  useEffect(() => { life.doze(asleep); }, [asleep]);

  useLayoutEffect(() => {
    const g = studio()!, mesa = host.current!, stage = mesa.closest<HTMLElement>('.escena')!, vista = stage.querySelector('.vista')!, still = calm();
    const from = cradle.take();
    let em = 0, w = 0, h = 0, top = 0, aside = 0, raf = 0, last = 0, drawn = 0, tick = 0, hidden = false, late = 0, count = 0, flying = !!from && !still;
    /** Hasta dónde llega el lienzo por debajo de la escena, y por encima: al entrar, la cotorra viene de fuera. */
    const fit = () => {
      em = parseFloat(getComputedStyle(vista).fontSize);
      const box = stage.getBoundingClientRect(), over = flying ? em * 9 : 0, under = Math.max(em * 3.4, flying ? from!.bottom - box.bottom + em * 2 : 0);
      // La mesa puede ser más ancha que su sitio. Solo se pinta lo que cabe en la pantalla.
      const middle = box.left + box.width / 2, left = -Math.min(em * 25.5, Math.max(em * 12, middle)), right = Math.min(em * 25.5, Math.max(em * 12, innerWidth - middle));
      w = Math.round((right - left) * fine); h = Math.round((box.height + over + under) * fine); top = -box.height / 2 - over; aside = -(left + right) / 2;
      // Cambiar el tamaño borra el lienzo: solo si hace falta.
      if (sheet.width !== w || sheet.height !== h) { sheet.width = w; sheet.height = h; }
      sheet.style.cssText = `position:absolute;left:${left}px;top:${top - em * 4.2}px;width:${w / fine}px;height:${h / fine}px`;
    };
    const camera = (): Camera => ({ rise: RISE, far: 82, unit: em * fine, x: aside * fine, y: (em * 4.2 - top) * fine - h / 2 + life.shake.x * em * fine * 0.12, w, h });
    const put = (el: HTMLElement | null, p: V3, sx = 1, sy = sx) => { if (!el) return; const [x, y, k] = project({ rise: RISE, far: 82, unit: em } as Camera, p); el.style.transform = `translate(${x.toFixed(2)}px, ${(y + life.shake.x * em * 0.12).toFixed(2)}px) scale(${(k * sx).toFixed(4)}, ${(k * sy).toFixed(4)})`; };
    const show = () => {
      if (g.isContextLost()) return;
      picture(g, camera());
      const s = life.table.pawn[2];
      put(medal.current, life.medal(), 1 / Math.sqrt(s), s);
      put(spot.current, life.table.die!.p);
      const [x, y, z] = life.crown(); put(zs.current, [x + 5.4, y - 4.6, z]);
    };
    const settle = () => { for (let i = 0; i < 180; i++) life.tick(1 / 60); fit(); show(); };
    mesa.insertBefore(sheet, mesa.querySelector('.percha'));
    fit();
    if (still) settle();
    else {
      // Volver de un vistazo a otra pantalla no la hace entrar otra vez.
      if (from) {
        const c = stage.getBoundingClientRect();
        life.enter(camera(), { x: (from.left + from.width / 2 - c.left - c.width / 2) * fine, y: (from.top + from.height / 2 - c.top - c.height / 2 - em * 4.2) * fine, em: (from.width / 16.6) * fine });
        stage.classList.add('vuela');
      } else if (performance.now() - seen > 1500) life.enter(camera());
      life.tick(0.001);
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        if (!(tick++ % 10)) hidden = busy();
        if (hidden) { last = now; return; }
        // Con todo en calma basta la mitad de cuadros.
        const gap = now - drawn;
        if (gap < (life.live ? 13 : 30)) return;
        life.tick(Math.min(0.05, (now - (last || now - 16)) / 1000));
        if (life.live && last && !navigator.webdriver) { late += now - last; if (++count === 24) { if (late > 24 * 40) { if (fine > 1) { fine = Math.max(1, fine * 0.72); fit(); } else if (late > 24 * 48) giveUp(); } late = count = 0; } } else late = count = 0;
        last = drawn = now; seen = now;
        if (flying && !life.flying) { flying = false; stage.classList.remove('vuela'); fit(); }
        show();
      };
      show();
      raf = requestAnimationFrame(frame);
    }
    const watch = new ResizeObserver(() => { fit(); if (still) settle(); else show(); });
    watch.observe(stage);
    // Los ojos siguen al dedo.
    const look = (e: PointerEvent) => { const c = stage.getBoundingClientRect(), b = life.table.bird; life.glance([(e.clientX - c.left - c.width / 2) / em, 8 + b.up - (e.clientY - c.top - c.height / 2 + em * 2.6) / em, 11], 1.3); };
    addEventListener('pointermove', look, { passive: true }); addEventListener('pointerdown', look, { passive: true });
    return () => { cancelAnimationFrame(raf); watch.disconnect(); removeEventListener('pointermove', look); removeEventListener('pointerdown', look); stage.classList.remove('vuela'); if (sheet.parentNode === mesa) sheet.remove(); };
  }, []);

  // La partida de muestra: tirar, andar, caer.
  useEffect(() => {
    if (calm()) return;
    let on = true, mine = false;
    // Las esperas van con el reloj de la mesa: al volver de otra app a medio tiro, todo sigue donde estaba.
    const wait = (ms: number) => new Promise<void>((ok) => life.after(ms / 1000, ok));
    /** Una espera que se corta si alguien toca el dado. */
    const rest = (ms: number) => new Promise<boolean>((ok) => {
      life.after(ms / 1000, () => ok(false));
      hurry.current = () => { hurry.current = () => {}; ok(true); };
    });
    life.onHit = (k) => { if (k < 0 && mine) clack(Math.min(0.3, -k * 0.3)); };
    void (async () => {
      while (life.entering && on) await wait(60);
      mine = await rest(700);
      while (on) {
        if (busy() || life.asleep) { await wait(700); continue; }
        const n = 1 + Math.floor(Math.random() * 6);
        life.feel('pilla');
        await wait(life.throwDie(n) * 1000 + 160);
        for (let i = 0; i < n && on; i++) { life.advance(); await wait(300); }
        if (!on) return;
        const icon = RING[life.here];
        life.land();
        if (GOOD.includes(icon)) { life.feel('feliz'); spark(); } else if (BAD.includes(icon)) life.feel('susto');
        life.after(0.5, () => life.ready());
        mine = await rest(1700);
        if (!mine) { life.feel('pilla'); life.glance([Math.random() * 30 - 15, 6 + Math.random() * 8, 12], 1.3); mine = await rest(1500); }
      }
    })();
    return () => { on = false; };
  }, []);
  return (
    <div className="mesa viva" ref={host} aria-hidden>
      <i className="penumbra" />
      <div className="percha" onPointerDown={() => { pop(); life.tickle(); }} />
      <div className="toque" ref={spot} onPointerDown={() => { tap(); hurry.current(); }} />
      <div className="medalla" ref={medal}>{face ?? <span className="avatar"><b>?</b></span>}</div>
      {asleep && <span className="zetas" ref={zs}><i>z</i><i>z</i><i>Z</i></span>}
    </div>
  );
}
