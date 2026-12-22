// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { useTabTitle } from './useTabTitle';

function Probe() {
  useTabTitle();
  return null;
}

describe('useTabTitle', () => {
  it.each([
    ['/', 'Nemo'],
    ['/todos', 'ToDos · Nemo'],
    // Never the entry's own title: tabs and the browser's history show it.
    ['/people/some-id', 'Personen · Nemo'],
    ['/settings/backup', 'Einstellungen · Nemo'],
    ['/library', 'Modul-Bibliothek · Nemo'],
    ['/nowhere', 'Nemo'],
  ])('%s → %s', (path, title) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Probe />
      </MemoryRouter>,
    );
    expect(document.title).toBe(title);
    cleanup();
    expect(document.title).toBe('Nemo');
  });
});
