import { tMail } from '@/strings.mail';
import type { CachedThreadView } from './cache';
import type { ListSection } from './components/ThreadList';
import type { MailboxState } from './useMailbox';
import { DEVICE_PAGE } from './useMailList';
import type { useLocalSearch } from './useLocalSearch';

/** The two parts of a search; each says in words when it has nothing (never a bare empty list). */
export function searchSections({
  shown,
  localIds,
  local,
  demo,
  box,
  onShowMore,
}: {
  shown: CachedThreadView[];
  localIds: ReadonlySet<string>;
  local: ReturnType<typeof useLocalSearch>;
  demo: boolean;
  box: MailboxState;
  onShowMore: () => void;
}): ListSection[] {
  const here = shown.filter((th) => localIds.has(th.id));
  const there = shown.filter((th) => !localIds.has(th.id));
  const device: ListSection = {
    id: 'device',
    label: tMail.find.onDevice,
    detail:
      local && local.unsupported.length === 0
        ? tMail.find.onDeviceDetail(local.searched)
        : undefined,
    threads: here,
    total: local ? Math.max(here.length, local.hits.length) : undefined,
    more:
      local && local.hits.length > here.length
        ? {
            count: Math.min(DEVICE_PAGE, local.hits.length - here.length),
            onShow: onShowMore,
          }
        : undefined,
    note: !local
      ? tMail.find.onDeviceSearching
      : local.unsupported.length > 0
        ? demo
          ? tMail.find.onDeviceOnlyDemo(local.unsupported[0]!)
          : tMail.find.onDeviceOnly(local.unsupported[0]!)
        : here.length === 0
          ? demo
            ? tMail.find.onDeviceNoneDemo
            : tMail.find.onDeviceNone
          : undefined,
  };
  if (demo) return [device];
  const mailbox: ListSection = {
    id: 'mailbox',
    label: tMail.find.inMailbox,
    threads: there,
    note:
      box.error === 'network'
        ? tMail.find.inMailboxOffline
        : box.loading && there.length === 0
          ? tMail.find.inMailboxLoading
          : there.length === 0 && box.error
            ? tMail.find.inMailboxError
            : there.length === 0
              ? tMail.find.inMailboxNone
              : undefined,
  };
  return [device, mailbox];
}
