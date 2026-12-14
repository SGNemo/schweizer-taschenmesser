import { invoke } from '@tauri-apps/api/core';
import type { BankFolderService } from '../types';

/**
 * Bridge to `src-tauri/src/bank_folder.rs` (finance, package 4b; desktop only). No call takes a
 * path: Rust opens the folder dialog and keeps the folder itself.
 */
export function createBankFolder(supported: boolean): BankFolderService | undefined {
  if (!supported) return undefined;
  return {
    supported: true,
    choose: () => invoke<'set' | 'refused' | 'cancelled'>('bank_folder_choose'),
    forget: () => invoke<void>('bank_folder_forget'),
    list: () => invoke('bank_folder_list'),
    async read(name) {
      const raw = await invoke<ArrayBuffer | number[]>('bank_folder_read', { name });
      return raw instanceof ArrayBuffer ? new Uint8Array(raw) : Uint8Array.from(raw);
    },
  };
}
