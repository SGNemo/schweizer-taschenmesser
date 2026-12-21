// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import type { WidgetToday } from '@/core/platform/types';
import { createWebPlatform } from '@/core/platform/web';
import type { MailThreadSummary } from '@/core/mail/types';
import { DEMO_ACCOUNT, saveThreads } from '../cache';
import { startMailWidget, unreadInbox, widgetMail } from '../homeWidget';

const thread = (id: string, extra: Partial<MailThreadSummary> = {}): MailThreadSummary => ({
  id,
  messageCount: 1,
  from: { name: 'Geheim Absender', email: 'secret-sender@example.org' },
  subject: `Geheimer Betreff ${id}`,
  snippet: 'Vorschau mit privatem Inhalt',
  date: 1,
  unread: true,
  labelIds: ['INBOX', 'UNREAD'],
  hasAttachment: false,
  ...extra,
});

beforeEach(async () => {
  await db.table('mail_thread').clear();
});
afterEach(() => setPlatform(undefined));

describe('mail home widget', () => {
  it('counts unread inbox conversations only; the demo box only without a real one', async () => {
    await saveThreads(DEMO_ACCOUNT, [thread('d1'), thread('d2')]);
    expect(await unreadInbox()).toBe(2);
    await saveThreads('google', [
      thread('t1'),
      thread('t2', { unread: false, labelIds: ['INBOX'] }),
      thread('t3', { labelIds: ['UNREAD'] }),
    ]);
    expect(await unreadInbox()).toBe(1);
  });

  it('the snapshot carries a count, never a sender or a subject', async () => {
    expect(widgetMail(3)).toMatchObject({ heading: 'Posteingang', footer: '3 ungelesen' });
    expect(widgetMail(0)).toMatchObject({ footer: '', empty: 'Alles gelesen' });
    await saveThreads('google', [thread('t1')]);
    const setMail = vi.fn(async (_m: WidgetToday) => undefined);
    setPlatform({
      ...createWebPlatform(),
      homeWidgets: { setToday: vi.fn(), setWeather: vi.fn(), setCalendar: vi.fn(), setMail },
    });
    const stop = startMailWidget();
    await vi.waitFor(() => expect(setMail).toHaveBeenCalled());
    const sent = JSON.stringify(setMail.mock.calls);
    expect(sent).toContain('1 ungelesen');
    expect(sent).not.toMatch(/Geheim|secret-sender|Vorschau/);
    stop();
  });

  it('without widgets (not Android) it does nothing', () => {
    setPlatform(createWebPlatform());
    expect(startMailWidget()).toBeTypeOf('function');
  });
});
