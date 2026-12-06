// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { t } from '@/strings';
import { DEV_NOTICE_KEY, DevNotice, resetDevNotice, takeDevNotice } from './DevNotice';

describe('DevNotice (QA round 7, X1)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    resetDevNotice();
  });
  afterEach(cleanup);

  it('shows once per session, in the flow, and closes with one click', () => {
    render(<DevNotice dev />);
    expect(screen.getByTestId('dev-notice')).toHaveTextContent(t.devPreview.notice);
    expect(sessionStorage.getItem(DEV_NOTICE_KEY)).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: t.actions.close }));
    expect(screen.queryByTestId('dev-notice')).toBeNull();
  });

  it('stays closed when the shell mounts it again in the same start (cockpit, focus page)', () => {
    const first = render(<DevNotice dev />);
    fireEvent.click(screen.getByRole('button', { name: t.actions.close }));
    first.unmount();
    render(<DevNotice dev />);
    expect(screen.queryByTestId('dev-notice')).toBeNull();
  });

  it('does not come back after a reload in the same session', () => {
    sessionStorage.setItem(DEV_NOTICE_KEY, '1');
    render(<DevNotice dev />);
    expect(screen.queryByTestId('dev-notice')).toBeNull();
  });

  it('is never shown in a stable build', () => {
    render(<DevNotice dev={false} />);
    expect(screen.queryByTestId('dev-notice')).toBeNull();
    expect(sessionStorage.getItem(DEV_NOTICE_KEY)).toBeNull();
  });

  it('gives the same answer twice in one start (StrictMode) and shows it when storage is blocked', () => {
    expect(takeDevNotice(sessionStorage)).toBe(true);
    expect(takeDevNotice(sessionStorage)).toBe(true);
    resetDevNotice();
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => undefined,
    };
    expect(takeDevNotice(blocked)).toBe(true);
  });
});
