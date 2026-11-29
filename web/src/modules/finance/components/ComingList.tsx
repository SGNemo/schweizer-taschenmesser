/**
 * "Was noch kommt" (finance & saving package 6, CONCEPT §7, mockup `p3-finance-page`): what "Geht sicher ab" counts,
 * by date up to the horizon – read from `FreeResult.parts.going`, never computed a second time. Each row links to its
 * invoice, subscription or repeating booking; a sum line "Zusammen"; more than six rows show six and "Alle ‹n›
 * anzeigen", which opens the rest in place. A passed deadline is the page's only red, always with its words.
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { formatMoney } from '@/core/money';
import { t } from '@/strings';
import { Button, Card } from '@/ui';
import type { FreeGoing, FreeResult } from '../free';
import { seriesHead } from '../income';
import type { FinanceData } from '../types';
import { longDate, Masked, Num, shortDate } from './Amounts';
import styles from './ComingList.module.css';
import pageStyles from '../routes/finance.module.css';

/** Rows shown before "Alle ‹n› anzeigen". */
export const COMING_FIRST = 6;

/** Where a row of "Was noch kommt" leads: its invoice, its subscription or the head of its repeating booking. */
export function comingLink(g: FreeGoing, txs: FinanceData['txs']): string {
  if (g.source === 'invoice') return `/invoices?open=${encodeURIComponent(g.ref)}`;
  if (g.source === 'subscription') return `/subscriptions?open=${encodeURIComponent(g.ref)}`;
  const head = seriesHead(txs, g.ref);
  return `/finance?tab=transactions&open=${encodeURIComponent(head?.id ?? g.ref)}`;
}

export function ComingList({
  free,
  data,
  currency,
  hide,
}: {
  free: FreeResult;
  data: FinanceData;
  currency: string;
  hide: boolean;
}) {
  const [all, setAll] = useState(false);
  const rows = free.parts.going;
  const shown = all ? rows : rows.slice(0, COMING_FIRST);
  const money = (m: number) => formatMoney(m, currency);
  const amount = (m: number) => (hide ? <Masked /> : <Num>{money(m)}</Num>);
  const words = (m: number) => (hide ? t.finance.sr.hiddenAmount : money(m));
  const source = t.finance.ext.forecast.sources;

  return (
    <Card className={`${pageStyles.block} ${styles.block}`} data-testid="coming">
      <h2 className={styles.title}>{t.finance.ext.month.open}</h2>
      {rows.length === 0 ? (
        <p className={styles.empty} data-testid="coming-empty">
          {t.finance.page.comingEmpty(shortDate(free.horizon))}
        </p>
      ) : (
        <>
          <ul className={styles.list}>
            {shown.map((g, i) => (
              <li key={`${g.source}-${g.ref}-${g.date}-${i}`}>
                <Link
                  to={comingLink(g, data.txs)}
                  className={styles.row}
                  data-testid="coming-row"
                  // A11Y §9: the name, the long date and the amount (the visible "·" are hidden).
                  aria-label={`${g.label}, ${longDate(g.overdue ? (g.due ?? g.date) : g.date)}, ${words(g.minor)}`}
                >
                  <span className={styles.text}>
                    <span className={styles.name}>{g.label}</span>
                    {g.overdue ? (
                      <span className={styles.overdue} data-testid="coming-overdue">
                        {t.finance.sheet.deadlinePassed(shortDate(g.due ?? g.date))}
                        <span aria-hidden="true"> · </span>
                        {source.invoice}
                      </span>
                    ) : (
                      <span className={styles.meta}>
                        {shortDate(g.date)}
                        <span aria-hidden="true"> · </span>
                        {source[g.source]}
                      </span>
                    )}
                  </span>
                  <span className={styles.amount}>{amount(g.minor)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {!all && rows.length > COMING_FIRST ? (
            <Button variant="ghost" size="sm" onClick={() => setAll(true)} data-testid="coming-all">
              {t.finance.page.comingAll(rows.length)}
            </Button>
          ) : null}
          <p className={styles.sum} data-testid="coming-sum">
            <span>{t.finance.page.comingSum('').trim()}</span>
            <span className={styles.amount}>{amount(free.goingMinor)}</span>
          </p>
        </>
      )}
    </Card>
  );
}
