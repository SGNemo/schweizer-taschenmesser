import { useEffect } from 'react';
import { getPlatform } from '@/core/platform';
import { signShare } from './lib/format';
import { ensureWatching, useJobs } from './store';

/**
 * The vars of the sign "Laufende Downloads" (`picture.vars`): the share done of the jobs the widget lists. Without
 * native downloads, or with nothing running, the band's outline (`{ sign: null }`); `undefined` until the first list.
 */
export default function useDownloadsSign(): { sign: number | null } | undefined {
  useEffect(ensureWatching, []);
  const supported = getPlatform().downloads.supported;
  const jobs = useJobs((s) => s.jobs);
  if (!supported) return { sign: null };
  if (!jobs) return undefined;
  return { sign: signShare(jobs) };
}
