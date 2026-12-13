import { notDeleted } from '@/core/db/repo';
import { groupLinks, linkOf } from '../logic';
import { itemRepo } from '../repo';

/** The links widget's data: every link, grouped, and how many named groups there are (through the `kind` index). */
export async function loadLinks() {
  const items = (await itemRepo.table.where('kind').equals('link').toArray()).filter(
    (i) => notDeleted(i) && linkOf(i.url),
  );
  const groups = groupLinks(items);
  return {
    links: groups.flatMap(([, group]) => group),
    groups: groups.filter(([g]) => g).length,
  };
}
