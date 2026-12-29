/** Avisa al servidor cuando algo se rompe en este aparato: qué fue y en qué pantalla, nunca de quién. */
const told = new Set<string>();
let where: () => string = () => '';
export const watchScreen = (f: () => string) => { where = f; };
/** Cosas del navegador o de sus extensiones que no son fallos del juego. */
const NOISE = /ResizeObserver loop|^Script error\.?$|AbortError|NotAllowedError|NotSupportedError|extension:\/\/|Load failed|Failed to fetch|NetworkError/i;
/** Qué versión es esta página: la huella que lleva su archivo. */
export const build = (/index-[\w-]+/.exec(document.querySelector<HTMLScriptElement>('script[type=module]')?.src ?? '') ?? ['desarrollo'])[0];

export function report(err: unknown, kind = '') {
  try {
    const e = err as Error;
    const message = `${kind ? `${kind}: ` : ''}${e?.name && e.name !== 'Error' ? `${e.name}: ` : ''}${e?.message ?? String(err)}`;
    if (NOISE.test(message) || NOISE.test(String(e?.stack ?? '')) || told.has(message) || told.size >= 6) return;
    told.add(message);
    let screen = '';
    try { screen = where(); } catch { /* la pantalla también falló */ }
    const body = JSON.stringify({ message: message.slice(0, 240), stack: String(e?.stack ?? '').slice(0, 1400), screen, build });
    if (!navigator.sendBeacon?.('/api/fallo', body)) void fetch('/api/fallo', { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch { /* avisar nunca puede romper nada */ }
}
addEventListener('error', (e) => report(e.error ?? e.message));
addEventListener('unhandledrejection', (e) => report(e.reason, 'promesa'));
