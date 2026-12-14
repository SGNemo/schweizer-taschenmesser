import { take, type Scan } from './util';

/**
 * Travel time of an appointment („Losgehen“): "20 Min Weg", "Weg 20 Min", "30 Minuten Anfahrt", "Fahrzeit 1 Std",
 * "15 min travel", "travel 15 min". The word next to the duration makes it a travel time, never an estimate.
 */
const DURATION = String.raw`(\d{1,3})(?:[.,](\d))?\s*(min(?:uten|utes?)?\.?|std\.?|stunden?|h|hours?)`;
const WORD = String.raw`(?:weg(?:zeit)?|anfahrt|fahrzeit|anreise|travel(?:\s+time)?)`;
const AFTER_RE = new RegExp(String.raw`(?:^|(?<=\s))${DURATION}\s+${WORD}(?=$|[\s,.;:!?])`, 'i');
const BEFORE_RE = new RegExp(
  String.raw`(?:^|(?<=\s))${WORD}\s*:?\s*${DURATION}(?=$|[\s,.;:!?])`,
  'i',
);

/** Pulls a travel time out of the text: whole minutes, 1–600, or `undefined`. */
export function extractTravel(scan: Scan): number | undefined {
  const re = AFTER_RE.test(scan.t) ? AFTER_RE : BEFORE_RE.test(scan.t) ? BEFORE_RE : undefined;
  if (!re) return undefined;
  const m = re.exec(scan.t)!;
  const whole = Number(m[1]);
  const minutes = /^m/i.test(m[3]!)
    ? whole
    : Math.round((whole + (m[2] ? Number(m[2]) / 10 : 0)) * 60);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) return undefined;
  take(scan, re);
  return minutes;
}
