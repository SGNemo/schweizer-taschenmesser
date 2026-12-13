import { formatNumber } from '@/core/i18n/format';

/** A count of files or entries, grouped in the UI language („12.345“). */
export const formatCount = (n: number): string => formatNumber(n);

/** Whole percent 0–100 (clamped); 0 when `total` is 0. */
export function percent(part: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(100, Math.max(0, Math.round((part / total) * 100)));
}

/** Fill level of a drive: `full` from 90 %, `tight` from 75 %. */
export type DriveLevel = 'ok' | 'tight' | 'full';
export const driveLevel = (usedPercent: number): DriveLevel =>
  usedPercent >= 90 ? 'full' : usedPercent >= 75 ? 'tight' : 'ok';

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 1) return '< 1 s';
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${s % 60} s`;
}
