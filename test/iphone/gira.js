// Recorre la web instalada y pide una captura en cada pantalla. Solo corre abierta desde el icono.
(async () => {
  if (!navigator.standalone) return;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const seen = (e) => e && e.getClientRects().length > 0;
  const until = async (find, ms = 150000) => {
    const end = Date.now() + ms;
    for (;;) { const e = typeof find === 'string' ? document.querySelector(find) : find(); if (seen(e)) return e; if (Date.now() > end) throw new Error(`no sale ${find}`); await wait(60); }
  };
  const press = async (text) => { (await until(() => [...document.querySelectorAll('button')].reverse().find((b) => seen(b) && (b.textContent.includes(text) || (b.getAttribute('aria-label') || '').includes(text))))).click(); await wait(900); };
  const tab = async (name) => { (await until(() => [...document.querySelectorAll('.nav button')].reverse().find((b) => seen(b) && b.textContent.endsWith(name)))).click(); await wait(900); };
  const edge = (side) => { const e = document.createElement('i'); e.style.cssText = `position:fixed;visibility:hidden;height:env(safe-area-inset-${side})`; document.body.append(e); const h = e.offsetHeight; e.remove(); return h; };
  const shot = async (n) => {
    await wait(500);
    const s = getComputedStyle(document.documentElement);
    await fetch(`/captura?n=${n}`, { method: 'POST', body: JSON.stringify({ ventana: [innerWidth, innerHeight], pantalla: screen.height, visible: visualViewport.height, raiz: document.documentElement.clientHeight, arriba: edge('top'), abajo: edge('bottom'), html: s.backgroundColor, body: getComputedStyle(document.body).backgroundColor, tema: document.querySelector('meta[name=theme-color]')?.content }) });
  };
  /** Pone algo, captura y lo quita: así se sabe de dónde saca el iPhone el color de la franja del reloj. */
  const trial = async (n, put) => { const undo = put(); await wait(700); await shot(n); undo(); await wait(500); };
  const paint = (el, color) => () => { const was = el.style.background; el.style.background = color; return () => { el.style.background = was; }; };
  const strip = (home, css) => () => { const e = document.createElement('i'); e.style.cssText = `position:fixed;z-index:99;top:0;left:0;right:0;pointer-events:none;background:#f0f;${css}`; home.prepend(e); return () => e.remove(); };
  const root = document.documentElement;
  try {
    await until('.btn.jugar, .welcome .btn');
    document.querySelector('.welcome .btn')?.click();
    await until('.btn.jugar'); await wait(1500);
    await shot('01-inicio');
    await trial('02-inicio-html', paint(root, '#0f0'));
    await trial('03-inicio-body', paint(document.body, '#0f0'));
    await trial('04-inicio-tira12', strip(document.body, 'height:12px;opacity:.12'));
    await trial('05-inicio-tira6', strip(document.body, 'height:6px'));
    await trial('06-inicio-tema', () => { const m = document.querySelector('meta[name=theme-color]'), was = m.content; m.content = '#00ff00'; return () => { m.content = was; }; });
    await tab('Perfil'); await until('dialog[open]'); await wait(700);
    const d = document.querySelector('dialog[open]');
    await shot('10-perfil');
    await trial('11-perfil-html', paint(root, '#0f0'));
    await trial('12-perfil-tira-dentro', strip(d, 'height:12px;opacity:.12'));
    await trial('13-perfil-tira-suelta', () => {
      const e = document.createElement('i'); e.popover = 'manual';
      e.style.cssText = 'position:fixed;inset:0 0 auto;margin:0;border:0;padding:0;width:100%;height:12px;opacity:.12;pointer-events:none;background:#f0f';
      document.body.append(e); e.showPopover(); return () => e.remove();
    });
    await trial('14-perfil-tira-tapada', strip(document.body, 'height:12px;opacity:.12'));
    await tab('Amistades'); await shot('20-amistades');
    await tab('Chats'); await shot('21-chats');
    await press('Yanelis'); await wait(600); await shot('22-conversacion');
    [...document.querySelectorAll('[aria-label=Volver]')].find(seen)?.click(); await wait(900);
    await tab('Jugar'); await until('.btn.jugar');
    document.querySelector('.btn.jugar').click(); await until('.juegos'); await wait(700); await shot('29-juego');
    await press('Preguntas'); await until('.temas'); await wait(900); await shot('30-tema');
    await press('Mundo'); await until('.ratos'); await wait(700); await shot('31-rato');
    document.querySelector('.ratos button').click(); await until('.sala'); await wait(1500); await shot('32-sala');
    await press('Probar con robots');
    const had = new Set();
    for (const end = Date.now() + 90000; Date.now() < end && had.size < 9;) {
      const ph = document.querySelector('.stage')?.className.match(/ph-(\w+)/)?.[1];
      if (ph && !had.has(ph)) { had.add(ph); await shot(`4${had.size}-${ph}`); }
      await wait(150);
    }
    await fetch('/fin', { method: 'POST', body: 'bien' });
  } catch (err) {
    await shot('99-error');
    await fetch('/fin', { method: 'POST', body: `${err.message} ${err.stack}` });
  }
})();
