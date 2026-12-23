import { execSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';

// The preview as a site of its own, for GitHub Pages: every address in it is relative, so it runs from any folder.
const out = resolve(import.meta.dirname, 'dist-preview');
const git = (cmd: string): string => {
  try {
    return execSync(`git ${cmd}`, { cwd: import.meta.dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
};

export default defineConfig({
  root: 'demo',
  base: './',
  define: { __VERSION__: JSON.stringify(git('rev-parse --short HEAD') || 'dev') },
  worker: { format: 'es' },
  // (the page is the site's front door, whatever its name in the sources)
  plugins: [{ name: 'front-door', apply: 'build', closeBundle: () => copyFileSync(join(out, 'preview.html'), join(out, 'index.html')) }],
  build: { outDir: out, emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 2000, rollupOptions: { input: resolve(import.meta.dirname, 'demo/preview.html') } },
});
