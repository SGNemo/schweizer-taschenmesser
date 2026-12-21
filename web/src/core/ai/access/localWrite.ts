/**
 * Writing from a local chat, stage 0 (concept `docs/features/ai-app-access.md` §4, "Writing: rule parser first"):
 * a sentence that adds, changes, deletes or marks something in a visible module allowed to write becomes the same
 * proposal `propose_actions` makes, without the model. In a chat most input is a question, so only a sentence that
 * starts like an instruction (`readsLikeCommand`) reaches the rules, and a proposal is taken only when the card could write it as it is (every op ready, its target found, no
 * assumption such as „for tomorrow“ the card cannot show). Everything else falls through to the lookup flow.
 * Nothing is written here; the chat's card confirms.
 *
 * Stage 1 (`modelOps`): a sentence that reads like an instruction but the rules could not take goes to the chat's
 * own model once, bound by the entry pipeline's grammar (`local/grammar.ts`) and prompt (`local/prompts/v1.ts`), with
 * the person's taught examples. Its answer passes the same checks as the rules' (`LOCAL_ACCEPT`, every op ready, no
 * open question); everything else still falls through to the lookup flow. Nothing leaves the device.
 */
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { parseIntent } from '@/core/ai/intent/parser';
import { aiModules, loadAiSchemas, type AiModule } from '@/core/ai/scope';
import { prepareProposal } from '@/core/ai/write/prepare';
import { DELETE_VERBS, MARK_VERBS, UPDATE_PREFIXES } from '@/core/ai/write/rules/lexicon';
import { parseWrite } from '@/core/ai/write/rules/parse';
import { LOCAL_ACCEPT, RULE_ACCEPT } from '@/core/ai/write/stages';
import type { ProposedOp, WriteProposal } from '@/core/ai/write/types';
import { availableManifests } from '@/core/modules/available';
import type { LocalGenerate } from '@/core/ai/local/lookupPlanner';
import { parseAnswer } from '@/core/ai/local/answer';
import { buildGrammar } from '@/core/ai/local/grammar';
import { systemPrompt, userMessage, withTraining } from '@/core/ai/local/prompts/v1';
import { exampleAnswer, pickTraining } from '@/core/ai/training/pick';
import type { Training } from '@/core/ai/training/schema';
import { activeTraining } from '@/core/ai/training/store';
import { now } from '@/core/time/now';
import type { VisibleSet } from './visible';

/** Folded like the rule lexicon: lowercase, no diacritics, ß → ss. */
const fold = (w: string) =>
  w.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');

/** Whole first words that start an instruction to add something („Leg …“, „Trag … ein“, „Erinnere mich …“). */
const CREATE_WORDS = new Set([
  'leg',
  'lege',
  'trag',
  'trage',
  'fug',
  'fuge',
  'notier',
  'notiere',
  'erinner',
  'erinnere',
  'plan',
  'plane',
  'buch',
  'buche',
  'neu',
  'neue',
  'neuer',
  'neues',
  'schreib',
  'schreibe',
  'setz',
  'setze',
  'pack',
  'packe',
]);
/**
 * A verb first and then one of these is a question or talk („Lösche ich …“, „Setz dich …“, „Notiere dir …“); „mich“
 * and „uns“ stay out („Erinnere mich …“).
 */
const PRONOUNS = new Set(['ich', 'du', 'wir', 'ihr', 'man', 'dich', 'dir', 'euch', 'sich']);
/** A finite verb or copula after the first word makes it a statement („Termin morgen ist doch frei“). Folded. */
const STATEMENT_VERBS = new Set([
  'ist',
  'war',
  'waren',
  'sind',
  'bin',
  'bist',
  'ware',
  'waere',
  'wird',
  'wurde',
  'steht',
  'stand',
  'passt',
  'finde',
  'fand',
  'brauche',
  'hat',
  'habe',
  'hatte',
  'kam',
  'gefallt',
  'gefaellt',
]);

/**
 * The sentence starts like an instruction to write: a module word of a writable module („Aufgabe …“, „Termin …“,
 * „Ausgabe …“) or a write verb („Leg …“, „Lösche …“, „Verschieb …“, „Hake … ab“), not followed by a pronoun, and
 * it asks nothing („?“). In a chat most input is a question, so everything else goes the lookup way; a command in
 * another form is only a missed card, never a card in place of an answer. Pure.
 */
export function readsLikeCommand(text: string, writable: readonly AiModule[]): boolean {
  const t = text.trim();
  if (!t || t.includes('?')) return false;
  const words = t
    .split(/[^\p{L}\p{N}-]+/u)
    .filter(Boolean)
    .map(fold);
  const [first = '', second = ''] = words;
  if (PRONOUNS.has(second) || words.slice(1).some((w) => STATEMENT_VERBS.has(w))) return false;
  const keywords = new Set(
    writable.flatMap((m) =>
      Object.values(m.aiSchema.actions ?? {}).flatMap((a) => (a.parse?.keywords ?? []).map(fold)),
    ),
  );
  if (keywords.has(first) || CREATE_WORDS.has(first)) return true;
  return [...DELETE_VERBS, ...UPDATE_PREFIXES, ...MARK_VERBS].some((v) => first.startsWith(v));
}

/** The date of `today` at the current time of day ("in 2 Stunden"); the same as the assistant's. */
function clockOn(today: string): Date {
  const d = new Date(now());
  const [y, m, day] = today.split('-').map(Number);
  d.setFullYear(y!, m! - 1, day!);
  return d;
}

/** Create words of every AI module outside `writable` (call after `loadAiSchemas(known)`). */
function createWordsOutside(
  known: ReturnType<typeof availableManifests>,
  writable: readonly AiModule[],
): string[] {
  const on = new Set(writable.map((m) => m.id));
  return aiModules(known)
    .filter((m) => !on.has(m.id))
    .flatMap((m) =>
      Object.values(m.aiSchema.actions ?? {}).flatMap((a) =>
        a.kind === 'create' ? (a.parse?.keywords ?? []) : [],
      ),
    );
}

interface WriteCtx {
  today: string;
  set: VisibleSet;
  database?: TaschenmesserDB;
}

/** A sentence either stage may read: something writable, an instruction, not an assistant intent (a timer …). */
function mayWrite(q: string, writable: readonly AiModule[], today: string): boolean {
  if (!q || writable.length === 0 || !readsLikeCommand(q, writable)) return false;
  return parseIntent(q, { today }).kind !== 'intent';
}

/**
 * The proposal's ops when the card can write them as they are (`prepareStored`): at least one op, at or above
 * `accept`, no hint line the card cannot show, and every op ready with its target found.
 */
async function asIs(
  proposal: WriteProposal | undefined,
  accept: number,
  ctx: WriteCtx,
  known: ReturnType<typeof availableManifests>,
): Promise<ProposedOp[] | undefined> {
  if (!proposal || proposal.confidence < accept || proposal.ops.length === 0) return undefined;
  // The card shows no hint lines: an op the stage had to assume something for goes the lookup way.
  if (proposal.ops.some((op) => (op.hints?.length ?? 0) > 0)) return undefined;
  const prepared = await prepareProposal(proposal.ops, {
    manifests: ctx.set.manifests,
    known,
    today: ctx.today,
    visible: ctx.set.ids,
    ...(ctx.database ? { database: ctx.database } : {}),
  });
  if (prepared.some((op) => !op.ready || op.needsTarget || op.error)) return undefined;
  return proposal.ops;
}

/**
 * The rules' operations for `question` in `writable` (visible and allowed to write), or `undefined`: no writable
 * module, a read question, nothing parsed, or below `RULE_ACCEPT`. Create words of every other AI module block a
 * fallback, so "Rechnung …" with invoices hidden never becomes an entry of another module.
 */
export async function ruleOps(
  question: string,
  writable: readonly AiModule[],
  ctx: WriteCtx,
): Promise<ProposedOp[] | undefined> {
  const q = question.trim();
  if (!mayWrite(q, writable, ctx.today)) return undefined;
  const known = availableManifests();
  await loadAiSchemas(known);
  const blockWords = createWordsOutside(known, writable);
  const proposal = await parseWrite(q, {
    manifests: writable,
    database: ctx.database ?? defaultDb,
    now: clockOn(ctx.today),
    today: ctx.today,
    blockWords,
  });
  return asIs(proposal, RULE_ACCEPT, ctx, known);
}

/** Longest answer the write grammar allows: 8 ops × ~50 tokens (as `local/stage.ts`). */
export const MODEL_WRITE_TOKENS = 480;

/**
 * Stage 1 for a local chat: the chat's model reads an instruction the rules could not take, bound by the write
 * grammar of `writable`, with the person's most similar taught examples. `undefined` when the sentence is no
 * instruction, the model gives nothing or an invalid answer, or the proposal is not one the card can write as it
 * is (below `LOCAL_ACCEPT`, an open question, an op not ready). One model call at most; nothing is written.
 */
export async function modelOps(
  question: string,
  writable: readonly AiModule[],
  ctx: WriteCtx & {
    generate: LocalGenerate;
    signal?: AbortSignal;
    /** The taught examples to draw from; default: the active rows of `_aiTraining`. */
    training?: () => Promise<readonly (Training & { id?: string })[]>;
  },
): Promise<ProposedOp[] | undefined> {
  const q = question.trim();
  if (!mayWrite(q, writable, ctx.today) || ctx.signal?.aborted) return undefined;
  const known = availableManifests();
  await loadAiSchemas(known);
  // As the rules' block words: „Leg eine Rechnung … an“ with invoices hidden never becomes another module's entry.
  // Matched on the word start like the rules' `keywordHit`, so „Termine“ and „Rechnungen“ count too.
  const blocked = createWordsOutside(known, writable).map(fold);
  const words = q
    .split(/[^\p{L}\p{N}-]+/u)
    .filter(Boolean)
    .map(fold);
  if (words.some((w) => blocked.some((k) => w.startsWith(k)))) return undefined;
  const rows = await (ctx.training ?? (() => activeTraining(ctx.database)))().catch(() => []);
  const examples = pickTraining(rows, q, writable).map((e) => ({
    input: e.input,
    today: e.today,
    answer: exampleAnswer(e),
  }));
  const text = await ctx.generate(
    {
      system: systemPrompt(writable),
      user: withTraining(userMessage(q, ctx.today), examples),
      grammar: buildGrammar(writable),
      maxTokens: MODEL_WRITE_TOKENS,
    },
    ctx.signal,
  );
  if (text === undefined || ctx.signal?.aborted) return undefined;
  const proposal = parseAnswer(text);
  // The model asks instead of guessing: the card cannot ask, so the sentence goes the lookup way.
  if (proposal?.question) return undefined;
  return asIs(proposal, LOCAL_ACCEPT, ctx, known);
}
