// La tarjeta que enseñan WhatsApp y los demás al mandar un enlace del juego: client/public/tarjeta.jpg (1200×630).
// Es el inicio de verdad, con los cuatro juegos alrededor. Lo que importa cabe en el cuadrado del centro, que es lo que dejan algunos.
// Con el juego en marcha: node arte/tarjeta.mjs http://localhost:3000
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
const { chromium } = createRequire(import.meta.url)('playwright');
const [W, H] = [1200, 630];
/** Pieza, distancia al centro, altura, ancho y giro. Cada una tiene enfrente a su pareja. */
const PIECES = [['mezcla', -444, 176, 216, -8], ['basta', 444, 176, 212, 8], ['impostor', -452, 440, 208, -9], ['domino', 452, 440, 214, 7]];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
await page.goto(process.argv[2] ?? 'http://localhost:3000');
await page.waitForSelector('.mesa.viva canvas');
const art = await Promise.all(PIECES.map(async ([name]) => `data:image/webp;base64,${(await readFile(new URL(`../client/src/horno/${name}-g.webp`, import.meta.url))).toString('base64')}`));
await page.addStyleTag({ content: `
  .hogar { display: block !important; padding: 0 !important; } .hogar > :not(.escena):not(.backdrop), .ayuda, .signal { display: none !important; }
  .escena { position: fixed !important; inset: 0; width: auto !important; height: auto !important; container-type: normal !important; }
  .vista { font-size: 13px !important; } .eje { top: 332px !important; } .alba, .telon { display: none !important; }
  .pared { left: -62em !important; top: -140em !important; width: 124em !important; height: 156.4em !important; border-radius: 0 0 50% 50% / 0 0 11em 11em !important; background: radial-gradient(circle at 50% calc(100% - 18em), #fff3bd 0, #ffdf73 13em, #ffc638 27em, #ffb627 46em) !important; box-shadow: 0 .8em 0 #1b154059, 0 1.6em 4em #0e0a2680 !important; }
  .pared i { left: 50% !important; right: auto !important; top: auto !important; bottom: -42em !important; margin: 0 0 0 -60em !important; animation: none !important; transform: rotate(4deg); }
  .logo { width: 36.5em !important; left: -18.25em !important; top: -24.2em !important; } .logo path { animation: none !important; }
  .de-tarjeta { position: fixed; filter: drop-shadow(0 14px 12px #8a500052); }` });
await page.evaluate(([list, art, W]) => {
  const box = document.querySelector('.escena');
  list.forEach(([, x, y, w, turn], i) => { const m = new Image(); m.src = art[i]; m.className = 'de-tarjeta'; m.style.cssText = `width:${w}px;left:${W / 2 + x - w / 2}px;top:${y - w / 2}px;transform:rotate(${turn}deg)`; box.append(m); });
  dispatchEvent(new Event('resize'));
}, [PIECES, art, W]);
// La cotorra sale, mira de frente y la ficha cae en su casilla. Con otro número se coge otro gesto.
await page.waitForTimeout(Number(process.argv[3] ?? 6600));
const shot = (await page.screenshot()).toString('base64');
// Se hace al doble y se reduce: los bordes salen limpios.
const jpg = await page.evaluate(async ([b64, W, H]) => {
  const big = await (await fetch(`data:image/png;base64,${b64}`)).blob();
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  c.getContext('2d').drawImage(await createImageBitmap(big, { resizeWidth: W, resizeHeight: H, resizeQuality: 'high' }), 0, 0);
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
}, [shot, W, H]);
const out = new URL('../client/public/tarjeta.jpg', import.meta.url);
await writeFile(out, Buffer.from(jpg, 'base64'));
console.log(out.pathname, Math.round(jpg.length * 0.75 / 1024), 'KB');
await browser.close();
