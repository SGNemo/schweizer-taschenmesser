import 'fake-indexeddb/auto';
import { afterEach } from 'vitest';
import { setLang } from '@/core/i18n/lang';
import { registerDateLocales } from '@/core/time/dateLocales';
import { enLocales } from '@/core/time/dateLocales.en';

// Existing tests assert German texts and formats: every test starts in the German source language.
setLang('de');
// The app registers the English date-fns locales with the English catalog; tests may switch without it.
registerDateLocales(enLocales);
afterEach(() => setLang('de'));

// Test files run in the `node` environment by default (see vitest.config.ts). Files that need a DOM
// opt in with `// @vitest-environment jsdom` on their first line; only those get the DOM helpers.
if (typeof document !== 'undefined') {
  // jsdom 31.2 added `matchMedia` (answers like a desktop screen: "(pointer: fine)" matches) and pointer
  // capture (throws for the synthetic pointers of fireEvent/user-event). Tests keep the baseline of
  // jsdom 31.0 without both and stub them where they matter.
  Object.defineProperty(window, 'matchMedia', {
    value: undefined,
    configurable: true,
    writable: true,
  });
  for (const name of ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const) {
    Object.defineProperty(Element.prototype, name, {
      value: undefined,
      configurable: true,
      writable: true,
    });
  }
  await import('@testing-library/jest-dom/vitest');
  const { cleanup } = await import('@testing-library/react');
  const { resetSharedQueries } = await import('@/core/modules/sharedQuery');
  afterEach(() => {
    cleanup();
    // Shared live queries (module states, settings) linger 50 ms after their last user: none may outlive a test.
    resetSharedQueries();
  });
}
