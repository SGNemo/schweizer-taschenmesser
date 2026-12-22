import { formatMinutes } from '@/core/i18n/format';

/** `3 h 05` / `4 h` / `45 Min` – the one way time tracking writes a duration on the screen. */
export const duration = (minutes: number): string => formatMinutes(minutes, { compact: true });

/** `3 Std 5 Min` – the same duration in words, for a screen reader's sentence. */
export const durationWords = (minutes: number): string => formatMinutes(minutes);
