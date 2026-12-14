// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RootErrorBoundary } from './FatalErrorScreen';
import { LoadErrorBoundary } from './LoadErrorBoundary';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const loadError = () =>
  new TypeError('Failed to fetch dynamically imported module: http://localhost/assets/View-abc.js');

function Throws({ error }: { error: Error }): never {
  throw error;
}

/** React logs every caught render error; the tests expect them. */
const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);

/**
 * A lazy part whose code did not arrive (stale page after an update) is no crash: online a calm card with
 * „Neu laden“ instead of the error screen „Nemo ist auf ein Problem gestoßen“ (nemo-scribble 2026-12-13, C part 2).
 */
describe('LoadErrorBoundary', () => {
  it('online: the calm card with the stale-part line and „Neu laden“, no error screen', () => {
    quiet();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    render(
      <RootErrorBoundary>
        <LoadErrorBoundary>
          <Throws error={loadError()} />
        </LoadErrorBoundary>
      </RootErrorBoundary>,
    );
    const card = screen.getByTestId('page-loading-card');
    expect(card).toHaveTextContent('Ein Teil der App konnte nicht geladen werden.');
    expect(screen.getByRole('button', { name: 'Neu laden' })).toBeInTheDocument();
    expect(screen.queryByTestId('fatal-error')).toBeNull();
  });

  it('offline in the browser: says it needs the network once, no button', () => {
    quiet();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(
      <LoadErrorBoundary>
        <Throws error={loadError()} />
      </LoadErrorBoundary>,
    );
    expect(screen.getByTestId('page-loading-card')).toHaveTextContent(
      'Sobald du wieder online bist',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a real error goes on to the app boundary and its error screen', () => {
    quiet();
    render(
      <RootErrorBoundary>
        <LoadErrorBoundary>
          <Throws error={new Error('boom')} />
        </LoadErrorBoundary>
      </RootErrorBoundary>,
    );
    expect(screen.getByTestId('fatal-error')).toBeInTheDocument();
    expect(screen.queryByTestId('page-loading-card')).toBeNull();
  });
});

describe('RootErrorBoundary', () => {
  it('a load error that reaches the app boundary gets the calm card, not the error screen', () => {
    quiet();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    render(
      <RootErrorBoundary>
        <Throws error={loadError()} />
      </RootErrorBoundary>,
    );
    expect(screen.getByTestId('page-loading-card')).toHaveTextContent(
      'Ein Teil der App konnte nicht geladen werden.',
    );
    expect(screen.queryByTestId('fatal-error')).toBeNull();
  });
});
