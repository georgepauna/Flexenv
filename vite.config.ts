import { defineConfig } from 'vite';

// The demo pages (the preview and the contact sheet) are development tools, never part of the library.
export default defineConfig({
  root: 'demo',
  server: { port: 5200, strictPort: true, fs: { allow: ['..'] } },
  worker: { format: 'es' },
});
