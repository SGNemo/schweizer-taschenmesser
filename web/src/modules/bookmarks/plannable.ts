/**
 * The Merkliste as a source of the planner (`contributions.plannable`): only what the person marked with
 * "In den Plan" and has not finished. No date and nothing hard: a Merkzettel is a wish, the planner finds
 * free time for it. Ticked off in the plan is "Erledigt" here; the estimate edited there is kept.
 */
import { doneAtOn } from '@/core/plan/doneAt';
import type { PlannableItem, PlannableSource } from '@/core/modules/types';
import { donePatch, planMinutesOf } from './logic';
import { itemRepo } from './repo';
import type { BookmarkItem } from './schema';
import { tBookmarks } from '@/strings.bookmarks';

export const BOOKMARK_KIND = 'bookmark';

// "Film/Serie: Dune"; "Sonstiges" says nothing about what to do, so only its title.
const planTitleOf = (i: Pick<BookmarkItem, 'kind' | 'title'>): string =>
  tBookmarks.planTitle(i.kind === 'other' ? '' : (tBookmarks.kinds[i.kind] ?? ''), i.title);

const source: PlannableSource = {
  async list() {
    // A permanent link is never planned, also when a marked entry became one afterwards.
    const marked = (await itemRepo.active().toArray()).filter(
      (i) => i.inPlan && !i.done && i.kind !== 'link',
    );
    return marked.map((i): PlannableItem => ({
      id: i.id,
      kind: BOOKMARK_KIND,
      title: planTitleOf(i),
      to: `/bookmarks?open=${encodeURIComponent(i.id)}`,
      durationMin: planMinutesOf(i),
      createdAt: i.createdAt,
    }));
  },
  async onDone(id) {
    const item = await itemRepo.get(id);
    if (item && !item.done) await itemRepo.update(id, { ...donePatch(true), started: false });
  },
  // „Geschafft“ (planner day room 5): what was offered to the plan and marked done on `day` (`doneOn`) – not one let go
  // („Doch nicht“).
  async listDone(day) {
    const done = (await itemRepo.active().toArray()).filter(
      (i) => i.inPlan && i.done && i.doneOn === day && !i.letGoAt && i.kind !== 'link',
    );
    return done.map((i) => {
      // the way's cairn (living scenes, package 3): the ticked row's own time, when it is of that day
      const at = doneAtOn(i.updatedAt, day);
      return {
        key: i.id,
        title: planTitleOf(i),
        ...(i.planMinutes ? { minutes: i.planMinutes } : {}),
        ...(at !== undefined ? { doneAt: at } : {}),
      };
    });
  },
  // „Wieder öffnen“: back to open, as „Wieder offen“ in the list; nothing else changes.
  async onReopen(id) {
    const item = await itemRepo.get(id);
    if (item && item.done && !item.letGoAt) await itemRepo.update(id, donePatch(false));
  },
  async onEstimate(id, minutes) {
    if (await itemRepo.get(id))
      await itemRepo.update(id, { planMinutes: Math.max(1, Math.min(1440, Math.round(minutes))) });
  },
};

export default source;
