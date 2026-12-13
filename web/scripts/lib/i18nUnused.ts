/**
 * Unused-text report for `npm run check:i18n` (pure; the German source and the code are passed in).
 * A text is "unused" when the last part of its key (`pantry.countOf` → `countOf`) appears nowhere in
 * the app code as a whole word. Deliberately coarse (a name that survives in a comment counts as used): a common name (`title`) is always found, and names
 * that are no identifier (`de-by`, `10min`) are skipped, so only names that really are gone get reported; a warning, never a failure. Texts that are only picked by a
 * computed key can be listed in `src/i18n/unused-allow.json` (`area.group.*` allows a whole group).
 */

const isPlain = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Every text of the source as a dotted path; functions and lists count as one text. */
export function textPaths(source: unknown, prefix = ''): string[] {
  if (!isPlain(source)) return prefix ? [prefix] : [];
  return Object.entries(source).flatMap(([k, v]) => textPaths(v, prefix ? `${prefix}.${k}` : k));
}

/** Paths whose last name is not a whole word of `code` (and not allowed). Sorted. */
export function findUnusedTexts(
  paths: readonly string[],
  code: string,
  allowed: ReadonlySet<string> = new Set(),
): string[] {
  /** `a.b` allows exactly that text; `a.b.*` everything below it. */
  const isAllowed = (p: string) =>
    allowed.has(p) || [...allowed].some((a) => a.endsWith('.*') && p.startsWith(a.slice(0, -1)));
  const words = new Set(code.match(/[A-Za-z_$][\w$]*/g));
  return paths
    .filter((p) => {
      const name = p.slice(p.lastIndexOf('.') + 1);
      // `de-by`, `10min`, `Africa/Cairo`: such names are picked by a computed key, not by `.name`.
      if (!/^[A-Za-z_$][\w$]*$/.test(name)) return false;
      return !isAllowed(p) && !words.has(name);
    })
    .sort();
}

/** Group unused paths by area (first part) for a readable report. */
export function groupByArea(paths: readonly string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const p of paths) {
    const area = p.includes('.') ? p.slice(0, p.indexOf('.')) : '(root)';
    const list = out.get(area) ?? [];
    list.push(p.includes('.') ? p.slice(p.indexOf('.') + 1) : p);
    out.set(area, list);
  }
  return out;
}
