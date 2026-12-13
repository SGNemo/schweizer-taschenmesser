import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// One wall clock for every run, with clock changes (29 March, 25 October) and a non-UTC offset, so date
// tests behave the same on a laptop and in CI. Set before the workers start: they inherit it.
process.env.TZ = 'Europe/Berlin';

export default defineConfig({
  plugins: [react({ jsxImportSource: '@/core/text/readjsx' })],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Only the Vite build resolves the real data (vite.config.ts); tests get an empty changelog.
      'virtual:changelog': fileURLToPath(
        new URL('./src/core/changelog/emptyData.ts', import.meta.url),
      ),
      zod: fileURLToPath(new URL('./node_modules/zod', import.meta.url)),
      tldts: fileURLToPath(new URL('./node_modules/tldts', import.meta.url)),
      '@nemo/vault-core': fileURLToPath(
        new URL('../packages/vault-core/src/index.ts', import.meta.url),
      ),
      '@noble/curves': fileURLToPath(new URL('./node_modules/@noble/curves', import.meta.url)),
      '@nemo/supporter-codes': fileURLToPath(
        new URL('../packages/supporter-codes/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    // Node by default: building a jsdom per file cost more than all test bodies together. A file that
    // needs a DOM starts with `// @vitest-environment jsdom`; a forgotten marker fails with
    // "document is not defined". Files that read DOM globals in app code also need the marker.
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    css: false,
    // One Dexie copy for app code and dexie-react-hooks, otherwise liveQuery misses local writes.
    server: { deps: { inline: ['dexie', 'dexie-react-hooks'] } },
  },
});
