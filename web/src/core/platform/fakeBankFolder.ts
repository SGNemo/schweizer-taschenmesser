/**
 * E2E stand-in for the watched bank folder (only wired in `--mode e2e` desktop builds): no file
 * system. The spec puts files into `window.__tmBankFolder.files` (name → text); "Ordner wählen"
 * answers `window.__tmBankFolder.answer` (default `set`).
 */
import type { BankFolderFile, BankFolderService } from './types';

interface FakeState {
  answer?: 'set' | 'refused' | 'cancelled';
  chosen?: boolean;
  files: Record<string, { text: string; modified: number }>;
}
type Win = { __tmBankFolder?: FakeState };

const state = (): FakeState => {
  const w = window as unknown as Win;
  w.__tmBankFolder ??= { files: {} };
  return w.__tmBankFolder;
};

export function createFakeBankFolder(): BankFolderService {
  return {
    supported: true,
    async choose() {
      const answer = state().answer ?? 'set';
      if (answer === 'set') state().chosen = true;
      return answer;
    },
    async forget() {
      state().chosen = false;
    },
    async list() {
      const s = state();
      if (!s.chosen) return null;
      const files: BankFolderFile[] = Object.entries(s.files).map(([name, f]) => ({
        name,
        size: new TextEncoder().encode(f.text).length,
        modified: f.modified,
      }));
      return { folder: 'C:\\Beispiel\\Bank-Exporte', gone: false, files };
    },
    async read(name) {
      const f = state().files[name];
      // Rust rejects with the plain word.
      if (!f) throw 'notAllowed';
      return new TextEncoder().encode(f.text);
    },
  };
}
