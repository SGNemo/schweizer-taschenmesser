/**
 * Bedenkzeit (CONCEPT §5, A11Y §5; mockup `p2-wait`): a thing to buy with a price and the day its Bedenkzeit ends.
 * When the time is over the row stands open with "Noch wichtig?" and three quiet answers; nothing happens by itself.
 * Also the line "Zuletzt nicht gekauft" (one item, never a count or a total).
 */
import { useId } from 'react';
import { useNavigate } from 'react-router';
import type { Stored } from '@/core/db/types';
import { useHideValues } from '@/core/focus/hideValues';
import { dateTimeFormat } from '@/core/i18n/format';
import { useModuleStates } from '@/core/modules/activation';
import { formatMoney } from '@/core/money';
import { addDaysStr, parseDate } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import { Button, Icon, ItemRow, type RowMenuItem } from '@/ui';
import { thinkOver } from '../logic';
import { itemRepo } from '../repo';
import type { BookmarkItem } from '../schema';
import { thinkDay } from '../services';
import styles from './ThinkRow.module.css';
import { tFinance } from '@/strings.finance';
import { tBookmarks } from '@/strings.bookmarks';

/** "Donnerstag, 19. November": the long form for screen readers. */
const longDay = (d: string): string =>
  dateTimeFormat({ weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(d));

/** A masked amount: dots to see, "Betrag ausgeblendet" to hear (A11Y open finding 3). */
function Masked() {
  return (
    <>
      <span aria-hidden="true">••••</span>
      <span className="sr-only">{tFinance.sr.hiddenAmount}</span>
    </>
  );
}

/** "·" is seen, a comma is heard (A11Y open finding 10). */
function Dot() {
  return (
    <>
      <span aria-hidden="true"> · </span>
      <span className="sr-only">, </span>
    </>
  );
}

export function ThinkRow({
  item,
  menu,
  onEdit,
  onLetGo,
}: {
  item: Stored<BookmarkItem>;
  menu: RowMenuItem[];
  onEdit: (item: Stored<BookmarkItem>) => void;
  /** After "Doch nicht": the page moves focus to the next row (or the group head). */
  onLetGo?: (id: string) => void;
}) {
  const hide = useHideValues();
  const states = useModuleStates();
  const navigate = useNavigate();
  const askId = useId();
  const day = today();
  const over = thinkOver(item, day);
  const price = item.priceCents;
  const money = price ? (
    hide ? (
      <Masked />
    ) : (
      <span className={styles.num}>{formatMoney(price)}</span>
    )
  ) : null;
  const when = over ? (
    tBookmarks.think.over
  ) : (
    <>
      <span aria-hidden="true">{tBookmarks.think.until(thinkDay(item.thinkUntil!))}</span>
      <span className="sr-only">{tBookmarks.think.until(longDay(item.thinkUntil!))}</span>
    </>
  );
  const meta = (
    <>
      {money ? (
        <>
          {money}
          <Dot />
        </>
      ) : null}
      {when}
    </>
  );

  async function letGo() {
    await undoableWithToast(tBookmarks.think.letGo, tBookmarks.think.letGoToast(item.title), () =>
      itemRepo.update(item.id, { done: true, started: false, letGoAt: today() }),
    );
    onLetGo?.(item.id);
  }

  async function longer() {
    const until = addDaysStr(today(), 7);
    await undoableWithToast(
      tBookmarks.think.longer,
      tBookmarks.think.longerToast(thinkDay(until)),
      () => itemRepo.update(item.id, { thinkUntil: until }),
    );
  }

  const financeOn = states?.finance === true;
  const below = over ? (
    <div className={styles.ask} role="group" aria-labelledby={askId} data-testid="think-ask">
      <p id={askId} className={styles.askTitle}>
        {tBookmarks.think.ask}
      </p>
      <div className={styles.askActs}>
        {price && financeOn ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void navigate(`/finance?check=${price}&title=${encodeURIComponent(item.title)}`)
            }
          >
            {t.finance.check.title}
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={() => void letGo()} data-testid="think-letgo">
          {tBookmarks.think.letGo}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void longer()} data-testid="think-longer">
          {tBookmarks.think.longer}
        </Button>
      </div>
    </div>
  ) : undefined;

  return (
    <ItemRow
      title={item.title}
      meta={meta}
      onOpen={() => onEdit(item)}
      lead={
        <span className={styles.lead}>
          <Icon name="hourglass" size={20} />
        </span>
      }
      below={below}
      className={over ? styles.open : undefined}
      menu={menu}
      menuLabel={tBookmarks.think.menu(item.title)}
      rowKey={item.id}
    />
  );
}

/** "Zuletzt nicht gekauft: Regenjacke · 89,00 € behalten" + "In ein Sparziel legen" (hidden when Budgets is off). */
export function LetGoLine({ item }: { item: Stored<BookmarkItem> }) {
  const hide = useHideValues();
  const states = useModuleStates();
  const navigate = useNavigate();
  const price = item.priceCents;
  // A placeholder the amount takes, so it can be masked inside the sentence.
  const marker = '%%AMOUNT%%';
  const text = price
    ? tBookmarks.think.kept(item.title, marker)
    : tBookmarks.think.keptNoPrice(item.title);
  const [beforeAmount, afterAmount = ''] = text.split(marker);
  return (
    <p className={styles.line} data-testid="think-kept">
      <span>
        {beforeAmount!.split(' · ').map((part, i) => (
          <span key={i}>
            {i > 0 ? <Dot /> : null}
            {part}
          </span>
        ))}
        {price ? (
          hide ? (
            <Masked />
          ) : (
            <span className={styles.num}>{formatMoney(price)}</span>
          )
        ) : null}
        {afterAmount}
      </span>
      {price && states?.budgets === true ? (
        <Button
          size="sm"
          variant="ghost"
          className={styles.lineLink}
          onClick={() => void navigate(`/budgets?tab=goals&deposit=1&amount=${price}`)}
        >
          {tBookmarks.think.toGoal}
        </Button>
      ) : null}
    </p>
  );
}
