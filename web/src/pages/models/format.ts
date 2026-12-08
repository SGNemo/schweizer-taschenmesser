import { numberFormat } from '@/core/i18n/format';

const GIB = 1024 ** 3;

/** Bytes as GB (1024³, as everywhere the app shows sizes) with `digits` decimals, in the format locale. */
export const gib = (bytes: number, digits = 1): string =>
  numberFormat({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    bytes / GIB,
  );

/** A plain GB number (catalogue `ramGb`) with one decimal at most. */
export const gbNumber = (value: number): string =>
  numberFormat({ maximumFractionDigits: 1 }).format(value);

/** Head room the shell keeps free on the models volume (`local_llm.rs`, `SPACE_RESERVE`). */
export const SPACE_RESERVE = 200 * 1024 ** 2;
