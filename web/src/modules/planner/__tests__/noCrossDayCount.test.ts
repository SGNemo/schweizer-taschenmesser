/**
 * Planner day room 5 (FOCUS-GUIDELINES: no streaks, no guilt, no count over days): every text of „Geschafft“, „Tag
 * abschließen“, the evening reminder and their settings – German and English – speaks of this day only. Functions
 * are evaluated with sample numbers, so a plural form is checked too.
 */
import { describe, expect, it } from 'vitest';
import { focus as enFocus } from '@/i18n/locales/en/focus';
import { planner as enPlanner } from '@/i18n/locales/en/planner';
import { t, type Strings } from '@/strings';
import { tPlanner } from '@/strings.planner';
import type { PlannerStrings } from '@/strings.planner';
import { tFocus, type FocusStrings } from '@/strings.focus';

/** Counts over days, praise, streaks, yesterday, „only n“. „Tage“ alone is allowed (D6 „Auf die nächsten Tage …“). */
const FORBIDDEN =
  /woche|week|tage in folge|in a row|serie|streak|gestern|yesterday|stark|great|nur \d/i;
const SAMPLES = [0, 1, 2, 5, 12, 31];

/** Every text a value can produce: strings as they are, functions with each sample number (else a sample title). */
function texts(value: unknown, path: string, out: [string, string][] = []): [string, string][] {
  if (typeof value === 'string') out.push([path, value]);
  else if (typeof value === 'function') {
    for (const n of SAMPLES) {
      let s: unknown;
      try {
        s = (value as (...a: unknown[]) => unknown)(n, n);
      } catch {
        s = (value as (...a: unknown[]) => unknown)('Brief', 'Brief');
      }
      texts(s, `${path}(${n})`, out);
    }
  } else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) texts(v, `${path}.${k}`, out);
  return out;
}

const pick = <T extends object>(o: T, keys: readonly (keyof T)[]) =>
  Object.fromEntries(keys.map((k) => [k, o[k]]));

const blocks = (lang: {
  planner: Strings['planner'] & PlannerStrings;
  focus: Strings['focus'] & FocusStrings;
}) => ({
  'planner.done': lang.planner.done,
  'planner.close': lang.planner.close,
  'focus.progress': pick(lang.focus.progress, ['wrapRest', 'wrapRestLine']),
  'planner.rest': pick(lang.planner.rest, ['notifyTitle', 'notifyBody']),
  'focus.reminders': pick(lang.focus.reminders, ['restReminder', 'restReminderHint']),
  'planner.meta.settings': pick(lang.planner.meta.settings, [
    'showDone',
    'showDoneHelp',
    'closeOffer',
    'closeOfferHelp',
  ]),
});

const langs = {
  de: blocks({ planner: { ...t.planner, ...tPlanner }, focus: { ...t.focus, ...tFocus } }),
  en: blocks({ planner: enPlanner, focus: enFocus }),
};

describe.each(Object.entries(langs))('%s', (lang, set) => {
  const all = texts(set, lang);

  it('reads the expected language (guards against a wrong catalog)', () => {
    expect(set['planner.close'].leave).toBe(lang === 'de' ? 'Liegen lassen' : 'Leave it');
  });

  it('every block is present and holds text', () => {
    for (const [name, block] of Object.entries(set)) {
      const own = texts(block, name);
      expect(own.length, name).toBeGreaterThan(0);
      for (const [path, s] of own) expect(s.trim(), path).not.toBe('');
    }
  });

  it('no count over days, no streak, no yesterday, no praise, no „only n“', () => {
    const bad = all.filter(([, s]) => FORBIDDEN.test(s));
    expect(bad).toEqual([]);
  });

  it('a number in the count is the sample itself (this day’s count), never another one', () => {
    for (const [path, s] of all) {
      const m = /\((\d+)\)/.exec(path);
      if (!m) {
        expect(s, path).not.toMatch(/\d/);
        continue;
      }
      for (const d of s.match(/\d+/g) ?? []) expect(d, `${path}: ${s}`).toBe(m[1]);
    }
  });
});

it('the D6 line „Auf die nächsten Tage verteilen“ passes (the word „Tage“ is no count)', () => {
  expect(tPlanner.close.spread).toBe('Auf die nächsten Tage verteilen');
  expect(FORBIDDEN.test(tPlanner.close.spread)).toBe(false);
});
