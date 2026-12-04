import { catalogChain } from './catalogs';
import { localize } from './localize';

/**
 * Text area that lives in its own `strings.<area>.ts` instead of the main `de` object, so a page loaded
 * on demand brings its texts along and the start path stays small. The translations stay where they
 * were: part `<area>` of each language catalog (`i18n/locales/<lang>/<area>.ts`), read through the same
 * chain as `t` (current language, English, German).
 */
export function localizeArea<T extends object>(source: T, area: string): T {
  return localize(source, () =>
    catalogChain()
      .map((c) => (c as Record<string, unknown>)[area])
      .filter((c) => c !== undefined),
  );
}
