/**
 * The send window. A mail the user confirmed does not leave at once: it waits `SEND_WINDOW_MS` here, with
 * "Zurückziehen" and "Jetzt senden" in `PendingSendBar`. Withdrawing sends nothing and hands the text back
 * to the compose window. Closing the app during the wait sends nothing; the text is kept (`pendingStore.ts`) and the
 * next start shows it again (`restorePendingSends`), to be sent, edited or discarded by the person.
 */
import { create } from 'zustand';
import { randomId } from '@/core/db/util';
import { listMailAccounts } from '@/core/mail/accounts';
import { mailDeleteDraft, mailSend, hasFeature } from '@/core/mail/service';
import { ConnectorError } from '@/core/connectors/types';
import type { MailAccountRef, MailErrorCode } from '@/core/mail/types';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { toOutgoing, type ComposeState } from './composeState';
import { dropPending, keepPending, markSending, takeLeftovers } from './pendingStore';
import { tMail } from '@/strings.mail';

export const SEND_WINDOW_MS = 10_000;

export interface PendingSend {
  id: number;
  /** Its name in the device's list of kept mails. */
  key: string;
  account: MailAccountRef;
  state: ComposeState;
  /** Short text for the bar ("Anna, ben@…"). */
  to: string;
  endsAt: number;
  /** `unsent`: the app was closed during the wait. `unclear`: it was closed while the mail was going out. */
  phase: 'waiting' | 'sending' | 'failed' | 'unsent' | 'unclear';
  error?: MailErrorCode;
}

interface Store {
  items: PendingSend[];
}

export const usePendingSends = create<Store>(() => ({ items: [] }));

const timers = new Map<number, ReturnType<typeof setTimeout>>();
let nextId = 0;

const patch = (id: number, over: Partial<PendingSend>) =>
  usePendingSends.setState((s) => ({
    items: s.items.map((i) => (i.id === id ? { ...i, ...over } : i)),
  }));
const remove = (id: number) =>
  usePendingSends.setState((s) => ({ items: s.items.filter((i) => i.id !== id) }));

const codeOf = (e: unknown): MailErrorCode =>
  e instanceof ConnectorError &&
  (e.code === 'expired' || e.code === 'denied' || e.code === 'rate-limited')
    ? e.code
    : 'network';

const recipients = (state: ComposeState): string => {
  const built = toOutgoing(state);
  if ('problem' in built) return state.to;
  return [...built.mail.to, ...built.mail.cc, ...built.mail.bcc]
    .map((a) => a.name || a.email)
    .join(', ');
};

/** Keeping the text is a safety net: when the device refuses (storage full), the mail still goes its way. */
const quiet = (work: Promise<void>): void => void work.catch(() => undefined);

/** Starts the wait. Only reached from the confirmation step of the compose window. */
export function queueSend(
  account: MailAccountRef,
  state: ComposeState,
  windowMs = SEND_WINDOW_MS,
): number | undefined {
  const built = toOutgoing(state);
  if ('problem' in built || !hasFeature(account, 'mail-send')) return undefined;
  const id = ++nextId;
  const key = randomId();
  const endsAt = now() + windowMs;
  const to = recipients(state);
  usePendingSends.setState((s) => ({
    items: [...s.items, { id, key, account, state, to, endsAt, phase: 'waiting' }],
  }));
  quiet(keepPending(key, account, state, endsAt));
  timers.set(
    id,
    setTimeout(() => void run(id), windowMs),
  );
  return id;
}

async function run(id: number): Promise<void> {
  timers.delete(id);
  const item = usePendingSends.getState().items.find((i) => i.id === id);
  if (!item || item.phase === 'sending') return;
  const built = toOutgoing(item.state);
  if ('problem' in built) return remove(id);
  patch(id, { phase: 'sending', error: undefined });
  quiet(markSending(item.key, true));
  try {
    await mailSend(item.account, built.mail);
  } catch (e) {
    patch(id, { phase: 'failed', error: codeOf(e) });
    quiet(markSending(item.key, false));
    return;
  }
  remove(id);
  quiet(dropPending(item.key));
  useUiStore.getState().toast(tMail.write.pending.sent);
  // A draft that was sent is not needed any more (only possible with the manage permission).
  if (item.state.draftId && hasFeature(item.account, 'mail-modify'))
    await mailDeleteDraft(item.account, item.state.draftId).catch(() => undefined);
}

/** "Jetzt senden" (and "Erneut versuchen"): no more waiting. */
export function sendNow(id: number): void {
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  void run(id);
}

/** "Zurückziehen": nothing was sent; the text goes back to the caller to reopen the compose window. */
export function withdraw(id: number): ComposeState | undefined {
  const item = usePendingSends.getState().items.find((i) => i.id === id);
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
  remove(id);
  if (item) quiet(dropPending(item.key));
  return item?.state;
}

/** "Verwerfen" on a mail an earlier start left behind, with the way back. */
export function discard(id: number): void {
  const item = usePendingSends.getState().items.find((i) => i.id === id);
  if (!item) return;
  withdraw(id);
  useUiStore.getState().toast(tMail.write.pending.discarded, {
    label: tMail.write.undo,
    run: () => {
      usePendingSends.setState((s) => ({ items: [...s.items, item] }));
      quiet(keepPending(item.key, item.account, item.state, item.endsAt));
      if (item.phase === 'unclear') quiet(markSending(item.key, true));
    },
  });
}

/**
 * Shows the mails an earlier start could not send any more (the app was closed within the send window). Nothing is
 * sent by itself; resolves with how many there are.
 */
export async function restorePendingSends(): Promise<number> {
  const left = await takeLeftovers();
  if (left.length === 0) return 0;
  const accounts = await listMailAccounts();
  const items = left.map((l): PendingSend => ({
    id: ++nextId,
    key: l.key,
    // The login as it is now; a mailbox that is gone keeps its name, sending then says why it fails.
    account: accounts.find((a) => a.key === l.account.key) ?? l.account,
    state: l.state,
    to: recipients(l.state),
    endsAt: 0,
    phase: l.sending ? 'unclear' : 'unsent',
  }));
  usePendingSends.setState((s) => ({ items: [...items, ...s.items] }));
  return items.length;
}

/** Test helper: forget everything. */
export function resetPendingSends(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  usePendingSends.setState({ items: [] });
}
