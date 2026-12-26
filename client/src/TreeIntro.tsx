import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { TreePerson, TreeView } from '../../shared/types.ts';
import { chime, fanfare, jingle } from './sound.ts';
import type { Sparks } from './sparks.ts';
import { Bow, Crop, Gifts, seeded, Star } from './treeArt.tsx';

const OPEN = 3600;
const ACT = 5000;
const CHAMP = 7800;
const ALL = 5000;
/** Lo que dura la presentación completa, en milisegundos. */
export const introTime = (n: number) => OPEN + Math.max(0, n - 1) * ACT + CHAMP + (n > 1 ? ALL : 0);

export type PhotoOf = (p: TreePerson) => string | null;
export const Face = ({ p, url }: { p: TreePerson; url: PhotoOf }) => {
  const src = url(p);
  return src ? <img src={src} alt="" /> : <b>{[...p.name][0]?.toUpperCase() ?? '?'}</b>;
};
const ordinal = (n: number) => `${n}${n === 1 || n === 3 ? '.er' : '.º'} lugar`;

const LINES = [
  '¡Con hambre de lechón asado!', '¡Que se oiga ese aplauso!', '¡Con ritmo de son!', '¡Sabor del bueno!', '¡El alma de la fiesta!',
  '¡Más cubanía que el café de la mañana!', '¡Con los regalos en la mira!', '¡Tremenda energía!', '¡Directo desde la mesa!', '¡Aquí no se rinde nadie!',
];
const line = (place: number, n: number) => (place === 2 ? '¡Casi, casi en la cima!' : place === 3 ? '¡Se sube al podio!'
  : place === n ? '¡Quien ríe último, ríe mejor!' : LINES[(place * 7) % LINES.length]);

// ───────── Decoración ─────────

const NEEDLES = (() => {
  const r = seeded(33);
  const out = ['', '', ''];
  for (let x = -420; x < 2020; x += 3.2) {
    const u = ((x + 2000) % 400) / 400;
    const y = 8 + 58 * Math.sin(Math.PI * u);
    const slope = Math.cos(Math.PI * u) * 0.42;
    for (let k = 0; k < 4; k++) {
      const a = slope + (r() < 0.5 ? 1 : -1) * (0.5 + r() * 1.1) + (r() < 0.5 ? 0 : Math.PI);
      const l = 16 + r() * 20;
      out[Math.floor(r() * 3)] += `M${x.toFixed(1)} ${(y + (r() - 0.5) * 16).toFixed(1)}l${(Math.cos(a) * l).toFixed(1)} ${(Math.sin(a) * l).toFixed(1)}`;
    }
  }
  return out;
})();
const HANG = [[-300, 120, 'rojo'], [-110, 76, 'oro'], [90, 96, 'oro'], [205, 158, 'rojo'], [310, 92, 'plata'], [495, 104, 'azul'], [606, 172, 'oro'], [712, 98, 'rojo'], [890, 100, 'plata'], [1002, 164, 'rojo'], [1108, 96, 'oro'], [1290, 98, 'azul'], [1402, 160, 'oro'], [1514, 94, 'rojo'], [1710, 120, 'oro'], [1880, 90, 'rojo']] as const;
const TONES: Record<string, string[]> = { oro: ['#ffe9a6', '#e0a52a', '#8a5a0c'], rojo: ['#ff9aa5', '#d6293e', '#7c0f20'], azul: ['#b9e3ff', '#2f7fd0', '#123f7c'], plata: ['#ffffff', '#c3cfde', '#7688a0'] };
const Shine = ({ id }: { id: string }) => {
  const [a, b, c] = TONES[id.slice(2)];
  return <radialGradient id={id} cx=".35" cy=".3" r=".8"><stop offset="0" stopColor={a} /><stop offset=".45" stopColor={b} /><stop offset="1" stopColor={c} /></radialGradient>;
};
/** Guirnalda de pino que cuelga del borde de arriba, con luces, bolas y lazos. */
export const Garland = memo(() => (
  <div className="guirnalda" aria-hidden>
    {HANG.map(([x, y, c], i) => (
      <Crop key={i} className={`cuelga c${i % 3}`} x={x - 26} y={28} w={52} h={y + 24} origin={[x, 30]}>
        <defs><Shine id={`g-${c}`} /></defs>
        <path d={`M${x} 30V${y}`} stroke="#ffe39a" strokeWidth="2" /><rect x={x - 5} y={y - 2} width="10" height="9" rx="2" fill="#d9a94a" />
        <circle cx={x} cy={y + 26} r="22" fill={`url(#g-${c})`} /><ellipse cx={x - 8} cy={y + 17} rx="6" ry="4" fill="#fff" opacity=".7" transform={`rotate(-35 ${x - 8} ${y + 17})`} />
      </Crop>
    ))}
    <Crop x={-430} y={-30} w={2460} h={140}>
      <defs><Shine id="g-oro" /><Shine id="g-rojo" /></defs>
      <g fill="none" strokeLinecap="round" strokeWidth="3"><path d={NEEDLES[0]} stroke="#0c4a37" /><path d={NEEDLES[1]} stroke="#1f7a52" /><path d={NEEDLES[2]} stroke="#58ab72" /></g>
      {[-400, 0, 400, 800, 1200, 1600, 2000].map((x) => <g key={x} transform={`translate(${x} 32) scale(1.45)`}><Bow color="#e23a4e" dark="#9c1528" /></g>)}
    </Crop>
    {[0, 1, 2].map((n) => (
      <Crop key={n} className={`tw t${n}`} x={-20} y={-14} w={1640} h={112}>
        {Array.from({ length: 33 }, (_, i) => i).filter((i) => i % 3 === n).map((i) => {
          const x = i * 50;
          const y = 12 + 58 * Math.sin((Math.PI * (x % 400)) / 400) + (i % 2 ? 9 : -5);
          const c = ['#ffe39a', '#ff6b76', '#8fe8ff', '#9df0a9'][i % 4];
          return <g key={i}><circle cx={x} cy={y} r="15" fill={c} opacity=".35" /><circle cx={x} cy={y} r="6.5" fill={c} /><circle cx={x - 2} cy={y - 2} r="2.2" fill="#fff" /></g>;
        })}
      </Crop>
    ))}
  </div>
));

const Flake = () => <g fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round">{[0, 60, 120, 180, 240, 300].map((a) => <path key={a} transform={`rotate(${a})`} d="M0 0V-46M0 -20L-12 -32M0 -20L12 -32M0 -34L-9 -43M0 -34L9 -43" />)}</g>;
const Holly = () => <g fill="#fff"><path d="M0 0C8 -14 18 -12 24 -22C32 -16 42 -20 50 -30C52 -14 46 -4 34 0C22 6 10 8 0 0Z M0 0C-8 -14 -18 -12 -24 -22C-32 -16 -42 -20 -50 -30C-52 -14 -46 -4 -34 0C-22 6 -10 8 0 0Z" /><circle cy="7" r="7" /><circle cx="-10" cy="13" r="6" /><circle cx="9" cy="15" r="6" /></g>;
const MOTIFS = [<Flake key="f" />, <Holly key="h" />, <g key="s" transform="scale(.9)" style={{ '--s1': '#fff', '--s2': '#fff' } as CSSProperties}><Star /></g>];
/** Dibujo de fondo que sube despacio, como papel de regalo. */
const Paper = ({ kind }: { kind: number }) => (
  <svg className="papel" aria-hidden>
    <defs><pattern id={`papel${kind}`} width="300" height="300" patternUnits="userSpaceOnUse">
      <g transform="translate(80 90) rotate(-12)">{MOTIFS[kind % 3]}</g><g transform="translate(230 240) scale(.66) rotate(20)">{MOTIFS[kind % 3]}</g>
      <circle cx="225" cy="80" r="7" fill="#fff" /><circle cx="75" cy="235" r="7" fill="#fff" /><circle cx="150" cy="160" r="4" fill="#fff" />
    </pattern></defs>
    <rect width="100%" height="100%" fill={`url(#papel${kind})`} />
  </svg>
);

const WREATH = (() => {
  const r = seeded(5);
  const out = ['', '', ''];
  for (let i = 0; i < 1500; i++) {
    const a = r() * Math.PI * 2;
    const d = 236 + (r() + r() - 1) * 42;
    const t = a + Math.PI / 2 + (r() - 0.5) * 2.1;
    const l = 24 + r() * 24;
    out[Math.min(2, Math.floor(r() * 3))] += `M${(Math.cos(a) * d).toFixed(1)} ${(Math.sin(a) * d).toFixed(1)}l${(Math.cos(t) * l).toFixed(1)} ${(Math.sin(t) * l).toFixed(1)}`;
  }
  return out;
})();
const Wreath = memo(() => (
  <svg viewBox="-330 -330 660 660" className="corona-svg" aria-hidden>
    <circle r="236" fill="none" stroke="#0a3c2e" strokeWidth="66" />
    <g fill="none" strokeLinecap="round" strokeWidth="4"><path d={WREATH[0]} stroke="#0e5540" /><path d={WREATH[1]} stroke="#237f55" /><path d={WREATH[2]} stroke="#66b679" /></g>
    {Array.from({ length: 11 }, (_, i) => {
      const a = ((i + 0.5) / 11) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * 238;
      const y = Math.sin(a) * 238;
      return i % 2 ? (
        <g key={i} transform={`translate(${x} ${y})`}><circle r="24" fill="url(#g-oro)" /><ellipse cx="-8" cy="-10" rx="7" ry="5" fill="#fff" opacity=".75" transform="rotate(-35 -8 -10)" /></g>
      ) : (
        <g key={i} transform={`translate(${x} ${y}) rotate(${(a * 180) / Math.PI + 90})`}>{[[-13, 0], [11, -6], [2, 14]].map(([bx, by]) => <g key={bx}><circle cx={bx} cy={by} r="13" fill="url(#g-rojo)" /><circle cx={bx - 4} cy={by - 4} r="3" fill="#fff" opacity=".8" /></g>)}</g>
      );
    })}
    <g transform="translate(0 246) scale(2.7)"><Bow color="#e23a4e" dark="#9c1528" /></g>
  </svg>
));

const Laurel = () => (
  <svg viewBox="-330 -330 660 660" className="corona-svg" aria-hidden>
    {[1, -1].map((side) => (
      <g key={side} transform={`scale(${side} 1)`}>
        <path d="M0 262A262 262 0 0 0 214 -152" fill="none" stroke="#b67a16" strokeWidth="6" />
        {Array.from({ length: 13 }, (_, i) => {
          const a = Math.PI / 2 - 0.16 - i * 0.168;
          const g = (a * 180) / Math.PI;
          return <g key={i} transform={`translate(${Math.cos(a) * 262} ${Math.sin(a) * 262}) rotate(${g - 90})`}><path d="M0 0C14 -20 42 -26 62 -16C50 2 24 12 0 0Z" fill="#ffd45e" /><path d="M0 0C-12 -22 -38 -32 -56 -26C-48 -6 -26 8 0 0Z" fill="#e6a62c" /></g>;
        })}
      </g>
    ))}
  </svg>
);
const Crown = () => (
  <svg viewBox="0 0 260 180" className="rey" aria-hidden>
    <path d="M24 150L8 44L72 92L130 14L188 92L252 44L236 150Z" fill="#ffd045" /><path d="M130 14L188 92L252 44L236 150H130Z" fill="#eaa81f" />
    <rect x="20" y="142" width="220" height="30" rx="8" fill="#d6293e" /><rect x="20" y="142" width="220" height="7" rx="3" fill="#ffe9a6" /><rect x="20" y="166" width="220" height="7" rx="3" fill="#ffe9a6" />
    {[[8, 40, 12], [130, 12, 14], [252, 40, 12]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#fff3cf" stroke="#e6a62c" strokeWidth="4" />)}
    {[[70, '#2c62c9'], [130, '#e23a50'], [190, '#1f8a6a']].map(([x, c]) => <path key={x} d={`M${x} 104l13 15l-13 15l-13 -15Z`} fill={c as string} stroke="#fff3cf" strokeWidth="3" />)}
  </svg>
);

// ───────── Cada persona ─────────

const nameSize = (name: string, wide: number, max: number) => Math.min(max, wide / (0.49 * Math.max(3, name.length)));

function Words({ name, place, n }: { name: string; place: number; n: number }) {
  return (
    <div className="texto">
      <span className="puesto">{ordinal(place)}</span>
      <h2 style={{ fontSize: nameSize(name, 720, 176) }}>{name}</h2>
      <p>{line(place, n)}</p>
    </div>
  );
}
function Figure({ kind, children }: { kind: number; children: ReactNode }) {
  if (kind === 0) {
    return (
      <div className="figura bola">
        <i className="hilo" /><i className="tapa" />
        <svg className="lazo" viewBox="-44 -30 88 76" aria-hidden><Bow color="#fff3cf" dark="#d9a94a" /></svg>
        <div className="retrato">{children}</div>
        <svg className="perlas" viewBox="-260 -260 520 520" aria-hidden>{Array.from({ length: 36 }, (_, i) => <circle key={i} cx={Math.cos((i * Math.PI) / 18) * 238} cy={Math.sin((i * Math.PI) / 18) * 238} r={i % 2 ? 6 : 9} fill={i % 2 ? '#fff' : '#ffd877'} />)}</svg>
      </div>
    );
  }
  if (kind === 1) {
    return (
      <div className="figura caja">
        <i className="luz" />
        <div className="retrato">{children}</div>
        <svg className="cuerpo" viewBox="0 0 520 290" aria-hidden>
          <rect width="520" height="290" rx="10" fill="#fff6e6" /><path d="M330 0H510a10 10 0 0 1 10 10V280a10 10 0 0 1 -10 10H330Z" fill="#ead9b8" />
          <g fill="#d6293e">{Array.from({ length: 24 }, (_, i) => <circle key={i} cx={36 + (i % 8) * 64} cy={62 + Math.floor(i / 8) * 82} r="10" opacity=".5" />)}<rect x="222" width="76" height="290" /></g>
          <rect x="284" width="14" height="290" fill="#8f1526" /><rect width="520" height="18" fill="#04122b" opacity=".16" />
        </svg>
        <svg className="tapa-caja" viewBox="0 0 580 190" aria-hidden>
          <rect y="112" width="580" height="78" rx="10" fill="#fffaf0" /><rect y="112" width="580" height="12" rx="6" fill="#fff" /><rect x="380" y="112" width="200" height="78" rx="10" fill="#efe0c2" /><rect x="250" y="112" width="80" height="78" fill="#d6293e" />
          <g transform="translate(290 104) scale(2.6)"><Bow color="#e23a4e" dark="#9c1528" /></g>
        </svg>
      </div>
    );
  }
  return <div className="figura corona"><Wreath /><div className="retrato">{children}</div></div>;
}

const THEMES = ['rojo', 'verde', 'azul', 'dorado'];
function Act({ t, i, url }: { t: Show; i: number; url: PhotoOf }) {
  const n = t.people.length;
  const place = n - i;
  const p = t.people[place - 1];
  if (place === 1) {
    return (
      <div className="acto campeon">
        <i className="fondo" /><i className="rayos" /><i className="foco f1" /><i className="foco f2" />
        <Garland />
        <div className="centro"><Laurel /><div className="retrato"><Face p={p} url={url} /></div><Crown /></div>
        <div className="gloria"><span className="puesto">{ordinal(1)}</span><h2 style={{ fontSize: nameSize(p.name, 1300, 150) }}>{p.name}</h2><p>¡Abre los regalos antes que nadie!</p></div>
      </div>
    );
  }
  return (
    <div className={`acto ${THEMES[i % 4]} ${i % 2 ? 'vuelta' : ''}`}>
      <i className="fondo" /><Paper kind={i} /><i className="rayos" />
      <Garland />
      <Figure kind={i % 3}><Face p={p} url={url} /></Figure>
      <Words name={p.name} place={place} n={n} />
    </div>
  );
}

/** Todos juntos antes de que las fotos salgan volando hacia el árbol. */
function Everyone({ t, url }: { t: Show; url: PhotoOf }) {
  const n = t.people.length;
  const rows = n <= 5 ? [n] : [Math.floor(n / 2), Math.ceil(n / 2)];
  const d = n <= 5 ? 236 : n <= 10 ? 208 : 172;
  let k = 0;
  return (
    <div className="acto todos">
      <Garland />
      {rows.map((count, row) => Array.from({ length: count }, (_, c) => {
        const p = t.people[k];
        const i = k++;
        return (
          <div key={p.id} className="uno" style={{ width: d, height: d, left: 800 + (c - (count - 1) / 2) * (d + 42) - d / 2, top: (rows.length === 1 ? 420 : 322 + row * (d + 56)) - d / 2 + 16, animationDelay: `${i * 90}ms, ${ALL - 1100 + i * 60}ms` }}>
            <div className="retrato"><Face p={p} url={url} /></div><span>{p.name}</span>
          </div>
        );
      }))}
      <h2 className="ya" style={{ top: rows.length === 1 ? 660 : 742 }}>¡Que empiece la entrega!</h2>
    </div>
  );
}

export type Show = Pick<TreeView, 'title' | 'people'>;

/** Antes de empezar: el título y la noche, sin enseñar todavía el árbol. */
export const Cover = ({ title, open }: { title: string; open?: boolean }) => (
  <div className={`portada ${open ? 'abre' : ''}`}>
    <Garland />
    <h1 style={{ fontSize: Math.min(156, 1380 / (0.42 * Math.max(8, title.length))) }}>{title}</h1>
    <svg className="raya" viewBox="-300 -20 600 40" aria-hidden><path d="M-280 0H-46M46 0H280" stroke="#ffd877" strokeWidth="5" strokeLinecap="round" /><g transform="scale(.62)" style={{ '--s1': '#ffe9a6', '--s2': '#ffc93f' } as CSSProperties}><Star /></g></svg>
    <p>{open ? 'Con ustedes…' : 'Ya casi empezamos'}</p>
    <Gifts front />
  </div>
);

export function Intro({ t, url, sparks, onDone }: { t: Show; url: PhotoOf; sparks: { current: Sparks | null }; onDone: () => void }) {
  // La lista queda fija al empezar para que un cambio en el móvil no la descuadre.
  const cast = useRef(t).current;
  const n = cast.people.length;
  const [act, setAct] = useState(-1);
  const [wipe, setWipe] = useState(-1);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
    jingle();
    let ms = OPEN;
    for (let i = 0; i <= (n > 1 ? n : n - 1); i++) {
      const start = ms;
      at(start - 470, () => setWipe(i));
      at(start, () => setAct(i));
      if (i < n - 1) {
        at(start + 350, fanfare);
        if (i % 3 === 1) at(start + 1250, () => sparks.current?.confetti());
        ms += ACT;
      } else if (i === n - 1) {
        at(start + 350, fanfare);
        at(start + 1500, () => { sparks.current?.confetti(); chime(); });
        for (let k = 0; k < 9; k++) at(start + 1700 + k * 560, () => sparks.current?.rocket());
        ms += CHAMP;
      } else {
        at(start + 200, chime);
        ms += ALL;
      }
    }
    at(ms, () => done.current());
    return () => timers.forEach(clearTimeout);
  }, []);
  return (
    <>
      {act < 0 ? <Cover title={cast.title} open /> : act < n ? <Act key={act} t={cast} i={act} url={url} /> : <Everyone t={cast} url={url} />}
      {wipe >= 0 && <i className={`barrido b${wipe % 2}`} key={wipe} />}
    </>
  );
}
