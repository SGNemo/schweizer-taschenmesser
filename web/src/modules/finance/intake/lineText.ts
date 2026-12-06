/** The words of an import line (COPY §7), pure: what the line shows and what its status region says once. */
import type { BankCounts } from '../importer';
import type { HeldFile } from './lineStore';
import { tFinance } from '@/strings.finance';

/** Counts as the line's meta parts (COPY §7), in the mockup's order. */
export function countParts(c: BankCounts, selected: { fresh: number; joined: number }): string[] {
  const i = tFinance.import;
  const parts: string[] = [];
  if (selected.fresh > 0) parts.push(i.new(selected.fresh));
  if (c.known > 0) parts.push(i.known(c.known));
  if (c.deleted > 0) parts.push(i.deleted(c.deleted));
  if (selected.joined > 0) parts.push(i.joined(selected.joined));
  if (c.foreign > 0) parts.push(i.foreign(c.foreign));
  return parts;
}

/** The two sentences of a refusal: the first is the title, the rest the meta line. */
export function splitSentence(text: string): [string, string] {
  const at = text.indexOf('. ');
  return at < 0 ? [text, ''] : [text.slice(0, at + 1), text.slice(at + 2)];
}

export const titleOf = (file: HeldFile): string =>
  file.bank ? tFinance.import.recognised(file.bank) : tFinance.import.generic;

/** What the region says once, after the user's own pick or drop, and after "Übernehmen" / "Rückgängig". */
export function announcement(file: HeldFile): string {
  const s = file.state;
  const i = tFinance.import;
  if (s.kind === 'ready')
    return [titleOf(file), ...countParts(s.counts, selectedCounts(file))].join(', ');
  if (s.kind === 'account') return `${titleOf(file)}, ${i.whichAccount}`;
  if (s.kind === 'mapping') return `${i.generic}, ${i.columns}`;
  if (s.kind === 'refused') return refusalText(s.reason);
  if (s.kind === 'done') return i.done(s.written);
  if (s.kind === 'undone') return i.undone;
  return '';
}

export function refusalText(
  reason: 'unknown' | 'tooLarge' | 'tooMany' | 'twice' | 'failed',
): string {
  const i = tFinance.import;
  return reason === 'unknown'
    ? i.unknown
    : reason === 'tooLarge'
      ? i.tooBig
      : reason === 'tooMany'
        ? i.tooManyRows
        : reason === 'twice'
          ? i.twice
          : i.failed;
}

/** New and joined rows that are ticked right now (the line follows what "Ansehen" changed). */
export function selectedCounts(file: HeldFile): {
  fresh: number;
  joined: number;
  restored: number;
} {
  if (file.state.kind !== 'ready') return { fresh: 0, joined: 0, restored: 0 };
  const on = file.state.rows.filter((r) => r.selected && !r.invalid);
  return {
    fresh: on.filter((r) => !r.candidate.update).length,
    joined: on.filter((r) => r.candidate.update).length,
    restored: on.filter((r) => r.candidate.restore).length,
  };
}
