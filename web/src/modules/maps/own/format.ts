import { formatTimestamp } from '@/core/i18n/format';

/** The build date of a region, date only. */
export const formatBuiltAt = (at: number): string => formatTimestamp(at, { dateStyle: 'medium' });
