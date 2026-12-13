import type { MailFinding, MailFindingKind } from '@/core/connectors/types';
import { t } from '@/strings';
import type { ImportCandidate, ImportInput } from './types';

/** What a module makes of one finding; `ref` and the source note are added here. */
export type MailDraft = Omit<ImportCandidate, 'ref'>;

/**
 * The mail findings of one kind as import candidates (invoices, subscriptions, calendar). The module's `build` gets
 * the finding and the note that points back to the mail („Aus E-Mail: …“) and returns the candidate, `null` for a
 * finding it ignores, or `'skip'` for one it cannot use (counted in `skipped`, for the module's own note).
 */
export function mailCandidates(
  input: ImportInput,
  kind: MailFindingKind,
  build: (finding: MailFinding, note: string | undefined) => MailDraft | 'skip' | null,
): { candidates: ImportCandidate[]; skipped: number } {
  const candidates: ImportCandidate[] = [];
  let skipped = 0;
  if (input.kind !== 'connector') return { candidates, skipped };
  for (const f of input.findings) {
    if (f.kind !== kind) continue;
    const draft = build(f, f.url ? t.onboarding.mail.source(f.url) : undefined);
    if (draft === 'skip') skipped += 1;
    else if (draft) candidates.push({ ...draft, ref: f.ref });
  }
  return { candidates, skipped };
}
