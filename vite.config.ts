import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * La cotorra del arranque se pinta sin esperar a los estilos: se piden a la vez que la página, y main.tsx los pone.
 * Las letras de los títulos también se piden ya; la de leer, que en el inicio no sale, viene después.
 */
const order = (): Plugin => ({
  name: 'orden',
  transformIndexHtml: { order: 'post', handler: (html, { bundle }) => ({
    html: html.replace(/<link rel="stylesheet"/g, '<link rel="preload" as="style" data-estilos'),
    tags: Object.keys(bundle ?? {}).filter((f) => /(shrikhand-latin-400|fredoka-latin-wght)-normal-[\w-]+\.woff2$/.test(f))
      .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '' }, injectTo: 'head' as const })),
  }) },
});

export default defineConfig({
  root: 'client',
  plugins: [react(), order()],
  // Muchas Smart TV llevan un Chromium de hace años.
  build: {
    outDir: '../dist', emptyOutDir: true, target: ['chrome69', 'safari13'], cssTarget: ['chrome69', 'safari13'],
    // Lo que casi nunca cambia va aparte: al publicar una versión nueva no hay que volver a bajarlo.
    // Tres páginas: el juego, la que se ve en la dirección vieja (server/sitio.ts) y la de privacidad.
    rollupOptions: { input: ['client/index.html', 'client/mudanza.html', 'client/privacidad.html'], output: { codeSplitting: { groups: [{ name: 'estilos', test: /src[\\/](style|social|piel|hoja|dados|casillas|emociones|plena|piezas|chat|pasos|reglas|hogar|horno|microfono|charla|vivo)\.css$|@fontsource/ }, { name: 'base', test: /node_modules[\\/](react|react-dom|scheduler|socket\.io|engine\.io|@socket\.io)/ }] } } },
  },
});
