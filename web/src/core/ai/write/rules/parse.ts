/**
 * Stage 0: German rule parser for writes (create / update / delete / transition). Free, local,
 * deterministic. Which module and action a sentence means comes from the manifests'
 * `aiSchema.actions[*].parse` hints, so a new module needs no change here. Amounts, dates, times,
 * recurrences and URLs come from the quick-capture extractors. Anything it cannot place with
 * confidence returns `undefined` and the next stage takes over.
 */
import type { TaschenmesserDB } from '@/core/db/db';
import type { AiActionDef, AiRole, ModuleManifest } from '@/core/modules/types';
import { mainCurrency } from '@/core/money';
import { extractEstimate } from '@/quickCapture/parser/estimate';
import { extractFacts, type ExtractedFacts } from '@/quickCapture/parser/extract';
import { fold } from '../../text';
import { aiModules, type AiModule, loadAiSchemas } from '../../scope';
import { findTarget, withinOneEdit } from '../targets';
import type { ProposalHint, ProposedOp, WriteProposal } from '../types';
import {
  DELETE_VERBS,
  EDGE_FILLERS,
  isCreateWord,
  isUpdateWord,
  MARK_VERBS,
  isSearchStart,
  POLITE,
} from './lexicon';
import { looksLikeErrand, settleClock } from './clock';

export interface RuleContext {
  manifests: readonly ModuleManifest[];
  database: TaschenmesserDB;
  now: Date;
  /** 'YYYY-MM-DD' */
  today: string;
  /** The module the user is in: default target for a sentence without a module word. */
  preferModule?: string;
  /**
   * Module words of modules that are off or cannot be written: a sentence containing one is never
   * turned into an entry of another module by a fallback ("Rechnung …" with invoices switched off).
   */
  blockWords?: readonly string[];
}

const MAX_SEGMENTS = 8;

interface Word {
  raw: string;
  /** folded, letters/digits/hyphen only */
  n: string;
}

const toWords = (s: string): Word[] =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({ raw, n: fold(raw).replace(/[^a-z0-9-]/g, '') }));

/** Verbs that add text to an entry instead of changing a value (folded, like the other prefixes). */
const APPEND_VERBS = ['erganz'];
const startsWithAny = (w: Word, list: readonly string[]): boolean =>
  w.n.length > 0 && list.some((v) => w.n.startsWith(v));

interface ActionRef {
  manifest: AiModule;
  id: string;
  def: AiActionDef;
}

function actionsOf(manifests: readonly ModuleManifest[], kind: AiActionDef['kind']): ActionRef[] {
  return aiModules(manifests).flatMap((manifest) =>
    Object.entries(manifest.aiSchema.actions ?? {})
      .filter(([, def]) => def.kind === kind)
      .map(([id, def]) => ({ manifest, id, def })),
  );
}

const fk = (list: readonly string[]): string[] => list.map(fold);

/** Words that name the collection an action works on ("rechnung", "abo"). */
function nounsOf(ref: ActionRef): string[] {
  const { manifest, def } = ref;
  const create = Object.values(manifest.aiSchema.actions ?? {}).filter(
    (a) => a.kind === 'create' && a.collection === def.collection,
  );
  const nouns = create.flatMap((a) => fk(a.parse?.keywords ?? []));
  nouns.push(fold(manifest.aiSchema.collections[def.collection]!.label));
  return [...new Set(nouns)];
}

/** Longest keyword the word starts with (0 = no match). */
const keywordHit = (w: Word, keywords: readonly string[], compound = false): number => {
  if (w.n.length === 0) return 0;
  const exact = Math.max(0, ...keywords.filter((k) => w.n.startsWith(k)).map((k) => k.length));
  if (exact > 0) return exact;
  // Compounds end in their head noun ("Mietvertrag", "Hausratversicherung").
  const tail = !compound
    ? 0
    : Math.max(
        0,
        ...keywords
          .filter((k) => k.length >= 6 && w.n.length > k.length && w.n.endsWith(k))
          .map((k) => k.length - 2),
      );
  if (tail > 0) return tail;
  // One typo in a longer module word ("Rechnug", "Aufgbe") still counts, slightly weaker.
  const fuzzy = keywords.filter(
    (k) =>
      k.length >= 5 &&
      w.n.length >= 5 &&
      (withinOneEdit(w.n.slice(0, k.length), k) || withinOneEdit(w.n.slice(0, k.length - 1), k)),
  );
  return Math.max(0, ...fuzzy.map((k) => k.length - 1));
};

/** "Stadtwerke-Rechnung" → ["Stadtwerke", "Rechnung"]; other words stay whole. */
const splitCompound = (w: Word, nouns: readonly string[]): Word[] => {
  if (!w.raw.includes('-')) return [w];
  const parts = w.raw.split('-').filter(Boolean);
  if (!parts.some((p) => keywordHit({ raw: p, n: fold(p) }, nouns) > 0)) return [w];
  return parts.map((p) => ({ raw: p, n: fold(p).replace(/[^a-z0-9-]/g, '') }));
};

function trimEdges(words: Word[]): Word[] {
  let from = 0;
  let to = words.length;
  while (from < to && EDGE_FILLERS.has(words[from]!.n)) from++;
  while (to > from && EDGE_FILLERS.has(words[to - 1]!.n)) to--;
  return words.slice(from, to);
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const joinWords = (words: Word[]): string =>
  cap(
    trimEdges(words)
      .map((w) => w.raw)
      .join(' ')
      .replace(/^[\s,;:–-]+|[\s,;:–-]+$/gu, '')
      .trim(),
  );

function fieldFor(ref: ActionRef, role: AiRole, startDateHint = false): string | undefined {
  const { manifest, def } = ref;
  const fields = def.fields ?? [];
  const schema = manifest.aiSchema.collections[def.collection]!;
  const explicit = def.parse?.roles?.[role];
  if (explicit) return explicit;
  const first = (pred: (f: string, type: string) => boolean): string | undefined =>
    fields.find((f) => pred(f, schema.fields[f] ?? ''));
  switch (role) {
    case 'title':
      return fields.includes(schema.titleField) ? schema.titleField : undefined;
    case 'amount':
      return first((_, t) => t === 'money');
    case 'date': {
      if (startDateHint && fields.includes('startDate')) return 'startDate';
      const df = schema.dateField;
      if (df && fields.includes(df) && schema.fields[df] === 'date') return df;
      return first((_, t) => t === 'date');
    }
    case 'startDate':
      return fields.includes('startDate') ? 'startDate' : undefined;
    case 'time':
      return first((f) => f === 'startTime' || f === 'time');
    case 'recurrence':
      return first((_, t) => t === 'recurrence');
    case 'note':
      return first((f) => f === 'note' || f === 'body');
    case 'url':
      return first((f) => f === 'url');
    case 'quantity':
      return first((f) => f === 'count' || f === 'quantity');
    case 'estimate':
      // Only an explicit role: a minutes field is never guessed from its type.
      return undefined;
  }
}

const QUANTITY_RE = /(?<![\d.,])(\d{1,3})\s?(?:x|stk\.?|stuck|stück|stueck|mal)(?![\p{L}])/iu;
const LEADING_QUANTITY_RE = /^\s*(\d{1,3})\s?x\s+/iu;
/**
 * A plain whole number („Döner 650“): read only for an action that maps `quantity` to a number field explicitly,
 * and only when it is the one number left – never a clock time („12 Uhr“, „12:30“) or a distance in time
 * („vor 2 Tagen“); two candidates („2 Brötchen 300“) are no guess, the preview then asks.
 */
const BARE_QUANTITY_RE =
  /(?<![\d.,:])(\d{1,5})(?![\d.,:])(?!\s*(?:uhr|tag|tage|tagen|woche|wochen|monat|monate|monaten|jahr|jahre|jahren|min|minuten|std|stunde|stunden|h)(?![\p{L}]))/giu;
const singleBare = (text: string): RegExpExecArray | null => {
  const all = [...text.matchAll(BARE_QUANTITY_RE)];
  return all.length === 1 ? (all[0] as RegExpExecArray) : null;
};

/** Copies extracted facts into the fields of the action (by role). */
function fillData(
  ref: ActionRef,
  facts: ExtractedFacts,
  extra: { title?: string; quantity?: string; estimate?: number; startDateHint: boolean },
): Record<string, unknown> {
  const { def, manifest } = ref;
  const schema = manifest.aiSchema.collections[def.collection]!;
  const data: Record<string, unknown> = {};
  const put = (role: AiRole, value: unknown, startDateHint = false): void => {
    if (value === undefined || value === '') return;
    const field = fieldFor(ref, role, startDateHint);
    if (field && data[field] === undefined) data[field] = value;
  };
  put('title', extra.title);
  put('amount', facts.amountMinor);
  let date = facts.date;
  if (date && ref.def.parse?.pastDates && facts.notes.includes('rolled-year')) {
    date = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
  }
  put('date', date, extra.startDateHint);
  put('time', facts.time);
  put('recurrence', facts.recurrence);
  put('url', facts.url);
  put('estimate', extra.estimate);
  const quantityField = fieldFor(ref, 'quantity');
  put(
    'quantity',
    extra.quantity !== undefined && schema.fields[quantityField ?? ''] === 'num'
      ? Number(extra.quantity)
      : extra.quantity,
  );
  const kindType = schema.fields.kind;
  if (facts.kind && kindType?.startsWith('enum:') && def.fields?.includes('kind')) {
    if (kindType.slice(5).split('|').includes(facts.kind)) data.kind = facts.kind;
  }
  return data;
}

function applyDefaults(ref: ActionRef, data: Record<string, unknown>, today: string): void {
  for (const [field, value] of Object.entries(ref.def.parse?.defaults ?? {})) {
    if (data[field] === undefined) data[field] = value === '@today' ? today : value;
  }
}

/** Enum fields chosen by words ("Kühlschrank" → place = fridge). Returns the words used. */
function applyValueWords(
  ref: ActionRef,
  words: Word[],
  data: Record<string, unknown>,
): Set<string> {
  const used = new Set<string>();
  for (const [field, byValue] of Object.entries(ref.def.parse?.values ?? {})) {
    for (const [value, list] of Object.entries(byValue)) {
      const keys = fk(list);
      const hit = words.find((w) => keywordHit(w, keys, true) > 0);
      if (hit) {
        data[field] = value;
        used.add(hit.n);
        break;
      }
    }
  }
  return used;
}

const asciiAb = /^(?:ab|seit|von|beginnend)$/;

/** The document says "ab 1.11." – a start date, not a due date. */
const hasStartCue = (rest: string): boolean => toWords(rest).some((w) => asciiAb.test(w.n));

/**
 * Reminders by sentence: an errand with a time but no module word ("in 20 Minuten Pizza rausnehmen",
 * "morgen früh um 8 an Zahnarzt anrufen") is a reminder, and its clock time is settled from `now`
 * ("um 3" → 15:00, a time that is over → tomorrow).
 */
function refineReminder(
  ref: ActionRef,
  data: Record<string, unknown>,
  facts: ExtractedFacts,
  ctx: RuleContext,
  title: string,
  fallbackUsed: boolean,
): ProposalHint[] {
  const schema = ref.manifest.aiSchema.collections[ref.def.collection]!;
  const kinds = schema.fields.kind?.startsWith('enum:')
    ? schema.fields.kind.slice(5).split('|')
    : [];
  if (!kinds.includes('reminder') || !ref.def.fields?.includes('kind')) return [];
  if (data.kind === undefined && fallbackUsed && (facts.relative || looksLikeErrand(title, fold))) {
    data.kind = 'reminder';
  }
  if (data.kind !== 'reminder' || !facts.time) return [];
  const settled = settleClock(
    { date: facts.date, time: facts.time, twelveHour: facts.twelveHour, relative: facts.relative },
    ctx.now,
    ctx.today,
  );
  data.startTime = settled.time;
  if (settled.rolled && settled.date) data.startDate = settled.date;
  return settled.rolled ? ['rolled-day'] : [];
}

async function segmentToOp(
  segment: string,
  ctx: RuleContext,
): Promise<{ ops: ProposedOp[]; confidence: number } | undefined> {
  const words = toWords(segment);
  while (words.length > 0 && POLITE.includes(words[0]!.n)) words.shift();
  if (words.length === 0) return undefined;
  if (isSearchStart(words[0]!.n)) return undefined;

  // "Sag den Zahnarzt ab", "Nimm Milch von der Einkaufsliste"
  const isDelete =
    words.some((w) => startsWithAny(w, DELETE_VERBS)) ||
    (words.some((w) => /^sag/.test(w.n)) && words[words.length - 1]!.n === 'ab') ||
    (words.some((w) => /^nimm|^nehm/.test(w.n)) &&
      words.some((w) => /^(?:von|vom|aus)$/.test(w.n)));
  const isUpdate = !isDelete && words.some((w) => isUpdateWord(w.n));
  const hasCreateVerb = words.some((w) => isCreateWord(w.n));
  const now = ctx.now;
  // "fällig 31.11.": a date that does not exist is no rule answer; never fall back to today (X20).
  const check = extractFacts(segment, { now });
  if (check.notes.includes('invalid-date')) return undefined;
  // "12 USD": a booking in another currency than the main one is no rule answer, never booked into the main
  // account (X21).
  if (check.currency && check.currency !== mainCurrency()) return undefined;

  const dropVerbs = (list: Word[], verbs: readonly string[]): Word[] =>
    list.filter((w) => !startsWithAny(w, verbs));

  /* ---------------- delete ---------------- */
  if (isDelete) {
    return forTarget(
      dropVerbs(words, [...DELETE_VERBS, 'sag', 'nimm', 'nehm']).filter(
        (w, i, all) => !(w.n === 'ab' && i === all.length - 1),
      ),
      actionsOf(ctx.manifests, 'delete'),
      ctx,
      (ref, target) => ({
        module: ref.manifest.id,
        action: ref.id,
        target: { title: target },
      }),
    );
  }

  /* ---------------- update ---------------- */
  // "Notiz: WLAN Passwort ändern": a colon after the module word makes the rest the title.
  const colonEntry = words[0]!.raw.endsWith(':');
  if (isUpdate && !colonEntry) {
    const body = words.filter((w) => !isUpdateWord(w.n));
    const joined = body.map((w) => w.raw).join(' ');
    let m = /^(.*?)\s+(?:auf|zu|in|nach|um)\s+(.+)$/iu.exec(joined);
    if (!m) {
      // "Die Aufgabe Wohnung putzen bis 10.10. verschieben": the new value hangs behind bis/am/ab.
      m = /^(.*?)\s+((?:bis|am|ab|zum)\s+.+)$/iu.exec(joined);
      if (m && extractFacts(m[2]!, { now }).date === undefined) m = null;
    }
    if (!m) return undefined;
    const left = toWords(m[1]!);
    // "Ergänze die Notiz X um …": the text is added to the entry (the note role), not a rename.
    const appends = words.some((w) => startsWithAny(w, APPEND_VERBS));
    return forTarget(left, actionsOf(ctx.manifests, 'update'), ctx, (ref, target) => {
      if (appends) {
        const field = fieldFor(ref, 'note');
        const text = joinWords(toWords(m[2]!));
        return field && text
          ? {
              module: ref.manifest.id,
              action: ref.id,
              target: { title: target },
              data: { [field]: text },
            }
          : undefined;
      }
      // A bare number is only an amount where the collection has one ("Gartenplan 2027" is a name).
      const facts = extractFacts(m[2]!, { now, bareAmount: Boolean(fieldFor(ref, 'amount')) });
      const valueRest = joinWords(toWords(facts.rest));
      const data = fillData(ref, facts, { title: valueRest || undefined, startDateHint: false });
      // Only a rename when no other fact was given.
      if (valueRest && Object.keys(data).length > 1) delete data[fieldFor(ref, 'title') ?? ''];
      return Object.keys(data).length === 0
        ? undefined
        : { module: ref.manifest.id, action: ref.id, target: { title: target }, data };
    });
  }

  /* ---------------- update as a statement ("Das Abo Spotify kostet jetzt 11,99") ---------------- */
  const statement =
    /^(.*?)\s+(?:(?:kostet|kosten|beträgt|betraegt|ist|sind)\s+(?:jetzt|nun|inzwischen|neuerdings)|war|waren)\s+(.+)$/iu.exec(
      segment,
    );
  if (statement && !isDelete) {
    const left = toWords(statement[1]!);
    const found = await forTarget(
      left,
      actionsOf(ctx.manifests, 'update'),
      ctx,
      (ref, target) => {
        const facts = extractFacts(statement[2]!, {
          now,
          bareAmount: Boolean(fieldFor(ref, 'amount')),
        });
        const data = fillData(ref, facts, { startDateHint: false });
        return Object.keys(data).length === 0
          ? undefined
          : { module: ref.manifest.id, action: ref.id, target: { title: target }, data };
      },
      { requireMatch: true },
    );
    if (found) return found;
  }

  /* ---------------- transition ("… bezahlt", "… erledigt") ---------------- */
  const transitions = actionsOf(ctx.manifests, 'transition').filter((ref) =>
    words.some((w) => keywordHit(w, fk(ref.def.parse?.keywords ?? [])) > 0),
  );
  const facts0 = extractFacts(segment, { now });
  if (transitions.length > 0 && facts0.amountMinor === undefined) {
    const stateWords = new Set(transitions.flatMap((ref) => fk(ref.def.parse?.keywords ?? [])));
    const rest = words.filter(
      (w) => keywordHit(w, [...stateWords]) === 0 && !startsWithAny(w, MARK_VERBS),
    );
    const found = await forTarget(
      rest,
      transitions,
      ctx,
      (ref, target) => ({
        module: ref.manifest.id,
        action: ref.id,
        target: { title: target },
      }),
      { requireMatch: true },
    );
    if (found) return found;
  }

  /* ---------------- create ---------------- */
  const creates = actionsOf(ctx.manifests, 'create');
  let best: { ref: ActionRef; hit: number } | undefined;
  let tie = false;
  const hasAmount = facts0.amountMinor !== undefined;
  for (const ref of creates) {
    const keys = fk(ref.def.parse?.keywords ?? []);
    let hit = Math.max(0, ...words.map((w) => keywordHit(w, keys, true)));
    if (hit === 0) continue;
    // The module word usually opens the sentence ("Aufgabe Steuer-Unterlagen sortieren").
    if (keywordHit(words[0]!, keys) > 0) hit += 5;
    // "Versicherung 89 €" is a booking, not a document: an amount favours collections that have one.
    if (hasAmount) hit += fieldFor(ref, 'amount') ? 4 : -4;
    if (!best || hit > best.hit) {
      best = { ref, hit };
      tie = false;
    } else if (hit === best.hit && ref.manifest.id !== best.ref.manifest.id) tie = true;
  }
  const preferred =
    !best && ctx.preferModule ? creates.find((r) => r.manifest.id === ctx.preferModule) : undefined;
  if (preferred) best = { ref: preferred, hit: 0 };
  // No module word: the signal in the sentence decides (a link, a clock time, an amount, a date).
  let fallbackUsed = false;
  const blocked = (ctx.blockWords ?? []).map(fold);
  if (!best && !words.some((w) => keywordHit(w, blocked) > 0)) {
    const has = {
      url: facts0.url !== undefined,
      dateTime:
        facts0.time !== undefined && (facts0.date !== undefined || facts0.recurrence !== undefined),
      amount: hasAmount,
      date: facts0.date !== undefined && (hasCreateVerb || words.length >= 3),
    };
    for (const signal of ['url', 'dateTime', 'amount', 'date'] as const) {
      if (!has[signal]) continue;
      const candidates = creates.filter((r) => r.def.parse?.fallback === signal);
      if (candidates.length === 1) {
        best = { ref: candidates[0]!, hit: 0 };
        fallbackUsed = true;
        break;
      }
    }
  }
  if (!best || tie) return undefined;
  const ref = best.ref;

  const keys = fk(ref.def.parse?.keywords ?? []);
  const nounWords = nounsOf(ref);
  // "Stadtwerke-Rechnung" → two words, then the noun goes.
  let rest = words.flatMap((w) => splitCompound(w, nounWords));
  rest = rest.filter(
    (w) => keywordHit(w, keys) === 0 && keywordHit(w, nounWords) === 0 && !isCreateWord(w.n),
  );
  let text = rest.map((w) => w.raw).join(' ');
  let quantity: string | undefined;
  const explicitQuantity = ref.def.parse?.roles?.quantity;
  const bareQuantity =
    explicitQuantity !== undefined &&
    ref.manifest.aiSchema.collections[ref.def.collection]?.fields[explicitQuantity] === 'num';
  if (ref.def.fields?.some((f) => f === 'count' || f === 'quantity') || bareQuantity) {
    const q =
      QUANTITY_RE.exec(text) ??
      LEADING_QUANTITY_RE.exec(text) ??
      (bareQuantity ? singleBare(text) : null);
    if (q) {
      quantity = q[1];
      text = text.replace(q[0], ' ');
    }
  }
  const facts = extractFacts(text, { now, bareAmount: Boolean(fieldFor(ref, 'amount')) });
  // An effort („2 Std“, „zwei Stunden“) for an action with an estimate field (ToDos): the quick-capture
  // extractor reads it after the dates and times are gone, and the words leave the title.
  let estimate: number | undefined;
  if (fieldFor(ref, 'estimate')) {
    const scan = { t: facts.rest };
    estimate = extractEstimate(scan);
    if (estimate !== undefined) facts.rest = scan.t;
  }
  const restWords = toWords(facts.rest);
  const startHint = hasStartCue(facts.rest);
  const data0: Record<string, unknown> = {};
  const used = applyValueWords(ref, words, data0);
  let titleWords = restWords.filter((w) => !used.has(w.n));
  if (titleWords.every((w) => EDGE_FILLERS.has(w.n))) titleWords = restWords; // keep something
  let titles = [joinWords(titleWords)];
  if (ref.def.parse?.splitItems) {
    titles = titleWords
      .map((w) => w.raw)
      .join(' ')
      .split(/\s*(?:,|\+|\bund\b|&)\s*/iu)
      .map((t) => joinWords(toWords(t)))
      .filter(Boolean);
  }
  titles = titles.filter(Boolean);
  const titleField = fieldFor(ref, 'title');
  const noTitleNeeded = !titleField || !(ref.def.required ?? []).includes(titleField);
  // "Erinner mich um 15 Uhr": a reminder without a title; the preview asks for it.
  const askTitle = data0.kind === 'reminder' && facts.time !== undefined;
  if (titles.length === 0 && !noTitleNeeded && !askTitle) return undefined;
  if (titles.length === 0) titles = [''];

  // A bare noun with nothing else is a search ("Rechnungen"), a noun with a title is not.
  const hasFacts =
    Object.keys(data0).length > 0 ||
    facts.amountMinor !== undefined ||
    facts.date !== undefined ||
    facts.time !== undefined ||
    facts.recurrence !== undefined ||
    facts.url !== undefined;
  const firstIsNoun = keywordHit(words[0]!, keys) > 0 || keywordHit(words[0]!, nounWords) > 0;
  const nounLast = keywordHit(words[words.length - 1]!, keys) > 0 && words.length >= 3;
  // A sentence with a module word, a link, a clock time … around a long free text is not one entry.
  if (fallbackUsed && titleWords.length > 5) return undefined;
  // "Der Strom kostet ab November 95 Euro" states a price; it is no booking.
  if (fallbackUsed && words.some((w) => /^(?:kostet|kosten|betraegt|wird|wurde)$/.test(w.n)))
    return undefined;
  const signal =
    nounLast ||
    hasCreateVerb ||
    hasFacts ||
    firstIsNoun ||
    ref.def.parse?.splitItems ||
    Boolean(preferred) ||
    fallbackUsed;
  if (!signal) return undefined;
  // "Rechnungen …", "Termine nächste Woche": a plural noun names a collection – that is a search.
  const w0 = words[0]!;
  if (
    !hasCreateVerb &&
    firstIsNoun &&
    keys.some((k) => w0.n.startsWith(k) && /^(?:e|en|n|s)$/.test(w0.n.slice(k.length)))
  )
    return undefined;
  // "Rechnung Stadtwerke" is a search; "Notiz Idee für den Garten" or "Milch auf die Einkaufsliste"
  // is not: a leading noun needs more than one more word, a trailing noun is a clear target.
  const content = words.filter(
    (w) => !EDGE_FILLERS.has(w.n) && keywordHit(w, keys) === 0 && keywordHit(w, nounWords) === 0,
  ).length;
  const colon = w0.raw.endsWith(':'); // "Notiz: Wlan neu starten" is clearly an entry
  if (!hasCreateVerb && !hasFacts && firstIsNoun && content <= 1 && !colon) return undefined;

  const ops = titles.map((title) => {
    const data = fillData(ref, facts, { title, quantity, estimate, startDateHint: startHint });
    Object.assign(data, data0);
    const hints = refineReminder(ref, data, facts, ctx, title, fallbackUsed);
    applyDefaults(ref, data, ctx.today);
    return {
      module: ref.manifest.id,
      action: ref.id,
      data,
      ...(hints.length > 0 ? { hints } : {}),
    };
  });
  return { ops, confidence: 0.9 };
}

/**
 * Update/delete/transition: finds the entry a sentence talks about. Nouns narrow the collections;
 * without a noun every collection with that action is searched. `requireMatch` = fall through when
 * no entry matches (transitions: "bezahlt" may also be a new booking).
 */
async function forTarget(
  words: Word[],
  refs: ActionRef[],
  ctx: RuleContext,
  build: (ref: ActionRef, target: string) => ProposedOp | undefined,
  opts: { requireMatch?: boolean } = {},
): Promise<{ ops: ProposedOp[]; confidence: number } | undefined> {
  if (refs.length === 0) return undefined;
  const withNouns = refs.map((ref) => ({ ref, nouns: nounsOf(ref) }));
  const flat = words.flatMap((w) =>
    splitCompound(
      w,
      withNouns.flatMap((x) => x.nouns),
    ),
  );
  const narrowed = withNouns.filter((x) => flat.some((w) => keywordHit(w, x.nouns) > 0));
  const pool = narrowed.length > 0 ? narrowed : withNouns;
  const allNouns = pool.flatMap((x) => x.nouns);
  const target = joinWords(flat.filter((w) => keywordHit(w, allNouns) === 0));
  if (!target) return undefined;

  const hits: { ref: ActionRef; exact: boolean }[] = [];
  for (const { ref } of pool) {
    const schema = ref.manifest.aiSchema.collections[ref.def.collection]!;
    const found = await findTarget(
      ctx.database,
      ref.manifest.id,
      ref.def.collection,
      schema.titleField,
      target,
    );
    if (found.match || found.candidates.length > 0) hits.push({ ref, exact: Boolean(found.match) });
  }
  if (hits.length === 1) {
    const op = build(hits[0]!.ref, target);
    return op ? { ops: [op], confidence: hits[0]!.exact ? 0.9 : 0.7 } : undefined;
  }
  if (hits.length > 1) return undefined; // the same name in several modules: let a stronger stage look
  if (opts.requireMatch || narrowed.length !== 1) return undefined;
  // Named collection but no such entry: the preview will say so – for free (for short names only).
  if (target.split(/\s+/).length > 4) return undefined;
  const op = build(narrowed[0]!.ref, target);
  return op ? { ops: [op], confidence: 0.7 } : undefined;
}

/** Splits one input into sentences: lines and semicolons. */
export const splitSegments = (text: string): string[] =>
  text
    .split(/\n|;/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX_SEGMENTS);

export async function parseWrite(
  text: string,
  ctx: RuleContext,
): Promise<WriteProposal | undefined> {
  const segments = splitSegments(text);
  if (segments.length === 0) return undefined;
  await loadAiSchemas(ctx.manifests);
  const ops: ProposedOp[] = [];
  let confidence = 1;
  for (const segment of segments) {
    const r = await segmentToOp(segment, ctx);
    if (!r) return undefined;
    ops.push(...r.ops);
    confidence = Math.min(confidence, r.confidence);
  }
  return { ops, stage: 'rule', confidence };
}
