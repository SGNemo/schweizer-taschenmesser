/**
 * "Was noch kommt" (hand-off 06, CONCEPT §7): exactly what "Geht sicher ab" counts – `FreeResult.parts.going` from the
 * one `free.ts` result, no second computation – by date up to the horizon, each row a link to its invoice,
 * subscription or repeating booking, and the sum line "Zusammen". A passed deadline is the only red, always with text.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { formatMoney } from '@/core/money';
import { t } from '@/strings';
import { Button, Icon } from '@/ui';
import type { FreeGoing, FreeResult } from '../free';
import { longDate, Masked, sentence, shortDate, slot } from './Amounts';
import styles from './pageBlocks.module.css';
import { tFinance } from '@/strings.finance';

/** Rows shown before "Alle ‹n› anzeigen". */
export const COMING_FIRST = 6;

/** Where a row of "Was noch kommt" leads. */
export function comingLink(g: Pick<FreeGoing, 'source' | 'ref'>): string {
  const id = encodeURIComponent(g.ref);
  if (g.source === 'invoice') return `/invoices?open=${id}`;
  if (g.source === 'subscription') return `/subscriptions?open=${id}`;
  return `/finance?tab=transactions&open=${id}`;
}

export function ComingList({
  free,
  currency,
  hide,
}: {
  free: FreeResult;
  currency: string;
  hide: boolean;
}) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const focusNext = useRef(false);
  const money = (m: number) => formatMoney(m, currency);
  const going = free.parts.going;
  const shown = all ? going : going.slice(0, COMING_FIRST);
  const sources = t.finance.ext.forecast.sources;

  // "Alle anzeigen" goes away with its tap: the focus moves to the first row it brought.
  useEffect(() => {
    if (!all || !focusNext.current) return;
    focusNext.current = false;
    list.current?.querySelectorAll('a')[COMING_FIRST]?.focus();
  }, [all]);

  return (
    <section className={styles.blk} aria-labelledby="coming-title" data-testid="coming">
      <h2 className={styles.blockH} id="coming-title">
        {t.finance.ext.month.open}
      </h2>
      {going.length === 0 ? (
        <p className={styles.empty} data-testid="coming-empty">
          {tFinance.page.comingEmpty(shortDate(free.horizon))}
        </p>
      ) : (
        <>
          <ul className={styles.coming} ref={list}>
            {shown.map((g, i) => {
              const name = g.label || sources[g.source];
              const when = g.overdue
                ? tFinance.sheet.deadlinePassed(longDate(g.due ?? g.date))
                : longDate(g.date);
              return (
                <li key={`${g.source}-${g.ref}-${g.date}-${i}`}>
                  <Link to={comingLink(g)} className={styles.urow} data-testid="coming-row">
                    <span className="sr-only">
                      {tFinance.page.srComing(
                        name,
                        when,
                        hide ? tFinance.sr.hiddenAmount : money(g.minor),
                      )}
                    </span>
                    <span className={styles.main} aria-hidden="true">
                      <span className={styles.ttl}>{name}</span>
                      <span className={styles.meta}>
                        {g.overdue ? (
                          <span className={styles.overdue} data-testid="coming-overdue">
                            {tFinance.sheet.deadlinePassed(shortDate(g.due ?? g.date))}
                          </span>
                        ) : (
                          shortDate(g.date)
                        )}
                        {' · '}
                        {sources[g.source]}
                      </span>
                    </span>
                    <span className={styles.amount} aria-hidden="true">
                      {hide ? <Masked /> : money(g.minor)}
                    </span>
                    <Icon name="chevronRight" size={16} />
                  </Link>
                </li>
              );
            })}
          </ul>
          {!all && going.length > COMING_FIRST ? (
            <div className={styles.more}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  focusNext.current = true;
                  setAll(true);
                }}
                data-testid="coming-all"
              >
                {tFinance.page.comingAll(going.length)}
              </Button>
            </div>
          ) : null}
          <p className={styles.sumLine} data-testid="coming-sum">
            {sentence(tFinance.page.comingSum(slot(0)), [money(free.goingMinor)], hide)}
          </p>
        </>
      )}
    </section>
  );
}
