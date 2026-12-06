// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportStartKey, resetStartKeys } from '@/core/keyboard/hotkeyStart';
import { t } from '@/strings';
import { HotkeyField } from './QuickCaptureSection';

function Field({ apply }: { apply: (a: string) => Promise<null> }) {
  const [value, setValue] = useState('Ctrl+Shift+S');
  return <HotkeyField value={value} apply={apply} save={setValue} testId="k" startKey="snip" />;
}

describe('HotkeyField start notice', () => {
  afterEach(() => {
    cleanup();
    resetStartKeys();
  });

  it('says once in the field that the stored key is taken, and drops it once the key changes', async () => {
    const apply = vi.fn(async () => null);
    render(<Field apply={apply} />);
    expect(screen.queryByTestId('k-start-issue')).toBeNull();
    act(() => reportStartKey('snip', 'Ctrl+Shift+S', 'taken'));
    expect(screen.getByTestId('k-start-issue').textContent).toContain('anderen Programm belegt');
    expect(screen.getByTestId('k-start-issue').textContent).toContain('Strg');
    await userEvent.click(
      screen.getByRole('button', { name: t.quickCapture.settings.hotkeyClear }),
    );
    expect(apply).toHaveBeenCalledWith('');
    expect(screen.queryByTestId('k-start-issue')).toBeNull();
  });

  it('drops the line when the same key is recorded again and now works', async () => {
    const apply = vi.fn(async () => null);
    render(<Field apply={apply} />);
    act(() => reportStartKey('snip', 'Ctrl+Shift+S', 'taken'));
    await userEvent.click(screen.getByTestId('k'));
    await userEvent.keyboard('{Control>}{Shift>}S{/Shift}{/Control}');
    expect(apply).toHaveBeenCalledWith('Ctrl+Shift+S');
    expect(screen.queryByTestId('k-start-issue')).toBeNull();
  });

  it('names a refusal other than "taken" without blaming another program', () => {
    render(<Field apply={async () => null} />);
    act(() => reportStartKey('snip', 'Ctrl+Shift+S', 'failed'));
    const text = screen.getByTestId('k-start-issue').textContent ?? '';
    expect(text).toContain('nicht eingerichtet');
    expect(text).not.toContain('anderen Programm');
  });
});
