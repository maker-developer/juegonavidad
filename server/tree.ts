import { randomBytes } from 'node:crypto';
import type { Express } from 'express';
import type { Server, Socket } from 'socket.io';
import { TREE_FX, TREE_MAX, type TreeView } from '../shared/types.ts';

/**
 * El árbol de los regalos. El móvil que lo crea tiene siempre el estado completo y lo manda entero en
 * cada cambio; aquí solo se guarda lo último para las pantallas. Si el servidor se reinicia, el móvil
 * lo vuelve a poner con el mismo código.
 */
interface Photo { v: number; type: string; data: Buffer }
interface Tree { token: string; view: TreeView; photos: Map<string, Photo>; touched: number }

const TTL = 18 * 60 * 60 * 1000;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const id = (v: unknown) => (typeof v === 'string' && /^[a-z0-9]{1,12}$/.test(v) ? v : '');

interface Options {
  newCode(): string;
  isRoom(code: string): boolean;
  parsePhoto(v: unknown): { type: string; data: Buffer } | null;
  /** Lleva al árbol las TV que estaban en la sala de quien lo crea. */
  moveScreens(seat: unknown, code: string): void;
}

export class Trees {
  private trees = new Map<string, Tree>();
  constructor(private io: Server, app: Express, private o: Options) {
    app.get('/arbol/:code/:id', (req, res) => {
      const photo = this.trees.get(req.params.code)?.photos.get(req.params.id);
      if (!photo) { res.status(404).end(); return; }
      res.set({ 'Content-Type': photo.type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      res.send(photo.data);
    });
    setInterval(() => {
      for (const [code, t] of this.trees) if (Date.now() - t.touched > TTL) this.trees.delete(code);
    }, 10 * 60 * 1000).unref();
  }
  has(code: string) { return this.trees.has(code); }

  private screens(code: string) { return this.io.sockets.adapter.rooms.get(`arbol:${code}`)?.size ?? 0; }

  private clean(d: any, code: string): TreeView {
    const seen = new Set<string>();
    const people = (Array.isArray(d.people) ? d.people : []).slice(0, TREE_MAX).flatMap((p: any) => {
      const pid = id(p?.id);
      if (!pid || seen.has(pid)) return [];
      seen.add(pid);
      return [{ id: pid, name: text(p.name, 16), v: Number.isSafeInteger(p.v) ? p.v : 0, key: Number(p.key) || 0 }];
    });
    return {
      code, people, title: text(d.title, 40), message: text(d.message, 90),
      lit: [...new Set((Array.isArray(d.lit) ? d.lit : []).filter((x: unknown) => seen.has(x as string)))] as string[],
      now: seen.has(d.now) ? d.now : null,
      scene: ['portada', 'presenta'].includes(d.scene) ? d.scene : 'arbol', run: Number(d.run) || 0,
    };
  }

  attach(s: Socket, on: (event: string, fn: (data: any, reply: (r: object) => void) => void) => void) {
    const mine = (d: any) => {
      const t = this.trees.get(d.code);
      return t && t.token === d.token ? t : null;
    };
    let watching = '';

    on('arbol:poner', (d, reply) => {
      let code = typeof d.code === 'string' && /^[A-Z]{4}$/.test(d.code) ? d.code : '';
      let token = typeof d.token === 'string' ? d.token.slice(0, 40) : '';
      const old = this.trees.get(code);
      if (!code || !token || this.o.isRoom(code) || (old && old.token !== token)) {
        code = this.o.newCode();
        token = randomBytes(12).toString('hex');
      }
      const view = this.clean(d.state ?? {}, code);
      const t = this.trees.get(code) ?? { token, view, photos: new Map(), touched: 0 };
      Object.assign(t, { view, touched: Date.now() });
      for (const pid of t.photos.keys()) if (!view.people.some((p) => p.id === pid)) t.photos.delete(pid);
      this.trees.set(code, t);
      s.join(`mando:${code}`);
      this.io.to(`arbol:${code}`).emit('arbol', this.ready(t));
      if (d.seat) this.o.moveScreens(d.seat, code);
      reply({ ok: true, code, token, screens: this.screens(code), missing: view.people.filter((p) => p.v && t.photos.get(p.id)?.v !== p.v).map((p) => p.id) });
    });

    on('arbol:foto', (d, reply) => {
      const t = mine(d);
      const photo = this.o.parsePhoto(d.photo);
      const person = t?.view.people.find((p) => p.id === d.id);
      if (!t || !photo || !person) return reply({ ok: false });
      t.photos.set(person.id, { ...photo, v: Number(d.v) || 0 });
      this.io.to(`arbol:${d.code}`).emit('arbol', this.ready(t));
      reply({ ok: true });
    });

    on('arbol:efecto', (d) => {
      if (mine(d) && TREE_FX.includes(d.kind)) this.io.to(`arbol:${d.code}`).emit('arbol:efecto', d.kind);
    });

    on('arbol:ver', (d, reply) => {
      const code = String(d.code ?? '').toUpperCase();
      const t = this.trees.get(code);
      if (!t) return reply({ ok: false });
      watching = code;
      s.join(`arbol:${code}`);
      s.emit('arbol', this.ready(t));
      this.io.to(`mando:${code}`).emit('arbol:pantallas', this.screens(code));
      reply({ ok: true });
    });
    s.on('disconnect', () => { if (watching) this.io.to(`mando:${watching}`).emit('arbol:pantallas', this.screens(watching)); });
  }

  /** La pantalla solo pide las fotos que ya llegaron. */
  private ready(t: Tree): TreeView {
    return { ...t.view, people: t.view.people.map((p) => ({ ...p, v: t.photos.get(p.id)?.v ?? 0 })) };
  }
}
