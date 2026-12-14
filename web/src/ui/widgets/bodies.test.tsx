// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import {
  FortschrittBody,
  KachelnBody,
  KennzahlBody,
  NotizBody,
  WidgetSizeContext,
  type WidgetSizeName,
} from '.';

const wrap = (size: WidgetSizeName, ui: React.ReactElement) =>
  render(
    <MemoryRouter>
      <WidgetSizeContext.Provider value={size}>{ui}</WidgetSizeContext.Provider>
    </MemoryRouter>,
  );

describe('widget bodies (identity v3.1)', () => {
  it('KennzahlBody: the context line breaks between its parts, never inside one (fix/home-polish)', () => {
    const context = 'Vermögen, davon 11.598,49 € verfügbar · Ausgaben ▲ +463,62 € zum Vormonat';
    const { container } = wrap('s', <KennzahlBody value="12.616,33 €" context={context} />);
    const line = container.querySelector('[data-body="kennzahl"] p:last-of-type')!;
    // Same text as before (screen readers, tests and "Werte ausblenden" read it unchanged) …
    expect(line.textContent).toBe(context);
    // … but each part is one unbreakable box; the dot stays with the part before it.
    const parts = Array.from(line.children).map((c) => c.textContent);
    expect(parts).toEqual([
      'Vermögen, davon 11.598,49 € verfügbar ·',
      'Ausgaben ▲ +463,62 € zum Vormonat',
    ]);
    // A line of one part is one box.
    const one = wrap('s', <KennzahlBody value="6" context="aus 2 Gruppen" />).container;
    expect(one.querySelectorAll('[data-body="kennzahl"] p:last-of-type > span')).toHaveLength(1);
  });

  it('KennzahlBody: figure, unit and context line; the sparkline only at size l', () => {
    const { container, rerender } = wrap(
      'l',
      <KennzahlBody
        value="2.418,60"
        unit="€"
        label="Kontostand"
        context="2 Konten"
        series={[1, 2, 3]}
      />,
    );
    expect(screen.getByText('Kontostand')).toBeInTheDocument();
    expect(screen.getByText('2 Konten')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
    rerender(
      <MemoryRouter>
        <WidgetSizeContext.Provider value="s">
          <KennzahlBody value="2.418,60" context="2 Konten" series={[1, 2, 3]} />
        </WidgetSizeContext.Provider>
      </MemoryRouter>,
    );
    expect(container.querySelector('svg')).toBeNull();
  });

  it('KachelnBody: a figure, a label and a state line per tile; states carry words, never colour alone', () => {
    wrap(
      'm',
      <KachelnBody
        tiles={[
          {
            key: 'a',
            value: '12',
            label: 'Abgelaufen',
            state: '3 diese Woche',
            tone: 'danger',
            to: '/x',
          },
          { key: 'b', value: '6', label: 'Frist in Sicht' },
          { key: 'c', value: '1', label: 'C' },
          { key: 'd', value: '2', label: 'D' },
          { key: 'e', value: '5', label: 'E' },
        ]}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('link', { name: /Abgelaufen/ })).toHaveAttribute('href', '/x');
    expect(screen.getByText('3 diese Woche')).toHaveAttribute('data-tone', 'danger');
  });

  it('FortschrittBody: rings or bars by prop, an overrun says so in words', () => {
    const entries = [
      { key: 'a', title: 'Lebensmittel', value: 350, max: 400, detail: '88 %' },
      { key: 'b', title: 'Freizeit', value: 130, max: 100, detail: '', overText: '30 € drüber' },
    ];
    const { container, unmount } = wrap('m', <FortschrittBody kind="rings" entries={entries} />);
    expect(container.querySelector('[data-kind="rings"]')).not.toBeNull();
    expect(screen.getAllByRole('img')).toHaveLength(2);
    expect(screen.getByText('30 € drüber')).toBeInTheDocument();
    unmount();
    const bars = wrap('m', <FortschrittBody kind="bars" entries={entries} />);
    expect(bars.container.querySelector('[data-kind="bars"]')).not.toBeNull();
    expect(screen.getAllByRole('progressbar')).toHaveLength(2);
  });

  it('FortschrittBody: a ring action stands under its ring, or under the rings when the size leaves the ring out (Ü10)', () => {
    const ring = (key: string, action?: ReactNode) => ({
      key,
      title: key,
      value: 1,
      max: 2,
      detail: '1 von 2',
      ...(action ? { action } : {}),
    });
    const act = <button type="button">+1</button>;
    const shown = wrap('s', <FortschrittBody kind="rings" entries={[ring('a', act), ring('b')]} />);
    expect(screen.getByRole('button', { name: '+1' }).closest('li')).not.toBeNull();
    shown.unmount();
    wrap('s', <FortschrittBody kind="rings" entries={[ring('a'), ring('b'), ring('c', act)]} />);
    const button = screen.getByRole('button', { name: '+1' });
    expect(button.closest('li')).toBeNull();
    // the name stands beside it, so the tap says what it counts
    expect(button.parentElement).toHaveTextContent('c');
  });

  it('FortschrittBody: a bar row without a target (max 0) keeps its words and draws no bar', () => {
    wrap(
      'm',
      <FortschrittBody
        kind="bars"
        entries={[{ key: 'a', title: 'Heute', value: 0, max: 0, detail: '770 kcal' }]}
      />,
    );
    expect(screen.getByText('770 kcal')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('NotizBody: a serif title with a mark, the first lines by size, a meta line', () => {
    wrap(
      's',
      <NotizBody
        title="Einkauf"
        lines={['Milch', 'Eier', 'Brot']}
        meta="vor 2 Std"
        mark={<i data-testid="mark" />}
      />,
    );
    expect(screen.getByText('Einkauf')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('vor 2 Std')).toBeInTheDocument();
    expect(screen.getByTestId('mark').closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
