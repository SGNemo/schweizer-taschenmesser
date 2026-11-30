// @vitest-environment jsdom
/**
 * The way back into the plan (planner day room 4, CONCEPT-LINKS L6): `from` and `day` are untrusted input; only `plan`
 * and a valid date name a route, the page reads them once, removes them and writes nothing.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { returnRoute, useBackToPlan, withReturn } from './returnTo';

describe('returnRoute (`?from=` and `?day=`, untrusted)', () => {
  it('names the planner for `plan`, that day’s room with a valid day', () => {
    expect(returnRoute('plan')).toBe('/planner');
    expect(returnRoute('plan', '2026-11-30')).toBe('/planner?day=2026-11-30');
  });

  it('a day that is no date is dropped, never passed on', () => {
    for (const day of [
      '30.11.2026',
      '2026-13-45',
      '2026-02-31',
      '2026-11-30&x=1',
      '../x',
      '',
      null,
    ])
      expect(returnRoute('plan', day)).toBe('/planner');
  });

  it('anything off the allow-list means „stay“: never a route of its own', () => {
    for (const value of [
      null,
      undefined,
      '',
      'PLAN',
      ' plan',
      'plan&x=1',
      '/planner',
      '//evil.example',
      'https://evil.example',
      'javascript:alert(1)',
      '__proto__',
      'constructor',
      'toString',
      'hasOwnProperty',
    ])
      expect(returnRoute(value, '2026-11-30')).toBeUndefined();
  });
});

describe('withReturn („Ganz öffnen“)', () => {
  const rows: [string, string | null, string][] = [
    ['/todos?open=t1', '2026-11-30', '/todos?open=t1&from=plan&day=2026-11-30'],
    ['/todos?open=t1', null, '/todos?open=t1&from=plan'],
    ['/fitness', '2026-11-30', '/fitness?from=plan&day=2026-11-30'],
    ['/bookmarks?open=b1#top', '2026-11-30', '/bookmarks?open=b1&from=plan&day=2026-11-30#top'],
    ['/x?day=evil', 'nope', '/x?from=plan'],
  ];
  it.each(rows)('%s + %s', (to, day, want) => expect(withReturn(to, day)).toBe(want));

  it('a route that is not the app’s own gets nothing', () => {
    for (const to of [
      '//evil.example/x',
      'https://evil.example',
      'mailto:a@b.c',
      '/planner?item=planner:pile-mail',
    ])
      expect(withReturn(to, '2026-11-30')).toBe(to);
  });
});

function Page() {
  const { back, toPlan } = useBackToPlan();
  const loc = useLocation();
  const [, setParams] = useSearchParams();
  return (
    <>
      <p data-testid="where">{loc.pathname + loc.search}</p>
      {/* What `useOpenParam` does once the record is loaded: `open` leaves the URL. */}
      <button
        type="button"
        onClick={() =>
          setParams(
            (p) => {
              const next = new URLSearchParams(p);
              next.delete('open');
              return next;
            },
            { replace: true },
          )
        }
      >
        opened
      </button>
      <button type="button" onClick={back}>
        {toPlan ? 'to plan' : 'close'}
      </button>
    </>
  );
}
const draw = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="*" element={<Page />} />
      </Routes>
    </MemoryRouter>,
  );

describe('useBackToPlan (a module page)', () => {
  it('reads once, removes `from` and its `day`, writes nothing; the first close returns to that day, the next stays', async () => {
    const before = await Promise.all(db.tables.map((t) => t.count()));
    draw('/todos?open=t1&from=plan&day=2026-11-30&view=all');
    // `from` waits until the page consumed `open` (its write would bring `from` back otherwise), then leaves.
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/todos?open=t1&from=plan&day=2026-11-30&view=all',
    );
    fireEvent.click(screen.getByRole('button', { name: 'opened' }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/todos\?view=all$/);
    // While armed the control names the plan.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'to plan' }));
    });
    expect(screen.getByTestId('where')).toHaveTextContent('/planner?day=2026-11-30');
    expect(await Promise.all(db.tables.map((t) => t.count()))).toEqual(before);
  });

  it('opened without a thing (`/fitness?from=plan…`, no `open`): nothing to return from – a later close stays', () => {
    draw('/fitness?from=plan&day=2026-11-30');
    expect(screen.getByTestId('where')).toHaveTextContent('/fitness');
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/fitness$/);
  });

  it('without `from` a `day` of the page is its own: untouched, and closing stays', () => {
    draw('/calendar?day=2026-12-01');
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/calendar?day=2026-12-01');
  });

  it('a foreign `from` leaves the URL and changes nothing else', () => {
    draw('/todos?from=https://evil.example&day=2026-11-30');
    expect(screen.getByTestId('where')).toHaveTextContent('/todos?day=2026-11-30');
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/todos?day=2026-11-30');
  });
});
