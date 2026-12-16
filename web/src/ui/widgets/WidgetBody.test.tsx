// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { WidgetList } from '../WidgetList';
import { WidgetEmptyReport } from './emptyReport';
import { WidgetBody } from './WidgetBody';

describe('WidgetBody', () => {
  it('marks the empty state with data-empty (U39) and leaves content and loading unmarked', () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <WidgetBody loading={false} isEmpty empty="Nichts fällig">
          <p>Inhalt</p>
        </WidgetBody>
      </MemoryRouter>,
    );
    expect(screen.getByText('Nichts fällig')).toBeInTheDocument();
    expect(container.querySelector('[data-empty]')).not.toBeNull();
    rerender(
      <MemoryRouter>
        <WidgetBody loading={false} isEmpty={false} empty="Nichts fällig">
          <p>Inhalt</p>
        </WidgetBody>
      </MemoryRouter>,
    );
    expect(screen.getByText('Inhalt')).toBeInTheDocument();
    expect(container.querySelector('[data-empty]')).toBeNull();
    rerender(
      <MemoryRouter>
        <WidgetBody loading isEmpty empty="Nichts fällig">
          <p>Inhalt</p>
        </WidgetBody>
      </MemoryRouter>,
    );
    expect(container.querySelector('[data-empty]')).toBeNull();
  });

  it('reports its empty state to the container while it shows, and withdraws it (compact overview card)', () => {
    let count = 0;
    const report = () => {
      count += 1;
      return () => {
        count -= 1;
      };
    };
    const body = (loading: boolean, isEmpty: boolean): ReactNode => (
      <MemoryRouter>
        <WidgetEmptyReport.Provider value={report}>
          <WidgetBody loading={loading} isEmpty={isEmpty} empty="Nichts fällig">
            <p>Inhalt</p>
          </WidgetBody>
        </WidgetEmptyReport.Provider>
      </MemoryRouter>
    );
    const { rerender, unmount } = render(body(true, true));
    expect(count).toBe(0);
    rerender(body(false, true));
    expect(count).toBe(1);
    rerender(body(false, false));
    expect(count).toBe(0);
    rerender(body(false, true));
    expect(count).toBe(1);
    unmount();
    expect(count).toBe(0);
  });

  it('reports nothing without a container (a widget outside the overview) and from WidgetList too', () => {
    render(
      <MemoryRouter>
        <WidgetBody loading={false} isEmpty empty="Nichts fällig">
          <p>Inhalt</p>
        </WidgetBody>
      </MemoryRouter>,
    );
    expect(screen.getByText('Nichts fällig')).toBeInTheDocument();
    let count = 0;
    const report = () => {
      count += 1;
      return () => {
        count -= 1;
      };
    };
    const list = (n: number) => (
      <MemoryRouter>
        <WidgetEmptyReport.Provider value={report}>
          <WidgetList
            loading={false}
            empty="Keine Einträge"
            entries={Array.from({ length: n }, (_, i) => ({ key: String(i), title: `E${i}` }))}
            to="/x"
            linkLabel="Öffnen"
          />
        </WidgetEmptyReport.Provider>
      </MemoryRouter>
    );
    const { rerender } = render(list(0));
    expect(count).toBe(1);
    rerender(list(1));
    expect(count).toBe(0);
  });
});
