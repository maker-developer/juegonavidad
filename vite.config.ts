import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'client',
  plugins: [react()],
  // Muchas Smart TV llevan un Chromium de hace años.
  build: { outDir: '../dist', emptyOutDir: true, target: ['chrome69', 'safari13'], cssTarget: ['chrome69', 'safari13'] },
});
