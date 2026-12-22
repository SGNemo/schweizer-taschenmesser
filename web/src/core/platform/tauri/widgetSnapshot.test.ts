// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll } from '@/core/ai/testing';
import type { WidgetToday } from '@/core/platform/types';
import { setNow } from '@/core/time/now';
import { saveCapture } from '@/quickCapture/targets';
import type { TrayLine } from './traySnapshot';
import {
  refreshWidgetSnapshot,
  startWidgetSnapshot,
  WIDGET_LINES,
  widgetToday,
} from './widgetSnapshot';

const DAY = '2026-09-30';
const AT = new Date(2026, 8, 30, 8, 5);
const line = (label: string): TrayLine => ({ label, route: '/calendar' });
const five = ['Arzt', 'Steuer', '12:00 · Mittag', '15:00 · Zahnarzt', '18:00 · Sport'].map(line);

beforeEach(async () => {
  setNow(() => AT.getTime());
  await clearAll();
});

describe('widgetToday', () => {
  it('shows four lines, counts the rest and stamps the time', () => {
    const out = widgetToday(five, true, AT);
    expect(out.heading).toBe('Heute');
    expect(out.lines).toEqual(five.slice(0, WIDGET_LINES).map((l) => l.label));
    expect(out.footer).toBe('+ 1 weitere');
    expect(out.stamp).toBe('Stand Mi. 08:05');
  });

  it('no footer when everything fits', () => {
    expect(widgetToday(five.slice(0, 2), true, AT).footer).toBe('');
  });

  it('titles off: no title crosses, only the count', () => {
    const out = widgetToday(five, false, AT);
    expect(out.lines).toEqual([]);
    expect(out.footer).toBe('5 Einträge heute');
    expect(JSON.stringify(out)).not.toMatch(/Arzt|Steuer|Zahnarzt/);
    expect(widgetToday(five.slice(0, 1), false, AT).footer).toBe('1 Eintrag heute');
  });

  it('an empty day: no lines, no footer, the empty line is there', () => {
    const out = widgetToday([], false, AT);
    expect(out).toMatchObject({ lines: [], footer: '', empty: 'Für heute steht nichts mehr an' });
  });
});

describe('startWidgetSnapshot', () => {
  it('sends today from the database, honours the switch, and stops', async () => {
    await saveCapture('event', { title: 'Zahnarzt', date: DAY, time: '15:00' });
    await saveCapture('todo', { title: 'Strom 54,30 € zahlen', date: DAY });
    const setToday = vi.fn(async (_t: WidgetToday) => undefined);
    let titles = true;
    const stop = startWidgetSnapshot(
      { setToday, setWeather: vi.fn(), setCalendar: vi.fn(), setMail: vi.fn() },
      () => titles,
    );
    await vi.waitFor(() => expect(setToday).toHaveBeenCalled());
    // the tray's selection: no amount in a title
    expect(setToday.mock.calls[0]![0].lines).toEqual(['Strom zahlen', '15:00 · Zahnarzt']);
    titles = false;
    refreshWidgetSnapshot();
    await vi.waitFor(() =>
      expect(setToday.mock.calls.at(-1)![0]).toMatchObject({
        lines: [],
        footer: '2 Einträge heute',
      }),
    );
    stop();
    const calls = setToday.mock.calls.length;
    refreshWidgetSnapshot();
    await new Promise((r) => setTimeout(r, 20));
    expect(setToday.mock.calls.length).toBe(calls);
  });

  it('a failing send is ignored', async () => {
    const setToday = vi.fn(async () => {
      throw new Error('no plugin');
    });
    const stop = startWidgetSnapshot(
      { setToday, setWeather: vi.fn(), setCalendar: vi.fn(), setMail: vi.fn() },
      () => true,
    );
    await vi.waitFor(() => expect(setToday).toHaveBeenCalled());
    stop();
  });
});
