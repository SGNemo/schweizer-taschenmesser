import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { createReadStream, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isPdfjsFile, PDFJS_FILES, PDFJS_PUBLIC_DIR } from './scripts/lib/pdfjsAssets.ts';
import type { Plugin } from 'vite';
import { buildChangelogData, wantsUnreleased } from './scripts/lib/changelogBuild.ts';
import { changelogTokenData } from './src/core/changelog/tokenData.ts';
import { onlineOnlyFiles } from './scripts/lib/precacheSplit.ts';
import { CHUNK_GROUPS } from './scripts/lib/chunkGroups.ts';
import { fontPreloadTag, mainFontFile } from './scripts/lib/fontPreload.ts';
import { fileURLToPath } from 'node:url';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};
// The Tauri CLI sets TAURI_ENV_PLATFORM for its build/dev commands. Native builds ship no service
// worker (the shell has its own updater); the PWA hooks are replaced by an inert stub.
const native = Boolean(process.env.TAURI_ENV_PLATFORM);
// Measurement only (`npm run check:bundle`): Vite's manifest plus a per-chunk module list in dist/.vite/.
const bundleReport = process.env.VITE_BUNDLE_REPORT === '1';

/**
 * Files that leave the precache (tools, chat, password dictionaries; rule in
 * scripts/lib/precacheSplit.ts). Filled from the app's bundle, read by the precache filter below; the
 * service worker's runtime cache keeps them after their first (online) use.
 */
const onlineOnly = new Set<string>();

/** Preloads the main text font in the pages that use the global CSS (rule: scripts/lib/fontPreload.ts). */
function fontPreload(): Plugin {
  return {
    name: 'nemo-font-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle || ctx.path.endsWith('power.html')) return html;
        const file = mainFontFile(Object.keys(ctx.bundle));
        return file ? html.replace('</title>', `</title>\n    ${fontPreloadTag(file)}`) : html;
      },
    },
  };
}

function precacheSplit(): Plugin {
  return {
    name: 'nemo-precache-split',
    apply: 'build',
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).flatMap((c) =>
        c.type === 'chunk'
          ? [
              {
                file: c.fileName,
                isEntry: c.isEntry,
                facadeModuleId: c.facadeModuleId,
                imports: c.imports,
                dynamicImports: c.dynamicImports,
                assets: [
                  ...(c.viteMetadata?.importedCss ?? []),
                  ...(c.viteMetadata?.importedAssets ?? []),
                ],
              },
            ]
          : [],
      );
      // Only the app build (the service worker is built separately and has no HTML entry).
      if (!chunks.some((c) => c.isEntry && c.facadeModuleId?.endsWith('index.html'))) return;
      onlineOnly.clear();
      for (const f of onlineOnlyFiles(chunks)) onlineOnly.add(f);
    },
    writeBundle(options) {
      if (!bundleReport || onlineOnly.size === 0) return;
      const dir = `${options.dir ?? 'dist'}/.vite`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/lazy-online.json`, JSON.stringify([...onlineOnly].sort()));
    },
  };
}

const short = (id: string) =>
  id
    .replace(/^.*node_modules\//, 'node_modules/')
    .replace(/^.*\/web\//, '')
    .replace(/^.*\/packages\//, '../packages/');

/** Writes `.vite/modules.json` (chunk file → its modules with rendered size) for scripts/check-bundle.mjs. */
function moduleReport(): Plugin {
  return {
    name: 'nemo-module-report',
    apply: 'build',
    writeBundle(options, bundle) {
      const out: Record<string, [string, number][]> = {};
      for (const [file, c] of Object.entries(bundle)) {
        if (c.type !== 'chunk') continue;
        out[file] = Object.entries(c.modules)
          .map(([id, m]): [string, number] => [short(id), m.renderedLength])
          .sort((a, b) => b[1] - a[1]);
      }
      // Static import edges (module → what it imports statically), for `check:bundle -- --why <text>`.
      const imports: Record<string, string[]> = {};
      for (const id of this.getModuleIds()) {
        const info = this.getModuleInfo(id);
        if (info) imports[short(id)] = info.importedIds.map(short);
      }
      const dir = `${options.dir ?? 'dist'}/.vite`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(`${dir}/modules.json`, JSON.stringify(out));
      writeFileSync(`${dir}/imports.json`, JSON.stringify(imports));
    },
  };
}

/** The PDF.js fonts and decoders under `/pdfjs/…` (scripts/lib/pdfjsAssets.ts): served in dev, emitted in a build. */
function pdfjsAssets(): Plugin {
  const root = fileURLToPath(new URL('./node_modules/pdfjs-dist/', import.meta.url));
  // Computed once: the shipped list is fixed for a run.
  const files = Object.keys(PDFJS_FILES).flatMap((dir) =>
    readdirSync(`${root}${dir}`)
      .filter((f) => isPdfjsFile(dir, f))
      .map((f) => `${dir}/${f}`),
  );
  return {
    name: 'nemo-pdfjs-assets',
    configureServer(server) {
      server.middlewares.use(`/${PDFJS_PUBLIC_DIR}/`, (req, res, next) => {
        const path = (req.url ?? '').split('?')[0]!.replace(/^\//, '');
        if (!files.includes(path)) return next();
        res.setHeader(
          'Content-Type',
          path.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream',
        );
        createReadStream(`${root}${path}`).pipe(res);
      });
    },
    generateBundle() {
      for (const path of files)
        this.emitFile({
          type: 'asset',
          fileName: `${PDFJS_PUBLIC_DIR}/${path}`,
          source: readFileSync(`${root}${path}`),
        });
    },
  };
}

/** Short commit id of this build ('' outside a git checkout); shown in Settings → Über Nemo. */
function gitSha(): string {
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
}
/**
 * `virtual:changelog`: released versions plus, in previews, the open notes of `.changes/` (own chunk, loaded only
 * when the patch notes are opened). `virtual:changelog-token`: just what the startup "new" mark needs (a few bytes).
 */
function changelogData(): Plugin {
  const ids = ['virtual:changelog', 'virtual:changelog-token'];
  let serve = false;
  let built: ReturnType<typeof buildChangelogData> | undefined;
  // One git pass per production build (both ids read it); the dev server re-reads for new notes.
  const read = () => (!serve && built) || (built = build());
  const build = () =>
    buildChangelogData({
      webDir: fileURLToPath(new URL('.', import.meta.url)),
      rootDir: fileURLToPath(new URL('..', import.meta.url)),
      includeUnreleased: wantsUnreleased({
        channel: process.env.VITE_RELEASE_CHANNEL,
        version: pkg.version,
        serve,
      }),
    });
  return {
    name: 'nemo-changelog',
    configResolved: (c) => void (serve = c.command === 'serve'),
    resolveId: (source) => (ids.includes(source) ? `\0${source}` : undefined),
    load(source) {
      if (source === '\0virtual:changelog') return `export default ${JSON.stringify(read())};`;
      if (source === '\0virtual:changelog-token')
        return `export default ${JSON.stringify(changelogTokenData(read()))};`;
      return undefined;
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_SHA__: JSON.stringify(gitSha()),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  plugins: [
    ...(bundleReport ? [moduleReport()] : []),
    precacheSplit(),
    fontPreload(),
    changelogData(),
    pdfjsAssets(),
    react({ jsxImportSource: '@/core/text/readjsx' }),
    VitePWA({
      disable: native,
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        // The dev web app (web-app-dev.yml) installs next to the stable one, so it carries its own name.
        name: process.env.VITE_RELEASE_CHANNEL === 'dev' ? 'Nemo Dev' : 'Nemo',
        short_name: process.env.VITE_RELEASE_CHANNEL === 'dev' ? 'Nemo Dev' : 'Nemo',
        // One manifest per build: English as the international default (the app itself follows the
        // device language); the shortcuts below are the only other texts the OS shows.
        description: 'Modular, local-first everyday app',
        lang: 'en',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        categories: ['productivity', 'utilities'],
        background_color: '#f3f4f4',
        theme_color: '#f3f4f4',
        // Android "Teilen" → neutral page where the destination is chosen (Merkliste, Notiz, ToDo), or a bank file.
        // `/bookmarks?title&text&url` keeps working for old bookmarks/links.
        // POST since finance package 4b: a bank file can be shared too; the service worker (src/pwa/shareTarget.ts)
        // sends text on to `GET /share?title&text&url` as before.
        share_target: {
          action: '/share',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [
              {
                name: 'file',
                accept: [
                  '.csv',
                  '.xml',
                  '.ofx',
                  '.qif',
                  'text/csv',
                  'application/xml',
                  'text/xml',
                  'application/x-ofx',
                  'text/comma-separated-values',
                  'application/octet-stream',
                ],
              },
            ],
          },
        },
        shortcuts: [
          { name: 'Quick capture', url: '/?capture=1' },
          { name: 'Add to Saved', url: '/bookmarks?new=1' },
          { name: 'Search', url: '/?search=1' },
        ],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // The desktop shell's countdown window (power.html) never runs in the PWA.
        globIgnores: ['power.html', 'assets/power-*'],
        // Tools, chat and the password dictionaries load on first use (decision in
        // docs/decisions/core.md); everything else stays precached so the app works offline.
        manifestTransforms: [
          (entries) => ({
            manifest: entries.filter((e) => !onlineOnly.has(e.url)),
            warnings: [],
          }),
        ],
      },
    }),
  ],
  // Three entries: the app, the small quick-capture window of the desktop shell (capture.html) and
  // the countdown before a remote power action (power.html).
  build: {
    manifest: bundleReport,
    rollupOptions: {
      // The shared vault package and tldts have no import-time side effects. Saying so lets the bundler
      // drop unused re-exports of the `@nemo/vault-core` barrel: `core/crypto/random.ts` needs only
      // `randomInt`, and without this the whole public-suffix list (tldts, ~110 KB gzip) sat on the
      // critical path of every start although only the vault's origin matching uses it.
      treeshake: {
        moduleSideEffects: (id: string) =>
          !/[\\/]packages[\\/]vault-core[\\/]src[\\/]|node_modules[\\/]tldts/.test(id),
      },
      // Manual chunk groups (vendor, settings): rules and reasons in scripts/lib/chunkGroups.ts, tested there.
      output: { codeSplitting: { groups: CHUNK_GROUPS } },
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        capture: fileURLToPath(new URL('./capture.html', import.meta.url)),
        power: fileURLToPath(new URL('./power.html', import.meta.url)),
      },
    },
  },
  // The shared package lives outside `web/` (dev server must be allowed to serve it).
  server: { fs: { allow: ['..'] } },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // The shared package resolves its own dependency from the web install (no second `npm ci`).
      zod: fileURLToPath(new URL('./node_modules/zod', import.meta.url)),
      tldts: fileURLToPath(new URL('./node_modules/tldts', import.meta.url)),
      '@nemo/vault-core': fileURLToPath(
        new URL('../packages/vault-core/src/index.ts', import.meta.url),
      ),
      '@noble/curves': fileURLToPath(new URL('./node_modules/@noble/curves', import.meta.url)),
      '@nemo/supporter-codes': fileURLToPath(
        new URL('../packages/supporter-codes/src/index.ts', import.meta.url),
      ),
      ...(native
        ? {
            'virtual:pwa-register/react': fileURLToPath(
              new URL('./src/pwa/register-stub.ts', import.meta.url),
            ),
          }
        : {}),
    },
  },
});
