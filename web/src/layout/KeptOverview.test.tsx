// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { useContext, useEffect, useState } from 'react';
import { MemoryRouter, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';
import { OverviewShownContext } from '@/home/shown';
import { KeptOverview } from './KeptOverview';

const log = { renders: 0, mounts: 0, unmounts: 0 };
let go: (to: string) => void = () => {};

/** Stands in for the overview: reads the location (as `Link`s do), keeps state, runs an effect. */
function Overview() {
  const { pathname } = useLocation();
  const [clicks, setClicks] = useState(0);
  log.renders++;
  useEffect(() => {
    log.mounts++;
    return () => void log.unmounts++;
  }, []);
  const Heading = useContext(OverviewShownContext) ? 'h1' : 'p';
  return (
    <div data-testid="overview">
      <Heading>Übersicht</Heading>
      <button onClick={() => setClicks((n) => n + 1)}>Klicks {clicks}</button>
      <span data-testid="seen-path">{pathname}</span>
    </div>
  );
}

function Shell() {
  const { pathname } = useLocation();
  go = useNavigate();
  return (
    <main>
      <Outlet />
      <KeptOverview shown={pathname === '/'}>
        <Overview />
      </KeptOverview>
    </main>
  );
}

function renderShell() {
  Object.assign(log, { renders: 0, mounts: 0, unmounts: 0 });
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={null} />
          <Route path="todos" element={<h1>Aufgaben</h1>} />
          <Route path="calendar" element={<h1>Kalender</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('KeptOverview', () => {
  it('keeps the overview and its state while a module is open, hidden and without its effects', () => {
    renderShell();
    act(() => screen.getByRole('button', { name: 'Klicks 0' }).click());
    expect(log.mounts).toBe(1);

    act(() => go('/todos'));
    expect(screen.getByTestId('overview')).not.toBeVisible();
    expect(log.unmounts).toBe(1);

    act(() => go('/'));
    expect(screen.getByTestId('overview')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Klicks 1' })).toBeInTheDocument();
    expect(log.mounts).toBe(2);
  });

  it('leaves the only h1 in main to the module, in the commit that opens it', () => {
    renderShell();
    act(() => go('/todos'));
    expect(Array.from(document.querySelectorAll('main h1')).map((h) => h.textContent)).toEqual([
      'Aufgaben',
    ]);
    act(() => go('/'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Übersicht');
  });

  it('does not render the hidden overview on navigations between modules', () => {
    renderShell();
    act(() => go('/todos'));
    const hidden = log.renders;
    act(() => go('/calendar'));
    act(() => go('/todos'));
    expect(log.renders).toBe(hidden);
    // shown again, it reads the current location
    act(() => go('/'));
    expect(screen.getByTestId('seen-path')).toHaveTextContent('/');
  });
});
