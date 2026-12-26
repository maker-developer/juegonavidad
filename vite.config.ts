import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Pide las letras a la vez que la página, sin esperar a leer los estilos. */
const letters = (): Plugin => ({
  name: 'letras',
  transformIndexHtml: { order: 'post', handler: (_html, { bundle }) => Object.keys(bundle ?? {}).filter((f) => /(shrikhand-latin-400|(fredoka|nunito)-latin-wght)-normal-[\w-]+\.woff2$/.test(f))
    .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '' }, injectTo: 'head' as const })) },
});

export default defineConfig({
  root: 'client',
  plugins: [react(), letters()],
  // Muchas Smart TV llevan un Chromium de hace años.
  build: {
    outDir: '../dist', emptyOutDir: true, target: ['chrome69', 'safari13'], cssTarget: ['chrome69', 'safari13'],
    // Lo que casi nunca cambia va aparte: al publicar una versión nueva no hay que volver a bajarlo.
    rollupOptions: { output: { codeSplitting: { groups: [{ name: 'base', test: /node_modules[\\/](react|react-dom|scheduler|socket\.io|engine\.io|@socket\.io)/ }] } } },
  },
});
