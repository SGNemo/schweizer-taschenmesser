import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { PlanMarkLink } from '@/core/entitylinks/PlanMark';
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { useModuleStates } from '@/core/modules/activation';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, LeadPlate, MetaChips, RowMenu } from '@/ui';
import { hostOf, linkOf, statusOf } from '../logic';
import { usePreviewImage } from '../preview';
import type { BookmarkItem, Kind } from '../schema';
import {
  bookmarkChips,
  bookmarkMenu,
  doneVerbOf,
  KIND_ICONS,
  kindWord,
  setDone,
  stateWord,
} from './BookmarkRow';
import styles from './BookmarkCard.module.css';
import { tBookmarks } from '@/strings.bookmarks';

/** The shape of a card's picture by kind (P2, P3): a film is a poster, a book stands upright, the rest is wide. */
export const shapeOf = (kind: Kind): 'poster' | 'upright' | 'wide' =>
  kind === 'watch' ? 'poster' : kind === 'book' ? 'upright' : 'wide';

/**
 * One saved item as a card on the pinboard (package M1). The preview picture of the page, shaped by kind (a film as a
 * poster, a book upright, a link wide), carries what the thing looks like; without one – and always under "Bilder:
 * Aufgeräumt" – a plate of its kind leads the title. The title is the one link (up to three lines, a long word breaks
 * inside the card), at most two fact chips and a state
 * word follow (P5), done is the verb of the kind at the foot („Gesehen“, „Gelesen“, „Gekauft“) beside "⋯". The state
 * is a word, never only a colour.
 */
export function BookmarkCard({
  item,
  onEdit,
  onFilterTag,
  onRead,
  mark,
  kindInHeading = false,
}: {
  item: Stored<BookmarkItem>;
  /** The shelf's heading names the kind (grouped by kind): the card leaves its kind chip out (QA 8 M10). */
  kindInHeading?: boolean;
  /** The plan mark „Im Plan · Mi“ (`usePlanMarks`), under the chips. */
  mark?: PlanMarkState | null;
  onEdit: (item: Stored<BookmarkItem>) => void;
  onFilterTag: (tag: string) => void;
  onRead?: (item: Stored<BookmarkItem>) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const image = usePreviewImage(item.id, item.preview?.image);
  const [broken, setBroken] = useState<string | undefined>(undefined);
  const picture = !tidy && image && broken !== image ? image : undefined;
  const status = statusOf(item);
  const planner = useModuleStates()?.planner === true;
  const site = item.preview?.site ?? hostOf(item.url);
  const verb = doneVerbOf(item.kind);
  const title = (
    <span className={styles.name} title={item.title}>
      {item.title}
    </span>
  );
  return (
    <article
      className={styles.card}
      data-testid="bookmark-card"
      data-status={status}
      data-kind={item.kind}
      data-shape={picture ? shapeOf(item.kind) : 'plate'}
      aria-label={tBookmarks.cardName(item.title, kindWord(item.kind))}
    >
      {picture ? (
        <div className={styles.media} aria-hidden="true">
          <img
            className={styles.image}
            src={picture}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setBroken(picture)}
          />
        </div>
      ) : null}
      <div className={styles.body}>
        <div className={styles.head}>
          {picture ? null : <LeadPlate icon={KIND_ICONS[item.kind]} />}
          {linkOf(item.url) ? (
            <a
              className={styles.link}
              data-card-title
              href={linkOf(item.url)}
              target="_blank"
              rel="noreferrer noopener"
            >
              {title}
            </a>
          ) : (
            <button
              type="button"
              className={styles.link}
              data-card-title
              onClick={() => onEdit(item)}
            >
              {title}
            </button>
          )}
        </div>
        <p className={styles.meta}>
          <MetaChips
            items={bookmarkChips(item, site, { kind: !kindInHeading })}
            state={stateWord(item)}
          />
        </p>
        {mark && item.kind !== 'link' && !item.done ? (
          <p className={styles.meta}>
            <PlanMarkLink state={mark} />
          </p>
        ) : null}
        {item.preview?.description ? (
          <p className={styles.description}>{item.preview.description}</p>
        ) : null}
      </div>
      <div className={styles.foot}>
        {item.done || item.kind === 'link' ? null : (
          <Button
            variant="ghost"
            size="sm"
            data-testid="bookmark-done"
            aria-label={tBookmarks.doneVerbNamed(verb, item.title)}
            onClick={() => setDone(item, true)}
          >
            {verb}
          </Button>
        )}
        <span className={styles.menu}>
          <RowMenu
            label={`${t.ui.rowMenu}: ${item.title}`}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            items={bookmarkMenu(item, {
              edit: onEdit,
              filterTag: onFilterTag,
              read: onRead,
              preview: true,
              plan: planner,
            })}
          />
        </span>
      </div>
    </article>
  );
}
