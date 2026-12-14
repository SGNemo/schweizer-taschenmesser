import { create } from 'zustand';
import { getPlatform } from '@/core/platform';
import type { DownloadJob } from '@/core/platform/downloads';
import { noteJobs } from './lib/arrivals';

interface JobsState {
  /** `undefined` until the first list arrived. */
  jobs: DownloadJob[] | undefined;
  /** Watching the native list failed: the page says so instead of an empty list. */
  failed: boolean;
}

export const useJobs = create<JobsState>(() => ({ jobs: undefined, failed: false }));

let watching = false;

/** Starts watching the native list once; every later call is a no-op. */
export function ensureWatching(): void {
  const service = getPlatform().downloads;
  if (watching || !service.supported) return;
  watching = true;
  useJobs.setState({ failed: false });
  service
    .watch((jobs) => {
      noteJobs(jobs.map((j) => j.id));
      useJobs.setState({ jobs, failed: false });
    })
    .catch(() => {
      watching = false;
      useJobs.setState({ failed: true });
    });
}
