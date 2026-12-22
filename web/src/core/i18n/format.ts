import { useSyncExternalStore } from 'react';
import { t } from '@/strings';
import { getLang, useLang, type ByLang, type Lang } from './lang';

/**
 * Locale for dates, times and numbers. By default it follows the UI language (English → British
 * conventions, as the currency is the euro); a person can pick another region on this device
 * (Settings → Allgemein). The currency itself never changes: amounts are euro cents.
 */
export const FORMAT_REGIONS = [
  'de-DE',
  'de-AT',
  'de-CH',
  'en-GB',
  'en-IE',
  'en-US',
  'es-ES',
  'es-MX',
  'fr-FR',
  'pt-BR',
  'pt-PT',
] as const;
export type FormatRegion = (typeof FORMAT_REGIONS)[number];
export type FormatPref = 'auto' | FormatRegion;

const DEFAULT_REGION: ByLang<FormatRegion> = {
  de: 'de-DE',
  en: 'en-GB',
  es: 'es-ES',
  fr: 'fr-FR',
  'pt-BR': 'pt-BR',
};

const KEY = 'tm-format';
const isFormatPref = (v: unknown): v is FormatPref =>
  v === 'auto' || FORMAT_REGIONS.includes(v as FormatRegion);

function readPref(): FormatPref {
  try {
    const v = localStorage.getItem(KEY);
    return isFormatPref(v) ? v : 'auto';
  } catch {
    return 'auto';
  }
}

let pref: FormatPref = readPref();
const listeners = new Set<() => void>();

export const getFormatPref = (): FormatPref => pref;
export const defaultRegion = (lang: Lang): FormatRegion => DEFAULT_REGION[lang];

/** BCP 47 locale for `Intl` and date-fns. */
export function formatLocale(lang: Lang = getLang()): FormatRegion {
  return pref === 'auto' ? DEFAULT_REGION[lang] : pref;
}

export function setFormatPref(next: FormatPref): void {
  pref = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // private mode: lasts for this session
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useFormatPref = (): FormatPref =>
  useSyncExternalStore(subscribe, getFormatPref, getFormatPref);

/** Current format locale; re-renders on a language or region change. */
export function useFormatLocale(): FormatRegion {
  const lang = useLang();
  const p = useFormatPref();
  return p === 'auto' ? DEFAULT_REGION[lang] : p;
}

const QUOTES: ByLang<[string, string]> = {
  de: ['„', '“'],
  en: ['“', '”'],
  es: ['«', '»'],
  fr: ['«\u00a0', '\u00a0»'],
  'pt-BR': ['“', '”'],
};
/** Text in the quotation marks of the UI language („…“ / “…” / «…» / « … »). */
export const quoted = (text: string, lang: Lang = getLang()): string => {
  const [open, close] = QUOTES[lang];
  return `${open}${text}${close}`;
};

const collators = new Map<string, Intl.Collator>();
/** Sorting for names and titles in the current language (like `localeCompare(…, lang)`). */
export function collator(options?: Intl.CollatorOptions): Intl.Collator {
  const lang = getLang();
  const id = `${lang}|${JSON.stringify(options ?? {})}`;
  let c = collators.get(id);
  if (!c) {
    c = new Intl.Collator(lang, options);
    collators.set(id, c);
  }
  return c;
}

/** `a.localeCompare(b, lang)` in the current UI language. */
export const compareText = (a: string, b: string, options?: Intl.CollatorOptions): number =>
  collator(options).compare(a, b);

/** One `Intl` object per key (locale and options): building them is slow, using them is fast. */
function cached<T>(cache: Map<string, T>, id: string, make: () => T): T {
  let v = cache.get(id);
  if (v === undefined) {
    v = make();
    cache.set(id, v);
  }
  return v;
}

const plurals = new Map<string, Intl.PluralRules>();
/** CLDR plural category of `n` in the current language (`one`, `few`, `many`, `other`, …). */
export function pluralCategory(n: number, lang: Lang = getLang()): Intl.LDMLPluralRule {
  let p = plurals.get(lang);
  if (!p) {
    p = new Intl.PluralRules(lang);
    plurals.set(lang, p);
  }
  return p.select(n);
}

const pluralNumbers = new Map<string, Intl.NumberFormat>();

/**
 * Picks the form for `n` (ICU plural categories; `other` is required, the rest optional).
 * `#` in the chosen form is replaced by `n` formatted for the current locale.
 */
export function plural(
  n: number,
  forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string },
  lang: Lang = getLang(),
): string {
  const form = (n === 0 && forms.zero) || forms[pluralCategory(n, lang)] || forms.other;
  if (!form.includes('#')) return form;
  const locale = formatLocale(lang);
  const f = cached(pluralNumbers, locale, () => new Intl.NumberFormat(locale));
  return form.replace(/#/g, f.format(n));
}

const displayNames = new Map<string, Intl.DisplayNames>();
/** Region names in the UI language (Intl, nothing to translate). */
export function regionLabel(region: FormatRegion, lang: Lang = getLang()): string {
  const [language = region, country = region] = region.split('-');
  try {
    const names = (type: 'region' | 'language') =>
      cached(displayNames, `${lang}|${type}`, () => new Intl.DisplayNames([lang], { type }));
    const regionName = names('region').of(country) ?? country;
    const languageName = names('language').of(language) ?? language;
    return `${regionName} (${languageName})`;
  } catch {
    return region;
  }
}

const numberFormats = new Map<string, Intl.NumberFormat>();
/** `Intl.NumberFormat` for the current format locale (cached per locale and options). */
export function numberFormat(options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const locale = formatLocale();
  const id = `${locale}|${JSON.stringify(options)}`;
  let f = numberFormats.get(id);
  if (!f) {
    f = new Intl.NumberFormat(locale, options);
    numberFormats.set(id, f);
  }
  return f;
}

/** U+2212, the one minus sign every negative amount shows (never the hyphen `Intl` prints). */
export const MINUS = '\u2212';

/** `format.format(n)` with the typographic minus: -5 → "−5,00 €" instead of "-5,00 €". */
export const formatWithMinus = (format: Intl.NumberFormat, n: number): string =>
  format
    .formatToParts(n)
    .map((part) => (part.type === 'minusSign' ? MINUS : part.value))
    .join('');

/** A number in the current format locale, e.g. 1234.5 → "1.234,5" / "1,234.5". */
export const formatNumber = (n: number, options?: Intl.NumberFormatOptions): string =>
  numberFormat(options).format(n);

const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();
/**
 * German `Intl` shortens September to "Sept.", date-fns (`formatDay`) to "Sep.": one page showed both. "Sep." wins
 * everywhere, three letters like the other months.
 */
function withShortSeptember(f: Intl.DateTimeFormat): Intl.DateTimeFormat {
  const fix = (s: string) => s.replace(/\bSept\b/g, 'Sep');
  const format = f.format;
  const formatRange = f.formatRange.bind(f);
  const formatToParts = f.formatToParts.bind(f);
  return Object.defineProperties(f, {
    format: { value: (date?: Date | number) => fix(format(date)) },
    formatRange: { value: (a: Date, b: Date) => fix(formatRange(a, b)) },
    formatToParts: {
      value: (date?: Date | number) =>
        formatToParts(date).map((p) => (p.type === 'month' ? { ...p, value: fix(p.value) } : p)),
    },
  });
}
/**
 * `Intl.DateTimeFormat` for dates and times: names (months, weekdays) in the UI language, order and
 * separators from the format region when it speaks the same language.
 */
export function dateTimeFormat(options: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  const locale = dateLocale();
  const id = `${locale}|${JSON.stringify(options)}`;
  let f = dateTimeFormats.get(id);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, options);
    if (locale.startsWith('de') && options.month === 'short') f = withShortSeptember(f);
    dateTimeFormats.set(id, f);
  }
  return f;
}

/**
 * A local clock time 'HH:mm' in the format region's way ("09:00", "9:00 AM"); a value that is no 'HH:mm' is returned
 * as it is.
 */
export function formatClock(hhmm: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  return dateTimeFormat({ hour: '2-digit', minute: '2-digit' }).format(
    new Date(2000, 0, 1, Number(m[1]), Number(m[2])),
  );
}

const listFormats = new Map<string, Intl.ListFormat>();
/** A list in the UI language with its "and": ["a", "b", "c"] → "a, b und c" / "a, b, and c". */
export function formatList(items: readonly string[], lang: Lang = getLang()): string {
  try {
    return cached(
      listFormats,
      lang,
      () => new Intl.ListFormat(lang, { type: 'conjunction' }),
    ).format(items);
  } catch {
    return items.join(', ');
  }
}

/** Numeric date and time, like `toLocaleString()` ("7.10.2026, 14:30:05"). */
export const DATE_TIME_NUMERIC: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
};

/** Date and time of an epoch timestamp, e.g. "7. Okt. 2026, 14:30" (medium date, short time). */
export const formatTimestamp = (
  at: number,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
): string => dateTimeFormat(options).format(at);

/**
 * Locale for date texts: the format region if it speaks the UI language (de-CH for German UI),
 * otherwise the UI language's default region, so month and weekday names always match the UI.
 */
export function dateLocale(lang: Lang = getLang()): FormatRegion {
  const region = formatLocale(lang);
  const sameLanguage = region.split('-')[0] === lang.split('-')[0];
  return sameLanguage ? region : DEFAULT_REGION[lang];
}

/** Decimal separator of the current format locale ("," or "."). */
export function decimalSeparator(): string {
  return (
    numberFormat()
      .formatToParts(1.5)
      .find((p) => p.type === 'decimal')?.value ?? ','
  );
}

const relativeFormats = new Map<string, Intl.RelativeTimeFormat>();
/**
 * "heute" / "morgen" / "gestern" for the next and previous day, otherwise "in 6 Tagen" /
 * "vor 2 Tagen" (Intl, in the UI language; no "vorgestern").
 */
export function relativeDays(days: number, lang: Lang = getLang()): string {
  const numeric = Math.abs(days) <= 1 ? 'auto' : 'always';
  const id = `${lang}|${numeric}`;
  let f = relativeFormats.get(id);
  if (!f) {
    f = new Intl.RelativeTimeFormat(lang, { numeric });
    relativeFormats.set(id, f);
  }
  return f.format(days, 'day');
}

/** First letter upper case in the UI language ("heute" → "Heute"). */
export const capitalize = (s: string, lang: Lang = getLang()): string =>
  s ? s.charAt(0).toLocaleUpperCase(lang) + s.slice(1) : s;

/**
 * A number of minutes as a duration in the UI language: the long form („3 Std 5 Min“, „45 Min“) for
 * sentences and time tracking, the compact form („1 h 30“, „4 h“, „45 Min“) for boards, bars and
 * widget rows. Negative or fractional input is clamped to whole minutes ≥ 0.
 */
export function formatMinutes(minutes: number, options: { compact?: boolean } = {}): string {
  const total = Math.max(0, Math.round(Number.isFinite(minutes) ? minutes : 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return options.compact ? t.time.durationCompact(h, m) : t.time.duration(h, m);
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

/**
 * A size in bytes in the UI language's number format, Windows-style (powers of 1024, labelled KB/MB/GB): „812 KB“,
 * „14,3 MB“ (de) / „14.3 MB“ (en). One decimal below 100 of a unit, none for bytes or from 100 on; `–` for invalid
 * input. The one helper for every size in the app (no module copies).
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '–';
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < BYTE_UNITS.length - 1) {
    v /= 1024;
    i++;
  }
  const digits = i === 0 || v >= 100 ? 0 : 1;
  return `${numberFormat({ maximumFractionDigits: digits }).format(v)} ${BYTE_UNITS[i]}`;
}

/**
 * A transfer rate (network, drive) in the UI language's number format: „512 B/s“, „812 KB/s“, „1,5 MB/s“ – always one
 * decimal from a megabyte on, so a live figure does not jump in width; `–` when not reported. Powers of 1024.
 */
export function formatRate(bytesPerSec: number | null | undefined): string {
  if (bytesPerSec == null || !Number.isFinite(bytesPerSec) || bytesPerSec < 0) return '–';
  if (bytesPerSec >= 1024 ** 2)
    return `${numberFormat({ minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytesPerSec / 1024 ** 2)} MB/s`;
  const [v, unit] = bytesPerSec >= 1024 ? [bytesPerSec / 1024, 'KB/s'] : [bytesPerSec, 'B/s'];
  return `${numberFormat({ maximumFractionDigits: 0 }).format(v)} ${unit}`;
}

/**
 * How long a computer has been running, in the UI language: „3 Tagen, 4 Std“ with days (dative, it follows „seit“),
 * else the long duration of `formatMinutes` („4 Std 5 Min“, „45 Min“). One text for the system tab and the device page.
 */
export function formatUptime(secs: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(secs) ? secs : 0));
  const days = Math.floor(s / 86_400);
  const hours = Math.floor((s % 86_400) / 3600);
  return days > 0 ? t.time.uptimeDays(days, hours) : formatMinutes(Math.floor(s / 60));
}
