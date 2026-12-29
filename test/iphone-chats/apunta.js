// Abre la conversación y va apuntando lo que pasa con el dedo, con el foco y con el teclado. Lo demás lo hace la prueba, tocando la pantalla.
(async () => {
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const until = async (find) => { for (let i = 0; i < 900; i++) { const e = find(); if (e) return e; await wait(100); } throw new Error(`no sale ${find}`); };
  const lines = [], say = (...x) => lines.push(`${Math.round(performance.now())} ${x.join(' ')}`);
  setInterval(() => { if (lines.length) fetch('/apunte', { method: 'POST', body: lines.splice(0).join('\n') }); }, 250);
  const name = (t) => `${t.tagName ?? 'documento'}.${t.className?.baseVal ?? t.className ?? ''}`;
  for (const e of ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'focusin', 'focusout']) addEventListener(e, (x) => setTimeout(() => say(e, name(x.target), x.defaultPrevented ? '(parado)' : '')), true);
  for (const e of ['visibilitychange', 'pagehide', 'pageshow', 'online', 'offline']) addEventListener(e, () => say(e, document.hidden ? 'oculta' : 'a la vista'), true);
  addEventListener('error', (e) => say('ERROR', e.message));
  let was = '';
  setInterval(() => {
    const s = document.querySelector('.scroller'), t = document.querySelector('.composer textarea');
    const now = JSON.stringify({ globos: document.querySelectorAll('.msg').length, sube: s && Math.round(s.scrollTop), alto: s?.scrollHeight, vista: s?.clientHeight, teclado: !!document.querySelector('dialog.kb'), alcanza: Math.round(visualViewport.height), foco: document.activeElement?.tagName, texto: t?.value });
    if (now !== was) { was = now; say('estado', now); }
  }, 100);
  try {
    (await until(() => [...document.querySelectorAll('.nav button')].find((b) => b.textContent.includes('Chats')))).click();
    (await until(() => document.querySelector('.chatrow[data-id]'))).click();
    await until(() => document.querySelector('.scroller .msg'));
  } catch (err) { say('ERROR', err.message); }
  await wait(1500);
  await fetch('/abierto', { method: 'POST' });
})();
