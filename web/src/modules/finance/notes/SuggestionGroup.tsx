/**
 * The group "Vorschläge" on top of the Buchungen tab (package 5, COPY §8, A11Y §8, mockup p2-intake a): one row per
 * payment suggestion, "Buchen" secondary (the tab keeps one primary) and "Verwerfen" ghost, both named with the
 * merchant. After either action the focus goes to the next row's "Buchen", else to the group head. Both are undoable
 * from the toast. The merchant is plain text, never markup. Nothing here books by itself.
 */
import { useEffect, useRef, useState } from 'react';
import { useValuesMasked } from '@/core/focus/reveal';
import { formatMoney } from '@/core/money';
import { addDaysStr } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, GroupedList, Icon, ListSurface } from '@/ui';
import { useCurrency } from '../currency';
import { TransactionEditor } from '../components/Editors';
import { sentence, shortDate, slot } from '../components/Amounts';
import type { FinanceData } from '../types';
import { joinApps } from './appNames';
import { bookSuggestion, dismissSuggestion, unbookSuggestion } from './book';
import { restoreSuggestion, useSuggestions, visible, type Suggestion } from './suggestions';
import styles from './SuggestionGroup.module.css';
import { tFinance } from '@/strings.finance';

/** "heute", "gestern" or "12. Nov." */
export function dayWord(day: string, now: string = today()): string {
  if (day === now) return tFinance.notes.today;
  if (day === addDaysStr(now, -1)) return tFinance.notes.yesterday;
  return shortDate(day);
}

export function SuggestionGroup({ data }: { data: FinanceData }) {
  const stored = useSuggestions();
  const currency = useCurrency();
  const hide = useValuesMasked();
  const box = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = visible(stored ?? [], data.txs, currency);
  // After "Buchen" / "Verwerfen": once the list shows the change, the row now at that place (or the last) takes the
  // focus on its "Buchen", else the group head. A booking can also cover a "vielleicht dieselbe Zahlung" twin.
  const focusAt = useRef<{ index: number; ids: string; done?: boolean } | null>(null);
  const ids = list.map((x) => x.id).join(' ');
  useEffect(() => {
    const want = focusAt.current;
    if (!want || want.ids === ids) return;
    // A second change right after (the booking arrived and covered a twin) moves the focus only if it was lost.
    if (want.done && document.activeElement && document.activeElement !== document.body) return;
    want.ids = ids;
    want.done = true;
    const rows = ids ? ids.split(' ') : [];
    const next = rows[Math.min(want.index, rows.length - 1)];
    const root = box.current;
    const target =
      (next && root?.querySelector<HTMLButtonElement>(`[data-book="${next}"]`)) ||
      root?.querySelector<HTMLButtonElement>('h2 button');
    // With no row left the group is gone: the focus goes to "Datei einlesen" above the list.
    (target ?? document.querySelector<HTMLElement>('[data-import-pick] button'))?.focus();
  }, [ids]);
  if (list.length === 0)
    return editing ? (
      <TransactionEditor
        target={data.txs.find((x) => x.id === editing) ?? null}
        data={data}
        onClose={() => setEditing(null)}
      />
    ) : null;
  const n = tFinance.notes;
  const money = (m: number) => formatMoney(m, currency);
  const masked = (m: number) => (hide ? tFinance.sr.hiddenAmount : money(m));
  const apps = [...new Set(list.map((s) => s.app))].sort();

  const focusAfter = (id: string) => {
    focusAt.current = {
      index: Math.max(
        0,
        list.findIndex((x) => x.id === id),
      ),
      ids,
    };
  };

  const book = async (s: Suggestion) => {
    if (busy) return;
    setBusy(true);
    try {
      const done = await bookSuggestion(s, { ...data, currency });
      if (!done) return;
      focusAfter(s.id);
      const category = data.categories.find((c) => c.id === done.recorded.categoryId)?.name;
      const text = category
        ? n.booked(masked(s.amountMinor), category)
        : n.bookedPlain(masked(s.amountMinor));
      const ui = useUiStore.getState();
      ui.toast(
        text,
        {
          label: t.ui.undo,
          run: () =>
            void unbookSuggestion(s, done).then((ok) =>
              ui.toast(ok ? t.ui.undone : t.ui.undoFailed),
            ),
        },
        'check',
        { label: tFinance.capture.change, run: () => setEditing(done.recorded.id) },
      );
    } finally {
      setBusy(false);
    }
  };

  const dismiss = async (s: Suggestion) => {
    const index = await dismissSuggestion(s);
    focusAfter(s.id);
    useUiStore.getState().toast(n.dismissed, {
      label: t.ui.undo,
      run: () => void restoreSuggestion(s, index),
    });
  };

  return (
    <div ref={box} className={styles.wrap} data-testid="payment-suggestions">
      <GroupedList
        listId="finance-suggestions"
        groups={[
          {
            id: 'suggestions',
            label: n.group,
            count: list.length,
            children: (
              <>
                <ListSurface>
                  <ul className={styles.list}>
                    {list.map((s) => (
                      <li key={s.id} className={styles.item} data-testid="payment-suggestion">
                        <div className={styles.row}>
                          <span className={styles.icon} aria-hidden="true">
                            <Icon name="receipt" size={20} />
                          </span>
                          <div className={styles.main}>
                            <span className={styles.title}>{s.merchant}</span>
                            <span className={styles.meta}>
                              {sentence(
                                `${slot(0)} · ${dayWord(s.day)}${s.maybeSame ? ` · ${n.maybeSame}` : ''}`,
                                [money(s.amountMinor)],
                                hide,
                              )}
                            </span>
                          </div>
                          <span className={styles.acts}>
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={n.bookLabel(s.merchant)}
                              data-book={s.id}
                              onClick={() => void book(s)}
                            >
                              {n.book}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={n.dismissLabel(s.merchant)}
                              onClick={() => void dismiss(s)}
                            >
                              {n.dismiss}
                            </Button>
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </ListSurface>
                <p className={styles.foot}>{n.from(joinApps(apps))}</p>
              </>
            ),
          },
        ]}
      />
      <TransactionEditor
        target={editing ? (data.txs.find((x) => x.id === editing) ?? null) : null}
        data={data}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}
