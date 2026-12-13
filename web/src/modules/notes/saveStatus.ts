import { tNotes } from '@/strings.notes';

export type SaveStatus = 'saved' | 'saving' | 'failed' | 'kept' | 'empty';

/**
 * The status line under a page (A09, round 5): saving is automatic, so the line says where the page
 * is once saved. The scratch pad is not in the page list, so it only says "Gespeichert". A failed
 * write, an emptied page (never stored empty) and a new page cleared before it was stored say so instead of
 * „Gespeichert“.
 */
export function saveStatusText(status: SaveStatus, scratch: boolean): string {
  if (status === 'saving') return tNotes.saving;
  if (status === 'failed') return tNotes.saveFailed;
  if (status === 'kept') return tNotes.emptyKept;
  if (status === 'empty') return tNotes.emptyNew;
  return scratch ? tNotes.saved : tNotes.savedWhere;
}
