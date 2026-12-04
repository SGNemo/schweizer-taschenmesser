import { describe, expect, it } from 'vitest';
import { saveStatusText } from '../saveStatus';
import { tNotes } from '@/strings.notes';

describe('A09 (round 5): the save line says where the page is', () => {
  it('names the place for a normal page', () => {
    expect(saveStatusText('saved', false)).toBe(tNotes.savedWhere);
    expect(tNotes.savedWhere).toContain(tNotes.saved);
    expect(tNotes.savedWhere).toContain('Notizen → Alle Seiten');
  });
  it('the scratch pad and the saving state stay short', () => {
    expect(saveStatusText('saved', true)).toBe(tNotes.saved);
    expect(saveStatusText('saving', false)).toBe(tNotes.saving);
  });
});
