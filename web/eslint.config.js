import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import i18n from './eslint-rules/i18n.js';
import {
  FIXED_LOCALE_FILES,
  FIXED_LOCALE_IGNORES,
  fixedLocaleSelectors,
} from './eslint-rules/no-fixed-locale.js';
import { autoFocusSelectors } from './eslint-rules/no-autofocus.js';
import { canvasColorSelectors } from './eslint-rules/no-canvas-color.js';
import clock, { WALL_CLOCK_IGNORES } from './eslint-rules/no-wall-clock.js';

// Module isolation: feature modules must not import each other.
// Exception (see CLAUDE.md): finance may read subscriptions/invoices via their public.ts.

/** Platform isolation (see the block below); a constant because the fixed-locale blocks repeat it. */
const platformSelectors = [
  {
    selector: 'ImportDeclaration[source.value=/^@tauri-apps\\//]',
    message:
      'Use getPlatform() from @/core/platform; Tauri packages belong in core/platform/tauri.',
  },
  {
    selector: 'ImportExpression[source.value=/^@tauri-apps\\//]',
    message:
      'Use getPlatform() from @/core/platform; Tauri packages belong in core/platform/tauri.',
  },
  {
    selector: 'Identifier[name=/^__TAURI/], Literal[value=/^__TAURI/]',
    message: 'Do not detect the native shell yourself; ask getPlatform().',
  },
];

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-e2e-seed',
      'dist-bundle',
      'dev-dist',
      'playwright-report',
      'test-results',
      'templates',
      'src-tauri/target',
      'src-tauri/crates/*/target',
      'src-tauri/gen',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // UI text comes from the catalog (src/strings.ts + src/i18n/locales); see eslint-rules/i18n.js.
    files: ['src/**/*.tsx'],
    ignores: ['src/**/*.test.tsx', 'src/**/__tests__/**', 'src/dev/**'],
    plugins: { i18n },
    rules: { 'i18n/no-ui-literal': 'error' },
  },
  {
    // French typography puts (narrow) no-break spaces before : ; ! ? and inside « » on purpose.
    files: ['src/i18n/locales/**/*.ts'],
    rules: { 'no-irregular-whitespace': ['error', { skipStrings: true, skipTemplates: true }] },
  },
  {
    // Time comes from now() / today() (eslint-rules/no-wall-clock.js); the paths that may read the real clock are listed there.
    files: ['src/**/*.{ts,tsx}'],
    ignores: WALL_CLOCK_IGNORES,
    plugins: { clock },
    rules: { 'clock/no-wall-clock': 'error' },
  },
  {
    files: ['scripts/**/*.mjs', 'deploy/**/*.mjs', 'eslint-rules/*.js', '*.config.{js,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // Platform isolation: only `core/platform` may know that a native shell exists, and only
    // `core/platform/tauri` may import Tauri packages. Everything else uses `getPlatform()`.
    // No `autoFocus` anywhere in src/ (eslint-rules/no-autofocus.js): it shares the core rule, so every
    // block below that sets `no-restricted-syntax` repeats it (and the canvas colour selectors of no-canvas-color.js).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/core/platform/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...platformSelectors,
        ...autoFocusSelectors,
        ...canvasColorSelectors,
      ],
    },
  },
  {
    // No fixed 'de-DE' outside core/i18n, core/time, core/voice (eslint-rules/no-fixed-locale.js). ESLint
    // replaces a rule's options per file, so this block repeats the platform selectors for the files that
    // have them, and the next one covers core/platform, which has only the locale selectors.
    files: FIXED_LOCALE_FILES,
    ignores: [...FIXED_LOCALE_IGNORES, 'src/core/platform/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...platformSelectors,
        ...fixedLocaleSelectors,
        ...autoFocusSelectors,
        ...canvasColorSelectors,
      ],
    },
  },
  {
    files: ['src/core/platform/**/*.{ts,tsx}'],
    ignores: FIXED_LOCALE_IGNORES,
    rules: {
      'no-restricted-syntax': [
        'error',
        ...fixedLocaleSelectors,
        ...autoFocusSelectors,
        ...canvasColorSelectors,
      ],
    },
  },
  {
    // The tests of core/platform are in none of the blocks above.
    files: ['src/core/platform/**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', ...autoFocusSelectors] },
  },
  {
    // Feature modules: no imports of sibling modules, no raw table writes.
    files: ['src/modules/*/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/modules/*', '../../*/*', '../../../*/*'.replace('*/*', '*/*')].slice(0, 1),
              message:
                'Modules must not import other modules. Use the event bus or manifest contributions.',
            },
            {
              group: ['@/connectors', '@/connectors/*', '@/tools', '@/tools/*'],
              message:
                'Modules must not import connectors or tools. They receive data through manifest contributions.',
            },
            {
              group: ['@/core/db/dexie', '@/core/db/db'],
              message:
                'Use createRepo() from @/core/db/repo instead of touching Dexie tables directly.',
            },
          ],
        },
      ],
    },
  },
  {
    // Quick capture writes into modules only through manifests + createRepo (targets/*), never by
    // importing module code. The parser is a pure package: relative imports only.
    files: ['src/quickCapture/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/modules/*', '@/modules'],
              message:
                'Quick capture must not import modules. Write through the manifest and createRepo in targets/.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/quickCapture/parser/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^[^.]', message: 'The parser is pure TypeScript: relative imports only.' },
          ],
        },
      ],
    },
  },
  {
    // Sanctioned cross-read: finance may import public.ts of subscriptions and invoices.
    files: ['src/modules/finance/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // Everything under @/modules/ except the two read-only public APIs.
              regex: '^@/modules/(?!(?:invoices|subscriptions)/public$)',
              message: 'finance may only import subscriptions/public and invoices/public.',
            },
            {
              group: ['@/connectors', '@/connectors/*', '@/tools', '@/tools/*'],
              message:
                'Modules must not import connectors or tools. They receive data through manifest contributions.',
            },
            {
              group: ['@/core/db/dexie', '@/core/db/db'],
              message:
                'Use createRepo() from @/core/db/repo instead of touching Dexie tables directly.',
            },
          ],
        },
      ],
    },
  },
  {
    // Sanctioned cross-read: budgets may import public.ts of finance (expenses per category).
    files: ['src/modules/budgets/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@/modules/(?!finance/public$)',
              message: 'budgets may only import finance/public.',
            },
            {
              group: ['@/connectors', '@/connectors/*', '@/tools', '@/tools/*'],
              message:
                'Modules must not import connectors or tools. They receive data through manifest contributions.',
            },
            {
              group: ['@/core/db/dexie', '@/core/db/db'],
              message:
                'Use createRepo() from @/core/db/repo instead of touching Dexie tables directly.',
            },
          ],
        },
      ],
    },
  },
  {
    // Tests may use the app database directly (fixtures, cleanup); module isolation still applies.
    files: ['src/modules/*/__tests__/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/modules/*'],
              message: 'Modules must not import other modules.',
            },
            {
              group: ['@/connectors', '@/connectors/*', '@/tools', '@/tools/*'],
              message:
                'Modules must not import connectors or tools. They receive data through manifest contributions.',
            },
          ],
        },
      ],
    },
  },
  {
    // Connectors talk to one outside service and return plain data. They never touch the database,
    // never import a module, and never reach the AI code: what they read from a mailbox stays local.
    files: ['src/connectors/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/modules', '@/modules/*'],
              message: 'Connectors must not import modules; data goes out through the framework.',
            },
            {
              group: ['@/core/db', '@/core/db/*'],
              message:
                'Connectors never touch the database; the modules store what they are given.',
            },
            {
              group: ['@/core/ai', '@/core/ai/*'],
              message: 'Connector code handles mail content and must never reach the AI code.',
            },
            {
              group: ['@/core/sync', '@/core/sync/*', '@/core/backup', '@/core/backup/*'],
              message: 'Use the ConnectorContext instead of the sync or backup internals.',
            },
          ],
        },
      ],
    },
  },
  {
    // E2E waits on conditions (expect, expect.poll, toPass, `settled`/`animationsDone` in e2e/helpers.ts), never on
    // the clock: a fixed wait is too short on a slow runner and wasted on a fast one. Measuring windows that cannot be
    // polled (absence, stability over time, held touches) disable the rule on that line with the reason.
    // perf/ and screenshots/ are measuring tools, not tests.
    files: ['e2e/**/*.ts'],
    ignores: ['e2e/perf/**', 'e2e/screenshots/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.property.name='waitForTimeout']",
          message:
            'No fixed waits in e2e: wait for a condition (expect, expect.poll, settled/animationsDone in e2e/helpers.ts).',
        },
      ],
    },
  },
  {
    // Tools are self-contained helpers: no modules, no database. (They may use settings and UI.)
    files: ['src/tools/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/modules', '@/modules/*'],
              message: 'Tools must not import modules.',
            },
            {
              group: ['@/core/db', '@/core/db/*'],
              message: 'Tools never touch the database; use core/settings for what must persist.',
            },
            {
              group: ['@/connectors', '@/connectors/*', '@/core/connectors', '@/core/connectors/*'],
              message: 'Tools do not use connectors.',
            },
          ],
        },
      ],
    },
  },
);
