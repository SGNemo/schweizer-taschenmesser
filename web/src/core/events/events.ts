import type { EntityRef, LegacyLink } from '@/core/entitylinks/types';

/**
 * Central catalogue of cross-module events. Adding an event here is the
 * "defined interface" through which modules communicate.
 */
export type DataPolicy = 'keep' | 'delete';

export interface EventMap {
  /**
   * The app lock closed the app (Einstellungen → Sicherheit → App-Sperre; idle, background, "Jetzt sperren" or
   * another window). The vault locks too, so passing the app's PIN never opens a vault that needs its master
   * password. No payload.
   */
  'app.locked': Record<string, never>;
  /**
   * „Verschieben …“ of an appointment in the planner (QA 7 P28): the calendar lays its own single event from `from` to
   * `to` (a multi-day event keeps its length; the times stay). Nothing happens when the event no longer starts on
   * `from`, repeats, or is gone. The undo is the same request back (`from` and `to` swapped).
   */
  'calendar.moveRequested': { eventId: string; from: string; to: string };
  /** An invoice was marked as paid (or a paid invoice was edited). Finance books an expense. */
  'invoice.paid': {
    invoiceId: string;
    payee: string;
    /** What was still open when the invoice was paid (the whole amount without part payments; 0 when part payments covered it). */
    amountMinor: number;
    /** 'YYYY-MM-DD' */
    paidAt: string;
    note?: string;
    /** ISO 4217 code; none means euro. */
    currency?: string;
    /** Set: a booking already pays it (finance's import, via `invoice.settleRequested`); finance books nothing more. */
    bookedBy?: string;
  };
  /**
   * Finance's import found the payment of an open invoice: the invoices module marks it paid and emits `invoice.paid`
   * with `bookedBy` = `bookingId`. `undo: true` reopens it (import undone); other bookings stay untouched.
   */
  'invoice.settleRequested': {
    invoiceId: string;
    /** 'YYYY-MM-DD' */
    date: string;
    bookingId: string;
    undo?: boolean;
  };
  /**
   * Budgets books a goal deposit as a transfer in finance (idempotent by `id`, the deposit id; both halves derive from
   * it). `undo: true` removes the two bookings of this id (deposit undone).
   */
  'transfer.requested': {
    id: string;
    fromAccountId: string;
    toAccountId: string;
    amountMinor: number;
    /** 'YYYY-MM-DD' */
    date: string;
    note?: string;
    undo?: boolean;
  };
  /** A paid invoice was reopened. Finance removes the expense it booked. */
  'invoice.unpaid': { invoiceId: string };
  /** A part of an invoice was paid. Finance books an expense `inv-<invoiceId>-<paymentId>`; `invoice.paid` then carries only the rest. */
  'invoice.payment': {
    invoiceId: string;
    paymentId: string;
    payee: string;
    amountMinor: number;
    /** 'YYYY-MM-DD' */
    date: string;
    note?: string;
    /** ISO 4217 code; none means euro. */
    currency?: string;
  };
  /** A part payment was removed again. Finance removes the expense it booked for it. */
  'invoice.paymentRemoved': { invoiceId: string; paymentId: string };
  /** Something wants to be remembered (a news article, a shared link). The bookmarks module stores it. */
  'bookmark.requested': {
    title: string;
    /** Optional since finance's "Geht das?" (an item without a link is stored by title, kind "Kaufen"). */
    url?: string;
    note?: string;
    /** What it is (the bookmarks module ignores a value it does not know); none means "read later". */
    kind?: 'link' | 'read' | 'watch' | 'book' | 'place' | 'buy' | 'try' | 'idea' | 'other';
    tags?: string[];
    /** Price in cents ("Geht das?"). */
    priceCents?: number;
    /** End of the thinking time, 'YYYY-MM-DD'. */
    thinkUntil?: string;
  };
  /**
   * A file that arrived (Downloads' „Zu Unterlagen …“, L1b) should become a document. The documents module keeps it in
   * memory only and opens its „Unterlage eintragen“ dialog prefilled at `/vault?incoming=1`; nothing is stored before
   * that dialog's button, and the file is dropped on „Abbrechen“, on leaving the page, when the app locks and after 30 s
   * if the page never opens. `reply`: `ok` (held, the asker navigates), `too-large` (over the documents' limit). No
   * reply while the documents module is off or the app is locked.
   */
  'document.requested': { title: string; file: File; reply: (outcome: 'ok' | 'too-large') => void };
  /** Something is running low (pantry). The shopping list adds the item, or a quantity to the open one. */
  'shopping.requested': {
    name: string;
    quantity?: string;
    /** The thing that asked (the pantry entry), so the list item can link back. No handler reads it yet: planner hub S3. */
    ref?: EntityRef;
  };
  /**
   * Something was bought (shopping list). The pantry adds the amount to the item of that name or creates it, then
   * calls `ack` once it is stored. The list clears only acknowledged entries: without an ack (pantry off, a failed
   * write) the entry stays on the list.
   */
  'pantry.restock': { name: string; quantity?: string; ack: () => void };
  /**
   * The shopping list asks what the pantry needs ("Aus Vorräten auffüllen"). The pantry answers once with the names
   * of stock that is used up, at its minimum, expired or expiring soon; nothing is written by the pantry. No answer
   * while the pantry is off.
   */
  'pantry.needsRequested': {
    answer: (needs: { name: string; reason: 'empty' | 'low' | 'expired' | 'soon' }[]) => void;
  };
  /** A saved link could be a gift idea (bookmarks). The people module keeps it until the reader picks a person. */
  'gift.requested': { title: string; url?: string; priceCents?: number };
  /**
   * A checklist should become a routine (Listen: „Als Routine übernehmen“). The routines module adds it with these
   * steps, every week from today, unless a routine of that name exists; the list itself stays as it is.
   */
  'routine.requested': { name: string; steps: string[] };
  /**
   * A weekly goal should exist and stand in the plan (the planner's „Plan einfügen“: „McFit 3× pro Woche“). The habits
   * module adds a yes/no goal of that name, `weeklyTimes` a week, shown in the plan; a goal of that name (ignoring case,
   * not archived) gets this count and is shown in the plan instead of a second one. Nothing happens while the habits
   * module is off. Only the name and the count travel.
   */
  'habit.requested': { name: string; weeklyTimes: number };
  /** Something becomes a to-do (a checklist item in a note). The todos module adds it to the inbox. */
  'todo.requested': {
    title: string;
    note?: string;
    dueDate?: string;
    /** Where the to-do came from (a note, a mail, an invoice, an event): only the id and the title. */
    link?: LegacyLink;
  };
  /**
   * Close one open to-do (the mail row „Beantwortet? · Erledigt“, use case „Wochenende retten“ F5): the todos
   * module ticks it off the way a tap in the list does (`setDone`, next instance of a repeating one). Only the
   * id travels; a missing, deleted or done to-do is left alone. The asker wraps the emit in `undoable` for its
   * „Rückgängig“ (the handler's writes happen inside the awaited emit). Never sent without a tap.
   */
  'todo.doneRequested': { id: string };
  /**
   * Something should go into the plan (a note: „In den Plan“). The planner adds a to-do through the
   * quick-capture target (with the link) plus its planner item, plans it and says on which day it landed.
   * Nothing happens while the planner is off.
   */
  'plan.requested': {
    title: string;
    /** Whole minutes the thing takes. */
    durationMin?: number;
    /** 0 none … 3 high, as in ToDos. */
    priority?: 0 | 1 | 2 | 3;
    /** 'YYYY-MM-DD'; `hard` = must be done by then (a deadline the planner keeps). */
    due?: { date: string; hard: boolean };
    /** Where it came from: only the id and the title. */
    link?: LegacyLink;
    /**
     * The thing is a plan item itself (an invoice, a list): the planner places `<module>:<id>` and creates no ToDo
     * (CONCEPT-SOURCES §3.3); its item row is the request (`planner/actions/requested.ts placeRequested`).
     */
    ref?: EntityRef;
    /**
     * Several plan items at once („In den Plan …“ of a selection in ToDos): each is placed like `ref`, all in one undoable
     * action with one toast; `title`, `due` and `link` are ignored then. Takes precedence over `ref`.
     */
    refs?: EntityRef[];
    /**
     * With `refs` only, the day asked for (today or later): 'YYYY-MM-DD' lays the things there (also when one already
     * lies elsewhere – the person named it), `null` leaves them without a day („Noch ohne Tag“, a day one had is taken
     * off). Missing = today.
     */
    day?: string | null;
  };
  /**
   * „Nicht mehr planen“ on a thing asked in by `ref` (a list): the planner excludes its item row `<module>:<id>`, as
   * its own „Nicht planen“ does, as one undoable action. Nothing happens while the planner is off.
   */
  'plan.unrequested': { title: string; ref: EntityRef };
  /**
   * „Tag abschließen“ on the ToDo widget while the planner is on (use case „Wochenende retten“, F3): the planner
   * answers by opening its preview of „Rest verteilen“ through `open` (the asker's navigation; the planner names its
   * own page). Nothing moves before the user takes the preview. Nothing happens while the planner is off.
   */
  'plan.restRequested': { open: (path: string) => void };
  /** Something starts the clock (a calendar event: "Zeit erfassen"). Time tracking starts a session without a project, titled as a note. */
  'timetrack.start.requested': {
    title: string;
    /** The thing the time is for, as `<module>:<id>`; time tracking keeps it on the session (anything else is dropped). */
    sourceRef?: string;
  };
  /**
   * A module reports something to the automation engine (`core/automation`): a domain event such as
   * `mail.invoiceReceived`. Nothing happens unless a rule listens. Keep `data` to what rules need.
   */
  'automation.event': {
    type: string;
    moduleId?: string;
    /** Stable per occurrence: a rule runs at most once for the same key. */
    key: string;
    data: Record<string, unknown>;
    /** Short text for the rule log; leave out for anything private (mail). */
    title?: string;
  };
  /**
   * Device exchange (package 3, `core/exchange/send.ts`): a module asks to send a text or a link to a paired
   * device. Only the `exchange` module listens; it lays an outgoing card and sends it, then answers through
   * `reply`. `peer` is one of the targets it published (none: the only one). Never from `accounts`.
   */
  'exchange.sendRequested': {
    /** A plain `http(s)` address goes as a link card, anything else as text (the module decides, `kindOf`). */
    body: string;
    peer?: string;
    reply: (outcome: 'queued' | 'too-long' | 'failed') => void;
  };
  /**
   * The built-in browser hands over a page's download after the user's click on „Herunterladen“ in its offer bar
   * (L1, CONCEPT ui-ideas-2026-12 Q3). Only `downloads` listens: it loads the plain `http(s)` address into the default
   * folder (the shell checks folder and scheme again). In-process only – no address or deep link can raise it.
   */
  'downloads.addRequested': {
    url: string;
    reply: (outcome: 'started' | 'failed') => void;
  };
  'module.enabled': { moduleId: string };
  /**
   * A module is about to be switched off: emitted and awaited before the state is written and before
   * any data is wiped (delete policy), so a module can hand foreign records back (the planner restores
   * the ToDos' own dates). A throwing handler never stops the switch-off.
   */
  'module.disabling': { moduleId: string; policy: DataPolicy };
  'module.disabled': { moduleId: string; policy: DataPolicy };
  /**
   * A reminder with `ownAnswer` was answered (in-app card or notification centre). `key` is the reminder's own key
   * (no repeat suffix). „Erledigt“: the source ticks the thing; „Später“: the source moves the thing's time to
   * `until` (epoch ms) – no snooze entry is written for it. Emitted after the answer was acknowledged.
   */
  'reminder.answered':
    { key: string; answer: 'done' } | { key: string; answer: 'later'; until: number };
}
