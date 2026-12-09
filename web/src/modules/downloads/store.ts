import { create } from 'zustand';
import { getPlatform } from '@/core/platform';
import type { DownloadJob } from '@/core/platform/downloads';
import { noteJobs } from './lib/arrivals';

interface JobsState {
  /** `undefined` until the first list arrived. */
  jobs: DownloadJob[] | undefined;
}

export const useJobs = create<JobsState>(() => ({ jobs: undefined }));

let watching = false;

/** Starts watching the native list once; every later call is a no-op. */
export function ensureWatching(): void {
  const service = getPlatform().downloads;
  if (watching || !service.supported) return;
  watching = true;
  service
    .watch((jobs) => {
      noteJobs(jobs.map((j) => j.id));
      useJobs.setState({ jobs });
    })
    .catch(() => {
      watching = false;
    });
}
