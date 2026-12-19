import type { Stored } from '@/core/db/types';
import { usePageWidthAtLeastPx } from '@/ui/pageWidth';
import { LakePicture, type LakePlace } from './components/LakePicture';
import type { PageView } from './pageViews';
import type { Task } from './schema';

interface Inputs {
  tasks: Stored<Task>[] | undefined;
  pageView: PageView;
  /** The page is in master–detail (wide, not the board). */
  split: boolean;
  /** A task is shown in the detail panel. */
  hasDetail: boolean;
  params: URLSearchParams;
}

/** Where the lake picture stands on the page, and the picture for a place. */
export function useLake({ tasks, pageView, split, hasDetail, params }: Inputs) {
  // beside the list from a content width of 1100 px (the page container's width, kept by its ResizeObserver)
  const lakeBeside = usePageWidthAtLeastPx(1100) !== false;
  // The lake's place: above the open ToDo; with the detail closed beside the list (≥ 1100 px) or a strip after „Als
  // Nächstes“. None on the board and none on a page without any ToDo (the still lake comes with the first one); a
  // view that is empty for now keeps it – everything ticked off is the day the boats are there.
  const lakePlace: LakePlace | null =
    !tasks || !tasks.some((x) => !x.parentId) || pageView === 'board'
      ? null
      : split && hasDetail
        ? 'aside'
        : split && lakeBeside
          ? 'beside'
          : 'strip';
  const doneSearch = new URLSearchParams(params);
  // the page's filters stay; what only opens something once (quick add, an editor) does not
  for (const k of ['new', 'title', 'open']) doneSearch.delete(k);
  doneSearch.set('view', 'done');
  const lake = (place: LakePlace) => (
    <LakePicture
      place={place}
      tasks={tasks}
      doneHref={pageView === 'done' ? undefined : `?${doneSearch.toString()}`}
    />
  );
  return { lakePlace, lake };
}
