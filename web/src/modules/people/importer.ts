import { parseDayMonth } from '@/core/io/dates';
import { parseLines } from '@/core/io/textLines';
import type { ImportCandidate, ImporterRuntime } from '@/core/importer/types';
import { t } from '@/strings';
import { tOnboarding } from '@/strings.onboarding';
import { parseContactsFile } from './contactsImport';
import { personRepo } from './repo';

const keyOf = (name: string, month: number, day: number) =>
  `${name.trim().toLowerCase()}|${month}-${day}`;

/** "Anna Beispiel 15.03.1985", "15.03. Oma", "Max, 2.11." – the date is the token with dots. */
export function parseBirthdayLine(
  line: string,
): { name: string; day: number; month: number; year?: number } | undefined {
  const match = /(\d{1,2}\.\s?\d{1,2}\.?(?:\s?(?:\d{4}|\d{2}))?)/.exec(line);
  if (!match) return undefined;
  const date = parseDayMonth(match[1]!);
  const name = line
    .replace(match[1]!, ' ')
    .replace(/[,;:–-]+\s*$|^\s*[,;:–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return date && name ? { name, ...date } : undefined;
}

/** Cards of a vCard file that carry no birthday: the people module keeps birthdays, so they stay out. */
function withoutBirthday(fileName: string, text: string, read: number): number {
  if (/\.ics$/i.test(fileName) || /BEGIN:VCALENDAR/i.test(text)) return 0;
  return Math.max(0, (text.match(/^BEGIN:VCARD/gim)?.length ?? 0) - read);
}

const runtime: ImporterRuntime = {
  parse(_id, input) {
    if (input.kind === 'file') {
      const people = parseContactsFile(input.fileName, input.text).slice(0, 2000);
      const noBirthday = withoutBirthday(input.fileName, input.text, people.length);
      return {
        candidates: people.map((p): ImportCandidate => ({
          collection: 'person',
          data: {
            name: p.name,
            birthday: { month: p.month, day: p.day, ...(p.year ? { year: p.year } : {}) },
            ...(p.phone ? { phone: p.phone } : {}),
            ...(p.email ? { email: p.email } : {}),
          },
          label: p.name,
          detail: `${String(p.day).padStart(2, '0')}.${String(p.month).padStart(2, '0')}.${p.year ?? ''}`,
          dedupeKey: keyOf(p.name, p.month, p.day),
        })),
        notes: [
          ...(people.length === 0 ? [t.onboarding.birthdays.fileNone] : []),
          ...(noBirthday > 0 ? [t.onboarding.birthdays.noBirthday(noBirthday)] : []),
        ],
      };
    }
    if (input.kind !== 'text') return { candidates: [], notes: [] };
    const candidates: ImportCandidate[] = [];
    let skipped = 0;
    for (const line of parseLines(input.text, { max: 500 })) {
      const b = parseBirthdayLine(line);
      if (!b) {
        skipped++;
        continue;
      }
      candidates.push({
        collection: 'person',
        data: {
          name: b.name,
          birthday: { month: b.month, day: b.day, ...(b.year ? { year: b.year } : {}) },
        },
        label: b.name,
        detail: `${String(b.day).padStart(2, '0')}.${String(b.month).padStart(2, '0')}.${b.year ?? ''}`,
        dedupeKey: keyOf(b.name, b.month, b.day),
      });
    }
    return { candidates, notes: skipped ? [tOnboarding.lines(skipped)] : [] };
  },
  async existingKeys() {
    const rows = (await personRepo.active().toArray()).filter((r) => r.birthday);
    return new Set(rows.map((r) => keyOf(r.name, r.birthday!.month, r.birthday!.day)));
  },
};

export default runtime;
