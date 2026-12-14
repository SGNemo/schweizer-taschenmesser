// @vitest-environment jsdom
/** Living scenes, package 7: birds on the wire for today's appointments (modules/extras.md, handoff/07-extras.md). */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { PictureKindContext, type PictureKind } from '@/ui/scene';
import { resetPictureVars } from '@/ui/scene/usePictureVars';
import { wireVars } from '../picture';
import { eventRepo } from '../repo';
import TodayWidget from '../widgets/TodayWidget';

const DAY = '2026-10-02';
const at = (time?: string, o: Partial<Parameters<typeof wireVars>[0][number]> = {}) => ({
  source: 'calendar',
  kind: 'event',
  date: DAY,
  time,
  allDay: time === undefined,
  ...o,
});

describe('wireVars – one row of the module page each', () => {
  it.each([
    ['a day without appointments: the empty wire', [], '10:00', [0, 0]],
    ['two to come, one over', [at('08:00'), at('13:00'), at('15:30')], '10:00', [2, 1]],
    ['one running now sits', [at('09:30', { endTime: '10:30' })], '10:00', [1, 0]],
    [
      'one that runs on into tomorrow sits all day',
      [at('22:00', { endTime: '08:00', endDate: '2026-10-03' })],
      '23:30',
      [1, 0],
    ],
    ['it flies once its end has passed', [at('09:30', { endTime: '10:30' })], '10:31', [0, 1]],
    ['without an end it sits through its minute', [at('10:00')], '10:00', [1, 0]],
    [
      'more than eight to come, more than three over',
      [...Array(10)].map((_, i) => at(`1${i}:00`)),
      '12:30',
      [7, 3],
    ],
    [
      'at most eight sit',
      [...Array(11)].map((_, i) => at(`${String(i + 10).padStart(2, '0')}:00`)),
      '09:00',
      [8, 0],
    ],
    [
      'whole-day entries, reminders, done ones, other modules and other days do not count',
      [
        at(undefined),
        at('11:00', { kind: 'reminder' }),
        at('11:00', { done: true }),
        at('11:00', { source: 'todos', kind: 'task' }),
        at('11:00', { date: '2026-10-03' }),
      ],
      '10:00',
      [0, 0],
    ],
    [
      'an outside calendar is an appointment too',
      [at('11:00', { kind: 'external' })],
      '10:00',
      [1, 0],
    ],
  ] as const)('%s', (_, items, hhmm, [sitting, flown]) => {
    expect(wireVars(items, DAY, hhmm)).toEqual({ sitting, flown });
  });
  it('carries no string: no title, no time', () => {
    const v = wireVars([at('11:00', { title: 'Zahnarzt' } as never)], DAY, '10:00');
    expect(Object.values(v).every((x) => typeof x === 'number')).toBe(true);
  });
});

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}
const card = (kind: PictureKind) => (
  <MemoryRouter>
    <PictureKindContext.Provider value={kind}>
      <TodayWidget />
    </PictureKindContext.Provider>
  </MemoryRouter>
);

describe('the today widget with its wire', () => {
  beforeEach(async () => {
    setNow(() => new Date(2026, 9, 2, 10, 0).getTime());
    await db.table('calendar_event').clear();
    resetPictureVars();
    vi.stubGlobal('ResizeObserver', RO);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 336,
      height: 269,
      top: 0,
      left: 0,
      right: 336,
      bottom: 269,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    useUiStore.getState().setPictures('playful');
    useUiStore.getState().setPictureShown('calendar', true);
    await eventRepo.create({ title: 'Friseur', allDay: false, startDate: DAY, startTime: '13:00' });
    await eventRepo.create({ title: 'Vorbei', allDay: false, startDate: DAY, startTime: '08:00' });
  });
  afterEach(() => {
    cleanup();
    setNow();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('seats a bird for the one to come and lets the one over fly, titles stay text', async () => {
    render(card('scene'));
    const pic = await screen.findByTestId('card-picture');
    expect(pic).toHaveAttribute('data-spot', 'wire');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="bird"]')).toHaveLength(1));
    expect(pic.querySelectorAll('[data-part="bird-flying"]')).toHaveLength(1);
    expect(pic.querySelector('[data-new]')).toBeNull();
    expect(await screen.findByText(/Friseur/)).toBeInTheDocument();
    expect(pic.innerHTML).not.toContain('Friseur');
  });

  it('"Aufgeräumt" renders the card as before the package', async () => {
    const before = render(card('none'));
    await screen.findByText(/Friseur/);
    const plain = before.container.innerHTML;
    before.unmount();
    useUiStore.getState().setPictures('tidy');
    const r = render(card('scene'));
    await screen.findByText(/Friseur/);
    expect(r.container.querySelector('[data-card-picture]')).toBeNull();
    expect(r.container.innerHTML).toBe(plain);
  });
});
