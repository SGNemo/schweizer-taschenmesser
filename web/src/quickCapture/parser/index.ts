import { extractAmount, toCents } from './amount';
import { extractDateTime } from './dates';
import { extractEndTime } from './endtime';
import { extractEstimate } from './estimate';
import { extractTravel } from './travel';
import { parseFitness } from './fitness';
import { parsePlace } from './place';
import { extractRecurrence } from './recurrence';
import { extractUntil } from './until';
import type {
  CaptureAlternative,
  CaptureFields,
  CaptureNote,
  CaptureRecurrence,
  CaptureResult,
  CaptureType,
  ParseOptions,
} from './types';
import {
  addDays,
  cmpDate,
  fmtDate,
  fmtTime,
  fromDate,
  isValidDate,
  nextWeekday,
  take,
  word,
  type Scan,
  type Ymd,
} from './util';

export type * from './types';
export { toCents } from './amount';

/** Shortcut prefixes; they fix the type and skip detection (also shown as a hint in Settings → Schnellerfassung). */
export const PREFIXES: Record<string, CaptureType> = {
  t: 'todo',
  k: 'event',
  e: 'reminder',
  m: 'bookmark',
  l: 'list',
  n: 'note',
  r: 'invoice',
  p: 'plan',
  $: 'finance',
};
/** A one-letter prefix ("t ", "$12") or the word „plan:“ (the planner's capture). */
const PREFIX_RE = /^\s*(?:(t|k|e|m|l|n|r|p|\$)(?:\s+|(?<=\$))|(plan)\s*:\s*)/i;
/** Short German weekdays after a planning word („ab Do“, „bis Fr.“): spelled out for the date extractor (plan only). */
const SHORT_DAYS: Record<string, string> = {
  mo: 'Montag',
  di: 'Dienstag',
  mi: 'Mittwoch',
  do: 'Donnerstag',
  fr: 'Freitag',
  sa: 'Samstag',
  so: 'Sonntag',
};
const SHORT_DAY_RE = word(String.raw`(ab|bis|am|frist)\s+(mo|di|mi|do|fr|sa|so)\.?`);
/**
 * Outside plans a short weekday counts only where it cannot be a plain word (C03): after „am/ab/bis/Frist“, or
 * right before a time with „Uhr“ or a colon („Do 14 Uhr“, „Di. 14:30“), written as a day (capital or
 * dot). „So ein …“, „Fr. Müller“, „kommt so 15 Uhr“, „am so schönsten“ stay text.
 */
const SHORT_DAY_ANY_RE =
  /(?<![\p{L}\d])(?:([Aa]m|[Aa]b|[Bb]is|[Ff]rist)\s+(Mo|Di|Mi|Do|Fr|Sa|So|mo\.|di\.|mi\.|do\.|fr\.|sa\.|so\.)\.?|()(Mo|Di|Mi|Do|Fr|Sa|So)\.?(?=\s+(?:um\s+)?\d{1,2}(?::\d{2}\s*(?:[Uu]hr)?|\s*[Uu]hr)(?![\p{L}\d])))(?![\p{L}\d])/u;
/**
 * A euro amount without currency word at the very start or end („Tanken 62,40“, C02): two decimals
 * only. A clock-shaped value („14,30“) is no amount after a time word or next to a day (see below).
 */
const EDGE_CENTS_RE =
  /^\s*(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?=\s+\S)|(?<=\S\s+)(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})\s*$/iu;
/** „ab Do“: the day is the earliest one, not a pin. */
const FROM_WORD = word(String.raw`ab`);
/** „bis Do“, „Frist Do“: a hard deadline in a plan capture. */
const PLAN_DUE = word(String.raw`bis|frist|deadline|abgabe|spätestens`);
const PLAN_DUE_WORD = word(String.raw`frist|deadline|spätestens`);

/** „Pause …“, „Freizeit: …“ at the very start of a line: a break (only with `ParseOptions.breaks`). */
const BREAK_RE = /^\s*(pause|freizeit)(?![\p{L}\d-])[\s,:;–-]*/iu;

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"']+/i;
const KEYWORDS = {
  reminder: word(String.raw`erinnere?\s+mich(?:\s+(?:bitte\s+)?(?:daran|an|zu|dass))?`),
  todo: word(String.raw`to-?do|aufgabe|task`),
  bookmark: word(String.raw`merke(?:\s+dir)?`),
  list: word(String.raw`(?:auf\s+die\s+)?einkaufs?liste`),
  invoice: word(String.raw`rechnung`),
  birthday: word(String.raw`geburtstage?`),
  spend: word(String.raw`ausgaben?|ausgegeben`),
  income: word(String.raw`einnahmen?`),
  due: word(String.raw`fällig(?:keit)?(?:\s+am)?|zahlbar`),
};
/**
 * Past-tense spend words („Brot gekauft 3,80 €“, „Miete bezahlt 850 €“): with an amount the line is a
 * booking and the word leaves the title; without one („Schuhe gekauft“) the text stays as typed.
 */
const SPEND_PAST = word(String.raw`bezahlt|gekauft`);
/**
 * Payment reminder words (as in `core/mail/heuristics.ts`): they make the line an invoice and carry a
 * dunning level („2. Mahnung“ → 2, else 1). The capture layer first looks for the open invoice.
 */
const DUNNING = word(
  String.raw`(?:([1-3])\.\s*)?(?:mahnung|zahlungserinnerung|zahlungsaufforderung)`,
);
/** „Stadtwerke 84,30 € zahlen“: with an amount and no spend word, paying points to an invoice. */
const PAY = word(String.raw`zahlen|bezahlen|überweisen`);
/** Words that make a dated sentence a deadline (a ToDo), even with a clock time. */
const DEADLINE = word(String.raw`abgeben|abgabe|einreichen|abschicken|hochladen|deadline|frist`);
/**
 * „bis So 18:00“, „spätestens Montag“: a deadline for a thing to do, not an appointment at that time (W04,
 * use case „Wochenende retten“). Only „bis/spätestens“ right before a day; „bis 18 Uhr“ stays a time span.
 * Short weekdays are already written out at this point („bis Sonntag“).
 */
const BY_DAY = word(
  String.raw`(?:bis|spätestens)\s+(?:(?:zum\s+|am\s+)?(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|sonnabend|morgen|übermorgen|heute)|\d{1,2}\.\d{1,2}\.?)`,
);
/** A start before „bis <Tag>“ makes it a span („Fr 18 Uhr bis So Hütte“, „Konferenz 10.11. 9 Uhr bis 12.11.“): an event. */
const SPAN_START = word(
  String.raw`\d{1,2}(?::\d{2})?\s*uhr|\d{1,2}:\d{2}|\d{1,2}\.\d{1,2}\.|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|sonnabend|morgen|heute`,
);
/** „bis So“ as a deadline: only when nothing before it already names a day or a time. */
function byDayDeadline(t: string): boolean {
  const m = BY_DAY.exec(t);
  return !!m && !SPAN_START.test(t.slice(0, m.index));
}
/** "bis 5.11.", "fällig am": a payment target when an amount is there. */
const DUE_HINT = word(String.raw`bis|fällig|zahlbar`);
const PRIORITY_RE = /(?<![\p{L}\d])!(hoch|wichtig|dringend|mittel|niedrig)(?![\p{L}\d])/iu;
/**
 * „Präsentation fertig bis Freitag wichtig“: a bare „wichtig“/„dringend“ as the last word is the priority too
 * (QA round 8, N3), so it never stays in the title. Kept in the title when the line is no ToDo.
 */
const PRIORITY_TAIL_RE =
  /(?<=[\p{L}\d.,;:!?)]\s+)(?<!(?:^|\s)(?:ist|sind|war|waren|wird|werden|nicht|sehr|so|auch)\s+)(wichtig|dringend)[\s!.]*$/iu;
const PRIORITY: Record<string, 1 | 2 | 3> = {
  hoch: 3,
  wichtig: 3,
  dringend: 3,
  mittel: 2,
  niedrig: 1,
};
const DANGLING =
  /^(?:um|am|an|den|dem|bis|spätestens|ab|für|und|zu|dass|,|;|:|-|–)+\s+|\s+(?:um|am|an|den|dem|bis|spätestens|ab|für|und|zu|,|;|:|-|–)+$/iu;

function cleanTitle(raw: string): string {
  let t = raw.replace(/\s+/g, ' ').trim();
  for (let prev = ''; prev !== t;) {
    prev = t;
    t = t.replace(DANGLING, '').replace(/^[\s,;:–-]+|[\s,;:–-]+$/gu, '');
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * First occurrence of a recurrence rule on or after `today`, used when no date was given. With
 * `skipToday` a weekday rule starts at the next matching day after today (today's time is past).
 */
export function startForRecurrence(rec: CaptureRecurrence, today: Ymd, skipToday = false): Ymd {
  if (rec.byWeekday?.length) {
    const days = rec.byWeekday.map((wd) => nextWeekday(today, wd, !skipToday));
    return days.reduce((a, b) => (cmpDate(b, a) < 0 ? b : a));
  }
  const day = rec.byMonthDay;
  if (day !== undefined) {
    if (day === -1) return { ...today, d: new Date(today.y, today.m, 0).getDate() };
    for (let i = 0; i < 24; i++) {
      const m0 = today.m - 1 + i;
      const y = today.y + Math.floor(m0 / 12);
      const m = (m0 % 12) + 1;
      if (!isValidDate(y, m, day)) continue;
      const cand = { y, m, d: day };
      if (cmpDate(cand, today) >= 0) return cand;
    }
  }
  return today;
}

const score = (m: Map<CaptureType, number>, type: CaptureType, value: number): void => {
  m.set(type, Math.max(m.get(type) ?? 0, value));
};

/**
 * Parses free German text into a capture suggestion. Local, deterministic, never throws and never
 * logs its input. Low confidence sets `needsChoice`; the caller must not pick silently then.
 */
export function parseCapture(input: string, opts: ParseOptions): CaptureResult {
  // Fitness only where the caller can save it, and never over a one-letter prefix („t Döner 650 kcal“).
  const fitness = opts.fitness && !PREFIX_RE.test(input) ? parseFitness(input, opts) : undefined;
  if (fitness) return fitness;
  const place = parsePlace(input, opts);
  if (place) return place;
  const defaultType = opts.defaultType ?? 'todo';
  const today = fromDate(opts.now);
  const notes = new Set<CaptureNote>();

  let text = input;
  let forced: CaptureType | undefined;
  const prefix = PREFIX_RE.exec(text);
  if (prefix) {
    forced = prefix[2] ? 'plan' : PREFIXES[prefix[1]!.toLowerCase()];
    text = text.slice(prefix[0].length);
  }
  // A break word fixes the type like a prefix does; the word itself is the fallback title („Pause“).
  const breakWord = !prefix && opts.breaks ? BREAK_RE.exec(text) : null;
  if (breakWord) {
    forced = 'break';
    // A short weekday right after the word is the break's day („Pause Sa 14 bis 16 Uhr“).
    text = text
      .slice(breakWord[0].length)
      .replace(
        /^(mo|di|mi|do|fr|sa|so)\.?(?![\p{L}\d])/iu,
        (d) => SHORT_DAYS[d.replace('.', '').toLowerCase()]!,
      );
  }
  if (forced === 'plan') {
    for (let m = SHORT_DAY_RE.exec(text); m; m = SHORT_DAY_RE.exec(text)) {
      const long = SHORT_DAYS[m[2]!.toLowerCase()]!;
      text = `${text.slice(0, m.index)}${m[1]} ${long}${text.slice(m.index + m[0].length)}`;
    }
  }
  if (forced !== 'plan') {
    for (let m = SHORT_DAY_ANY_RE.exec(text); m; m = SHORT_DAY_ANY_RE.exec(text)) {
      const long = SHORT_DAYS[(m[2] ?? m[4])!.toLowerCase().replace('.', '')]!;
      text = `${text.slice(0, m.index)}${m[1] ? `${m[1]} ` : ''}${long}${text.slice(m.index + m[0].length)}`;
    }
  }
  const plan =
    forced === 'plan' ? { from: FROM_WORD.test(text), due: PLAN_DUE.test(text) } : undefined;
  const scan: Scan = { t: text };

  const fields: CaptureFields = { title: '' };
  const url = take(scan, URL_RE)?.[0]?.replace(/[.,;:!?)]+$/, '');
  if (url) fields.url = /^www\./i.test(url) ? `https://${url}` : url;

  // Read here, carved out of the title only when the line becomes an invoice („Mahnung … prüfen“ stays).
  const dunning = DUNNING.exec(scan.t);
  const kw = {
    reminder: !!take(scan, KEYWORDS.reminder),
    todo: !!take(scan, KEYWORDS.todo),
    bookmark: !!take(scan, KEYWORDS.bookmark),
    list: !!take(scan, KEYWORDS.list),
    invoice: !!take(scan, KEYWORDS.invoice) || !!dunning,
    birthday: !!take(scan, KEYWORDS.birthday),
    spend: !!take(scan, KEYWORDS.spend),
    income: !!take(scan, KEYWORDS.income),
    due: !!take(scan, KEYWORDS.due),
    spendPast: SPEND_PAST.test(scan.t),
    pay: PAY.test(scan.t),
    deadline: DEADLINE.test(scan.t),
    byDay: byDayDeadline(scan.t),
    dueHint: DUE_HINT.test(scan.t),
  };

  const priorityMatch = take(scan, PRIORITY_RE) ?? take(scan, PRIORITY_TAIL_RE);
  if (priorityMatch) fields.priority = PRIORITY[priorityMatch[1]!.toLowerCase()];
  // The bare word goes back into the title when the line turns out to be no ToDo (below).
  const priorityTail = priorityMatch && !priorityMatch[0].startsWith('!') ? priorityMatch[1] : '';

  const recurrence = extractRecurrence(scan);
  if (recurrence) {
    const until = extractUntil(scan, opts.now);
    if (until) recurrence.until = until;
    fields.recurrence = recurrence;
  }
  const endTime = extractEndTime(scan);
  const slowRecurrence =
    recurrence && (recurrence.freq === 'monthly' || recurrence.freq === 'yearly');

  const amount = extractAmount(scan, false);
  const dt = extractDateTime(scan, opts.now);
  const wantsBare =
    forced === 'finance' || forced === 'invoice' || kw.invoice || kw.spend || kw.income;
  const bare = amount
    ? undefined
    : wantsBare
      ? extractAmount(scan, true)
      : slowRecurrence
        ? extractAmount(scan, 'decimal')
        : undefined;
  // Not when the text has a time („morgen 9 Uhr Zahnarzt 45,00“ stays an event). With a day, only a
  // value that cannot be a clock time („gestern Tanken 62,40“ yes, „Training am Do 18,30“ no).
  // „Tanken 62,40 bezahlt“: a trailing past-tense spend word does not hide the amount before it.
  const edgeText =
    kw.spendPast && !kw.invoice ? scan.t.replace(/\s+(?:bezahlt|gekauft)\s*$/iu, '') : scan.t;
  const edgeMatch =
    amount || bare || forced || recurrence || dt.time !== undefined
      ? null
      : EDGE_CENTS_RE.exec(edgeText);
  const edgeNum = edgeMatch ? (edgeMatch[1] ?? edgeMatch[2])! : undefined;
  const timeShaped = edgeNum ? /^([01]?\d|2[0-3]),[0-5]\d$/.test(edgeNum) : false;
  // „um 14,30“: the clock-shaped value right after a time word, at the end of the text.
  const afterTimeWord =
    timeShaped && /(?:^|\s)(?:um|bis|ab|gegen|von)\s+\d{1,2},\d{2}\s*$/i.test(edgeText);
  const edgeCents =
    edgeNum && !(timeShaped && (dt.date || afterTimeWord)) ? toCents(edgeNum) : undefined;
  if (edgeCents) {
    scan.t = edgeText;
    take(scan, EDGE_CENTS_RE);
  }
  const money =
    amount ??
    bare ??
    (edgeCents ? { amountMinor: edgeCents, kind: 'expense' as const } : undefined);
  // A past-tense spend word counts only next to an amount, and never against an invoice word.
  const spentPast = !!money && kw.spendPast && !kw.invoice;
  if (spentPast) take(scan, SPEND_PAST);
  if (money) {
    fields.amountMinor = money.amountMinor;
    fields.kind = kw.income ? 'income' : money.kind;
    if (money.currency) fields.currency = money.currency;
  }
  dt.notes.forEach((n) => notes.add(n));
  if (endTime && dt.time !== undefined) fields.endTime = endTime;
  // „20 Min Weg“: a travel time, only kept for a timed appointment (decided below); never read as an estimate.
  const travelScan: Scan = { t: scan.t };
  const travel = extractTravel(travelScan);
  // The estimate is only taken for ToDos (decided below); everything else keeps the text as typed.
  const estimateScan: Scan = { t: travelScan.t };
  const estimate = extractEstimate(estimateScan);

  const hasDate = !!dt.date;
  const hasTime = dt.time !== undefined;

  // Type detection. Scores are integers (0–100) so margins compare exactly.
  const scores = new Map<CaptureType, number>();
  if (fields.url) score(scores, 'bookmark', 90);
  if (kw.bookmark) score(scores, 'bookmark', fields.url ? 95 : 90);
  if (kw.list) score(scores, 'list', 95);
  if (kw.reminder) score(scores, 'reminder', 95);
  if (kw.todo) score(scores, 'todo', 95);
  if (recurrence && !kw.reminder) {
    // A fixed weekly slot ("Mo–Fr 6 Uhr", "jeden Dienstag 16 Uhr") is an appointment, a daily
    // "8 Uhr Tabletten" stays a reminder.
    const slot = hasTime && (recurrence.byWeekday?.length || recurrence.until || endTime);
    score(scores, 'reminder', slot ? 60 : 75);
    if (hasTime) score(scores, 'event', slot ? 88 : 40);
  }
  if (money) score(scores, 'finance', kw.spend || kw.income || spentPast ? 92 : 80);
  if (money && slowRecurrence && !hasTime && !kw.invoice) score(scores, 'subscription', 92);
  if (money && kw.invoice) score(scores, 'invoice', 92);
  else if (money && kw.pay && !kw.spend && !spentPast && !kw.income && !slowRecurrence)
    score(scores, 'invoice', 90);
  else if (
    money &&
    hasDate &&
    !recurrence &&
    (kw.due || kw.dueHint) &&
    !kw.spend &&
    !spentPast &&
    !kw.income
  )
    score(scores, 'invoice', 90);
  if (kw.birthday && hasDate && !hasTime && !recurrence) score(scores, 'birthday', 93);
  if (kw.deadline && !money && !recurrence) score(scores, 'todo', 96);
  else if (kw.byDay && !money && !recurrence && !kw.reminder) score(scores, 'todo', 96);
  if (hasDate && hasTime && !recurrence) score(scores, 'event', 85);
  else if (!hasDate && hasTime && !recurrence) score(scores, 'event', 70);
  else if (hasDate && !hasTime && !recurrence && !money) {
    score(scores, 'todo', 65);
    score(scores, 'event', 50);
  }
  if (scores.size === 0) score(scores, defaultType, 75);

  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [primaryType, primaryScore] = forced ? [forced, 100] : ranked[0]!;
  const second = ranked.find(([t]) => t !== primaryType)?.[1] ?? 0;
  const needsChoice = !forced && (primaryScore < 60 || primaryScore - second < 10);

  const nowTime = fmtTime(opts.now.getHours(), opts.now.getMinutes());
  const timePassed = hasTime && dt.time! <= nowTime;

  // Date/time defaults per type – always reported through `notes`, never silent. A typed date that
  // does not exist ("31.11.") is never replaced by an assumed one: the entry stays without a date.
  let date = dt.date;
  const assume = !notes.has('invalid-date');
  if (!assume) {
    // keep the entry without a date
  } else if (primaryType === 'event' || primaryType === 'reminder') {
    if (!date && recurrence) date = startForRecurrence(recurrence, today, timePassed);
    if (!date && hasTime) {
      date = dt.time! > nowTime ? today : addDays(today, 1);
      notes.add('assumed-date');
    }
    if (!date && primaryType === 'reminder') {
      date = today;
      notes.add('assumed-date');
    }
  } else if (!date && recurrence) {
    date = startForRecurrence(recurrence, today);
  }
  if (primaryType === 'finance' && !date && assume) date = today;
  if (primaryType === 'invoice' && !date && assume) {
    date = addDays(today, 14); // a usual payment term; reported as an assumption, never silent
    notes.add('assumed-date');
  }

  if (date) fields.date = fmtDate(date);
  // „bis/spätestens <Tag> [<Uhrzeit>]“ on a ToDo: the day and its hour are a deadline (package 5b).
  if (primaryType === 'todo' && kw.byDay && date) fields.deadline = true;
  if (primaryType !== 'todo' && primaryType !== 'plan') {
    delete fields.priority;
    if (priorityTail) scan.t = `${scan.t} ${priorityTail}`;
  }
  if (dt.time !== undefined) fields.time = dt.time;
  if (primaryType === 'event' && date && !hasTime) fields.allDay = true;

  if (travel !== undefined && primaryType === 'event' && hasTime) {
    fields.travelMin = travel;
    scan.t = travelScan.t;
  }
  if (
    estimate !== undefined &&
    (primaryType === 'todo' || primaryType === 'plan' || primaryType === 'break')
  ) {
    fields.estimateMin = estimate;
    scan.t = estimateScan.t;
  }
  // A plan capture reads its day three ways: „bis/Frist“ = hard deadline, „ab“ = earliest, else a pin.
  if (plan && fields.date) {
    if (plan.due) {
      fields.hardDue = true;
      // The deadline word is said by the chip, not kept in the title („Steuer Frist 3.11.“ → „Steuer“).
      scan.t = scan.t.replace(PLAN_DUE_WORD, ' ');
    } else if (plan.from) {
      fields.startDate = fields.date;
      delete fields.date;
    } else {
      fields.pin = fields.date;
      delete fields.date;
    }
  }

  if (primaryType === 'invoice') {
    if (dunning) take(scan, DUNNING);
    // The payee, not the verb: „Stadtwerke 84,30 € zahlen“ → „Stadtwerke“.
    const payee = scan.t.replace(PAY, ' ');
    if (cleanTitle(payee)) scan.t = payee;
    if (dunning)
      fields.dunning = { level: dunning[1] ? Number(dunning[1]) : 1, date: fmtDate(today) };
  }
  fields.title =
    cleanTitle(scan.t) ||
    (fields.url ?? '') ||
    (breakWord ? cleanTitle(breakWord[1]!) : cleanTitle(text));

  const alternatives: CaptureAlternative[] = ranked
    .filter(([t, s]) => t !== primaryType && s >= 30)
    .map(([type, s]) => ({ type, confidence: s / 100 }));

  return {
    type: primaryType,
    fields,
    confidence: primaryScore / 100,
    needsChoice,
    forced: !!prefix,
    alternatives,
    notes: [...notes],
  };
}
