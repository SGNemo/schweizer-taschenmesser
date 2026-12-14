import { ICS_NOTE_LIMIT, parseIcs, type IcsEvent } from '@/core/io/ics';
import {
  ConnectorError,
  type CalendarSyncRequest,
  type CalendarSyncResult,
  type ConnectorContext,
  type ExternalEvent,
} from '@/core/connectors/types';
import { loadSubscriptions } from './subscriptions';

/** Tiny stable hash (djb2) of a text, base 36. */
function djb2(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Hash of the fields that matter; equal hash = unchanged event. */
export function contentTag(e: Omit<ExternalEvent, 'etag' | 'extId' | 'kind'>): string {
  return djb2(
    JSON.stringify([
      e.title,
      e.allDay,
      e.startDate,
      e.startTime,
      e.endDate,
      e.endTime,
      e.location,
      e.note,
      e.recurrence,
      e.exdates,
    ]),
  );
}

/**
 * Ids for one feed. An event's UID where it has one; otherwise a key from its start and title,
 * numbered only among identical ones: other events coming, going or moving in the file never
 * change it, so the event is not deleted and recreated on every sync (X13).
 */
export function feedIds(events: IcsEvent[]): string[] {
  const seen = new Map<string, number>();
  return events.map((e) => {
    if (e.uid) return e.uid;
    const key = `nouid-${djb2(`${e.startDate}|${e.startTime ?? ''}|${e.title}`)}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n === 1 ? key : `${key}-${n}`;
  });
}

export function toExternal(e: IcsEvent, extId: string): ExternalEvent {
  const base = {
    title: e.title,
    allDay: e.allDay,
    startDate: e.startDate,
    startTime: e.startTime,
    endDate: e.endDate && e.endDate !== e.startDate ? e.endDate : undefined,
    endTime: e.endTime,
    location: e.location,
    note: e.note ? e.note.slice(0, ICS_NOTE_LIMIT) : undefined,
    recurrence: e.recurrence,
    exdates: e.recurrence && e.exdates?.length ? e.exdates : undefined,
  };
  return {
    ...base,
    extId,
    etag: contentTag(base),
    kind: 'event',
  };
}

/** Fetches one subscription and returns its events within the window (recurring ones always). */
export async function syncIcs(
  ctx: ConnectorContext,
  req: CalendarSyncRequest,
): Promise<CalendarSyncResult> {
  const subscription = (await loadSubscriptions(ctx)).find((s) => s.id === req.calendarId);
  if (!subscription) throw new ConnectorError('not-configured');
  let res: Response;
  try {
    res = await ctx.fetchPublic(subscription.url, { headers: { accept: 'text/calendar, */*' } });
  } catch (e) {
    if (e instanceof ConnectorError) throw e;
    throw new ConnectorError('network', ctx.redact(String(e)));
  }
  if (res.status === 429)
    throw new ConnectorError(
      'rate-limited',
      'rate-limited',
      Number(res.headers.get('retry-after')) || undefined,
    );
  if (!res.ok)
    throw new ConnectorError(res.status >= 500 ? 'network' : 'bad-response', `http ${res.status}`);
  const text = await res.text();
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new ConnectorError('bad-response', 'not a calendar');

  const parsed = parseIcs(text).events;
  const ids = feedIds(parsed);
  const events = parsed
    .map((e, i) => ({ e, id: ids[i]! }))
    .filter(
      ({ e }) => e.recurrence || ((e.endDate ?? e.startDate) >= req.from && e.startDate <= req.to),
    )
    .map(({ e, id }) => toExternal(e, id));
  return { events, removedIds: [], full: true };
}
