// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import EditorSurface from '../editor/EditorSurface';

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));

function Pane() {
  return (
    <>
      <input aria-label="Titel" />
      <EditorSurface
        initial="Text"
        onDirty={() => undefined}
        onBlur={() => undefined}
        width="medium"
        focusOnOpen
        onError={() => undefined}
      />
    </>
  );
}

describe('editor focus on open', () => {
  afterEach(() => (document.activeElement as HTMLElement | null)?.blur());

  it('puts the caret into the text when nothing else has the focus', async () => {
    render(<Pane />);
    await wait(300);
    expect(
      screen.getByRole('textbox', { name: 'Text der Seite' }).contains(document.activeElement),
    ).toBe(true);
  });

  // CI flake on notes.spec.ts:287: the title was typed before the editor had taken its deferred focus, the focus
  // then jumped and the rest of the title went into the text.
  it('never takes the caret out of the title field the user is already typing in', async () => {
    render(<Pane />);
    const title = screen.getByLabelText('Titel');
    title.focus();
    await wait(300);
    expect(document.activeElement).toBe(title);
  });
});
