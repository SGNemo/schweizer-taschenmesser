// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFakeExchange } from '@/core/platform/fakeExchange';
import type { ExchangeDevice } from '@/core/platform/types';
import { tExchange } from '@/strings.exchange';
import { DeviceTile, FirstRun, KindTiles, wordOf } from '../routes/Stage';

afterEach(cleanup);

const dev = (over: Partial<ExchangeDevice> = {}): ExchangeDevice => ({
  id: 'd1',
  name: 'Pixel 7',
  lastSeen: null,
  on: true,
  paused: false,
  connected: true,
  ...over,
});

const stepOf = (n: number) => screen.getByText(tExchange.firstRun.stepOf(n)).closest('li')!;

describe('FirstRun', () => {
  it('current=2: step 1 done, step 2 „Jetzt“, children only in step 2', () => {
    render(
      <FirstRun side="pc" current={2}>
        <button>Aktion</button>
      </FirstRun>,
    );
    expect(within(stepOf(1)).getByText(tExchange.firstRun.state.done)).toBeInTheDocument();
    expect(within(stepOf(2)).getByText(tExchange.firstRun.state.now)).toBeInTheDocument();
    expect(within(stepOf(3)).getByText(tExchange.firstRun.state.next)).toBeInTheDocument();
    expect(within(stepOf(2)).getByRole('button', { name: 'Aktion' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Aktion' })).toHaveLength(1);
  });

  it('current=1: children sit in step 1', () => {
    render(
      <FirstRun side="pc" current={1}>
        <button>Aktion</button>
      </FirstRun>,
    );
    expect(within(stepOf(1)).getByRole('button', { name: 'Aktion' })).toBeInTheDocument();
  });

  it('hubOff shows the hubOff line instead of the pairing line', () => {
    render(
      <FirstRun side="pc" current={1} hubOff>
        <span />
      </FirstRun>,
    );
    expect(screen.getByText(tExchange.firstRun.pair.hubOff)).toBeInTheDocument();
    expect(screen.queryByText(tExchange.firstRun.pair.pc)).toBeNull();
  });
});

describe('wordOf', () => {
  it('maps a device to its state word', () => {
    expect(wordOf(dev({ on: false }))).toBe('off');
    expect(wordOf(dev({ paused: true }))).toBe('paused');
    expect(wordOf(dev({ connected: false }))).toBe('away');
    expect(wordOf(dev())).toBe('connected');
  });
});

describe('DeviceTile', () => {
  const word = (d: ExchangeDevice) => {
    const ex = createFakeExchange('pc');
    render(<DeviceTile ex={ex} device={d} chosen={false} />);
    return ex;
  };

  it.each([
    ['connected', dev(), 'connected'],
    ['paused', dev({ paused: true }), 'paused'],
    ['off', dev({ on: false }), 'off'],
    ['away', dev({ connected: false }), 'away'],
  ] as const)('shows the state word for %s', (_n, d, key) => {
    word(d);
    expect(screen.getByTestId('exchange-device')).toHaveTextContent(tExchange.stage.word[key]);
    cleanup();
  });

  it('„Pausieren“ calls setDevice(id, true, true)', async () => {
    const ex = word(dev());
    const spy = vi.spyOn(ex, 'setDevice');
    await userEvent.click(screen.getByRole('button', { name: tExchange.pc.pause }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith('d1', true, true));
  });
});

describe('KindTiles', () => {
  it('renders four tiles', () => {
    render(<KindTiles />);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });
});
