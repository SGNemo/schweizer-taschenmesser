/**
 * The bank files waiting for "Übernehmen" (CONCEPT-INTAKE §1), held in memory only: nothing is written before the
 * user confirms, and closing the app drops a held file. One line per file, oldest first.
 */
import { create } from 'zustand';
import { useLiveAttention } from '@/core/modules/liveAttention';
import { t } from '@/strings';
import { selectedCounts } from './lineText';
import type { ImportBatch, ImportSlot, PreviewRow } from '@/core/importer/types';
import type { BankCounts } from '../importer';

export type LineState =
  /** Refused before or after reading, with its own sentence; nothing was read or written. */
  | { kind: 'refused'; reason: 'unknown' | 'tooLarge' | 'tooMany' | 'twice' }
  | { kind: 'busy' }
  /** A CSV layout nobody knows: "Ansehen" opens the column dialog. */
  | { kind: 'mapping'; slot: ImportSlot }
  /** First file of this layout: "Auf welches Konto?". */
  | { kind: 'account'; choices: { id: string; name: string }[] }
  | {
      kind: 'ready';
      accountId: string;
      rows: PreviewRow[];
      counts: BankCounts;
      bank?: string;
      notes: string[];
      slot?: ImportSlot;
    }
  /** Written: `written` is what really went in, never a skipped row. */
  | { kind: 'done'; batch: ImportBatch; written: number }
  | { kind: 'undone' };

/** How the file arrived (CONCEPT-INTAKE §1): picked, dropped, shared on Android, shared to the PWA, the watched folder. */
export type LineSource = 'pick' | 'drop' | 'share' | 'pwa' | 'folder';

export interface HeldFile {
  id: string;
  name: string;
  /** How it arrived; a shared line says „geteilt“ (COPY §7). Missing = picked or dropped (4a). */
  source?: LineSource;
  /** SHA-256 of the bytes ("Diese Datei ist schon eingelesen."). */
  hash: string;
  text: string;
  /** The column dialog's answer, once given. */
  extras?: Record<string, string>;
  /** The bank of a known layout (preset), once read: the title "{bank}-Export erkannt". */
  bank?: string;
  /** What the account is remembered by (bank layout or the file's account, hashed). */
  accountKey?: string;
  batchId: string;
  state: LineState;
  /** "Übernehmen", "Rückgängig" or a read is running (set by line.ts; the buttons are disabled). */
  working?: boolean;
  /** The page was left while the file waited: the line says "Noch nicht übernommen." */
  away?: boolean;
}

interface LineStore {
  files: HeldFile[];
  /** The line the user just started by a pick or drop: announced once, its title takes the focus. */
  focus?: string;
  /** What the status region says (once per step of a line the user started here). */
  say: string;
  /** `quiet`: a line that arrived by itself (share, folder) neither takes the focus nor speaks. */
  add(file: HeldFile, quiet?: boolean): void;
  patch(id: string, patch: Partial<HeldFile>): void;
  remove(id: string): void;
  /** The finance page was left: every waiting line says so when it is seen again. */
  leave(): void;
}

export const useImportLines = create<LineStore>((set) => ({
  files: [],
  say: '',
  add: (file, quiet) =>
    set((s) => ({ files: [...s.files, file], focus: quiet ? s.focus : file.id })),
  patch: (id, patch) =>
    set((s) => ({ files: s.files.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),
  remove: (id) => set((s) => ({ files: s.files.filter((f) => f.id !== id) })),
  leave: () =>
    set((s) => ({
      focus: undefined,
      files: s.files.map((f) =>
        f.state.kind === 'ready' || f.state.kind === 'account' || f.state.kind === 'mapping'
          ? { ...f, away: true }
          : f,
      ),
    })),
}));

/** Lines that wait for an answer ("Jetzt wichtig" shows one item each). */
export const waitingLines = (files: readonly HeldFile[]) =>
  files.filter(
    (f) =>
      // A file with nothing to take ("Nichts Neues darin.") waits for nothing.
      (f.state.kind === 'ready' &&
        f.state.counts.fresh + f.state.counts.joined + f.state.counts.deleted > 0) ||
      f.state.kind === 'account' ||
      f.state.kind === 'mapping',
  );

/**
 * "Jetzt wichtig": one item per line still waiting (CONCEPT-INTAKE §1). The lines are held in memory, so they go
 * through the memory-only channel, updated with every change of the store – never through the database.
 */
const ATTENTION_SOURCE = 'finance:import';
let published = '';
useImportLines.subscribe((state) => {
  const items = waitingLines(state.files).map((f) => {
    // The same count the line shows (it follows the ticks of "Ansehen").
    const fresh = selectedCounts(f).fresh;
    return {
      id: `finance:import:${f.hash || f.id}`,
      tone: 'accent' as const,
      icon: 'file' as const,
      // Without a count until the file is matched ("0 neue Buchungen" would be wrong).
      title: fresh > 0 ? t.finance.import.attention(fresh) : t.finance.import.waiting,
      to: '/finance?tab=transactions',
      rank: 1,
    };
  });
  // Only a real change reaches the strip (every tick in "Ansehen" changes the store).
  const key = items.map((x) => `${x.id}|${x.title}`).join('\n');
  if (key === published) return;
  published = key;
  if (items.length > 0) useLiveAttention.getState().publish(ATTENTION_SOURCE, items);
  else useLiveAttention.getState().clear(ATTENTION_SOURCE);
});
