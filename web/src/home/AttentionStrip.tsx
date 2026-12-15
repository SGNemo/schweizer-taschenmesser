import { useEffect, useId, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { rankAttention, useAttentionItems } from '@/core/modules/contributions';
import { useLiveAttention } from '@/core/modules/liveAttention';
import type { AttentionCover, AttentionItem } from '@/core/modules/types';
import { maskAmounts, useAmountMask } from '@/core/focus/maskAmounts';
import { useFocusSettings } from '@/core/settings/focus';
import { useUpdateStore } from '@/core/update/controller';
import { lastBackupVersion, subscribeLastBackup } from '@/core/backup/lastBackup';
import { backupReminderDue, loadBackupReminderState } from '@/core/backup/reminder';
import { dateTimeFormat } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import { settingsPath } from '@/core/settings/registry/paths';
import { appHasEntries } from '@/core/setup/detect';
import { availableManifests } from '@/core/modules/available';
import { useSyncStatus } from '@/core/sync/status';
import { now } from '@/core/time/now';
import { t } from '@/strings';
import { Icon } from '@/ui';
import { moduleOfPath, splitFigure } from './attentionCard';
import { coveredIds, foldAttention, foldPhrases } from './attentionFold';
import { BlockReserve } from './BlockReserve';
import { useNoteHeight } from './sizeMemory';
import styles from './AttentionStrip.module.css';

/**
 * „Ein Backup sichern“ in the browser app (`core/backup/reminder.ts`): read once when the strip mounts and again
 * after a backup was saved; never in the desktop or Android app, never with sync on, off with `focus.backupHint`.
 * Not due today, so the calm strip folds it into „Kann warten“.
 */
function useBackupItem(): AttentionItem | undefined {
  const [focus] = useFocusSettings();
  const syncOn = useSyncStatus((s) => s.phase !== 'off');
  const native = getPlatform().isNative;
  const recorded = useSyncExternalStore(subscribeLastBackup, lastBackupVersion);
  const enabled = focus.backupHint && !native && !syncOn;
  const [item, setItem] = useState<AttentionItem | undefined>();
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void (async () => {
      const hasEntries = await appHasEntries(undefined, availableManifests());
      const { since, last } = await loadBackupReminderState(hasEntries);
      const at = now();
      const due = backupReminderDue({ enabled, native, syncOn, hasEntries, since, last, at });
      if (!live) return;
      setItem(
        due
          ? {
              id: 'core:backup',
              tone: 'accent',
              icon: 'cloud',
              title: t.attention.backupTitle,
              detail: last?.ok
                ? t.attention.backupLast(
                    dateTimeFormat({ day: 'numeric', month: 'short' }).format(last.at),
                  )
                : t.attention.backupNone,
              to: settingsPath('sync', 'backup'),
              rank: 10,
            }
          : undefined,
      );
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [enabled, native, syncOn, recorded]);
  return enabled ? item : undefined;
}

/** Core items that do not belong to a module. */
function useCoreItems(): AttentionItem[] {
  const update = useUpdateStore((s) => s.state);
  const backup = useBackupItem();
  const items: AttentionItem[] = [];
  if (update.phase === 'available')
    items.push({
      id: 'core:update',
      tone: 'accent',
      icon: 'download',
      title: t.attention.updateAvailable,
      detail: update.info.version,
      to: '/settings#updates',
      rank: 0,
      due: 'today',
    });
  if (backup) items.push(backup);
  return items;
}

/**
 * One entry of "Jetzt wichtig" as a small card on a tone step (no shadow, no frame). It has the module's icon on a plate in the module's hue, the
 * count as a big figure, the text and an optional context line; no edge stripe (identity v3). Colour never stands alone:
 * `danger` (overdue / exceeded only) reddens the figure, the words say the same.
 */
function Card({ item: i }: { item: AttentionItem }) {
  // "Werte ausblenden": amounts in a title or context line ("noch 1,02 €", a new price) become dots.
  const mask = useAmountMask();
  // A leading count is the big figure; a leading amount ("12,50 CHF offen") is not split off, so the mask sees it.
  const split = splitFigure(i.title);
  const { figure, label } =
    split.figure && maskAmounts(i.title).startsWith(split.figure) ? split : { label: i.title };
  return (
    <Link
      to={i.to}
      className={styles.item}
      data-tone={i.tone}
      data-hue={moduleOfPath(i.to)?.identity.hue}
    >
      <span className={styles.plate} aria-hidden="true">
        <Icon name={i.icon} size={18} />
      </span>
      <span className={styles.text}>
        <span className={styles.title}>
          {figure ? (
            <>
              <b className={styles.figure}>{figure}</b>{' '}
            </>
          ) : null}
          <span className={styles.label}>{mask(label)}</span>
        </span>
        {i.detail ? <span className={styles.detail}>{mask(i.detail)}</span> : null}
      </span>
    </Link>
  );
}

interface Props {
  /** Blocks on the page that list single things themselves (`activeCovers`): their entries are left out. */
  covers?: readonly AttentionCover[];
  /**
   * The entries, when the page has read them already (same shared query): the strip then stands in the page's
   * first paint instead of one step later, which would push the cards below it.
   */
  items?: readonly AttentionItem[];
  /**
   * Notes the closed strip's height (`undefined`: it has nothing to show): the overview reserves it at the next start
   * (`sizeMemory.ts`).
   */
  onHeight?: (height: number | undefined) => void;
  /**
   * Whether the strip shows anything (before the paint): the calm view gives it a column of its own beside the cards
   * only then (`Home.tsx`).
   */
  onShown?: (shown: boolean) => void;
}

/**
 * The strip. Overdue / exceeded (`danger`) and due today (`due`) are cards, however many; everything else
 * waits in one line, "Kann warten · n", that opens the folded cards below the strip (`foldAttention`). With the focus setting
 * "ruhiges Jetzt wichtig" off every entry is a card.
 */
export function AttentionStrip({ covers, items: given, onHeight, onShown }: Props = {}) {
  const own = useAttentionItems();
  const items = given ?? own;
  const core = useCoreItems();
  const live = useLiveAttention((s) => s.bySource);
  const [focus] = useFocusSettings();
  const [open, setOpen] = useState(false);
  const mask = useAmountMask();
  const listId = useId();
  const ranked = [...core, ...rankAttention([...(items ?? []), ...Object.values(live).flat()])];
  const covered = covers ? coveredIds(covers, ranked) : undefined;
  const all = covered ? ranked.filter((i) => !covered.has(i.id)) : ranked;
  // nothing to show once the entries are read: the next start waits for the strip again instead of reserving space
  const empty = items !== undefined && all.length === 0;
  useEffect(() => {
    if (empty) onHeight?.(undefined);
  }, [empty, onHeight]);
  // the opened "Kann warten" list is not how the strip stands at the next start
  const strip = useNoteHeight<HTMLElement>(open || empty ? undefined : onHeight);
  const shown = all.length > 0;
  useLayoutEffect(() => onShown?.(shown), [shown, onShown]);
  if (all.length === 0) return null;

  const { visible, waiting } = foldAttention(all, focus.calmAttention);
  const { phrases, more } = foldPhrases(waiting);
  return (
    <section
      ref={strip}
      className={styles.strip}
      aria-label={t.attention.title}
      data-testid="attention"
    >
      {visible.length > 0 ? <h2 className={styles.heading}>{t.attention.title}</h2> : null}
      <ul className={styles.list}>
        {visible.map((i) => (
          <li key={i.id}>
            <Card item={i} />
          </li>
        ))}
        {waiting.length > 0 ? (
          <li className={styles.foldCell}>
            <button
              type="button"
              className={styles.fold}
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((o) => !o)}
              data-testid="attention-waiting"
            >
              <span className={styles.chevron} aria-hidden="true">
                <Icon name="chevronRight" size={16} />
              </span>
              {/* Ü5 (QA round 7): the head in one line, then one line per kind of thing – no run-on sentence of two
                  topics cut off at the edge */}
              <span className={styles.foldText}>
                <span className={styles.foldHead}>
                  <span className={styles.foldTitle}>{t.attention.canWait(waiting.length)}</span>
                  {' · '}
                  {t.attention.canWaitNote}
                </span>
                {phrases.map((p) => (
                  <span key={p} className={styles.foldItem}>
                    {mask(p)}
                  </span>
                ))}
                {more ? <span className={styles.foldMore}>…</span> : null}
              </span>
            </button>
          </li>
        ) : null}
      </ul>
      {waiting.length > 0 ? (
        <ul
          className={styles.waitingList}
          id={listId}
          hidden={!open}
          data-testid="attention-waiting-list"
        >
          {waiting.map((i) => (
            <li key={i.id}>
              <Card item={i} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** The strip's space while its entries are read: the height it stood at last time (`sizeMemory.ts`), its heading
 * over empty cards. */
export function AttentionReserve({ height }: { height: number | string }) {
  return (
    <BlockReserve
      height={height}
      className={styles.strip}
      testId="attention-reserve"
      shape={{
        kind: 'cards',
        heading: t.attention.title,
        headingClassName: styles.heading,
        gridClassName: styles.list,
      }}
    />
  );
}
