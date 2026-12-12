import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@nemo/vault-core': at('../packages/vault-core/src/index.ts'),
      tldts: at('./node_modules/tldts'),
      zod: at('./node_modules/zod'),
    },
  },
  // As in the e2e flavour: open shadow root (tests can look inside), no click delay (tested on
  // `clickAllowed` directly).
  define: { __NEMO_E2E__: 'true' },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
});
