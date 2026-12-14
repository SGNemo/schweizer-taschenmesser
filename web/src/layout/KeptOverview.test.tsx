// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { startTransition, useContext, useEffect, useState } from 'react';
import { MemoryRouter, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router';
import { describe, expect, it } from 'vitest';
import { OverviewShownContext } from '@/home/shown';
import { KeptOverview } from './KeptOverview';

const log = { mounts: 0, unmounts: 0 };
let go: (to: string) => void = () => {};

/** Stands in for the overview: reads the location (as `Link`s do), keeps state, runs an effect. */
function Overview() {
  const { pathname } = useLocation();
  const [clicks, setClicks] = useState(0);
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

// One element, as in `AppShell.tsx` (memoised there): a navigation re-renders the shell, not the overview.
const overview = <Overview />;

function Shell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    // BrowserRouter navigates in a transition
    go = (to) => startTransition(() => void navigate(to));
  }, [navigate]);
  return (
    <main>
      <Outlet />
      <KeptOverview shown={pathname === '/'}>{overview}</KeptOverview>
    </main>
  );
}

function renderShell() {
  Object.assign(log, { mounts: 0, unmounts: 0 });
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

  it('hands the hidden overview the location it was left at, and the current one once shown', () => {
    renderShell();
    act(() => go('/todos'));
    act(() => go('/calendar'));
    expect(screen.getByTestId('seen-path')).toHaveTextContent('/');
    act(() => go('/'));
    expect(screen.getByTestId('seen-path')).toHaveTextContent('/');
    act(() => go('/todos'));
    expect(screen.getByTestId('seen-path').textContent).toBe('/');
  });
});
