import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync, readdirSync } from 'node:fs';

const publicFiles = () => readdirSync('public', { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && !e.name.endsWith('.txt'))
  .map((e) => `${e.parentPath || e.path}/${e.name}`.replace(/^public\//, ''));

// Writes sw.js (offline support) listing every built file, so the whole app is saved on first visit.
function offlineFiles() {
  return {
    name: 'offline-files',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', ...Object.keys(bundle), ...publicFiles()].filter((f) => !f.endsWith('.map'));
      const code = readFileSync('sw-template.js', 'utf8')
        .replace('__VERSION__', Date.now().toString(36))
        .replace('__FILES__', JSON.stringify([...new Set(files)]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code });
    },
  };
}

// base './' makes the built site work from any folder, e.g. https://<you>.github.io/eleventhstudio/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), offlineFiles()],
  build: { chunkSizeWarningLimit: 2500 },
  test: { environment: 'node', include: ['tests/**/*.test.js'] },
});
