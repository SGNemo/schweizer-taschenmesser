/**
 * What the model gets up front about a visible set – no user data: an index (one line per module) and the compact
 * schema text of the modules with an `aiSchema` (the palette assistant's own format, `core/ai/prompt.ts`). The
 * schema goes inline while it stays small; otherwise the model reads one module's schema at a time
 * (`describe_module`). The local model always reads on demand.
 */
import { buildActionText, buildSchemaText } from '@/core/ai/prompt';
import { aiSchemaOf, type AiModule } from '@/core/ai/scope';
import type { ModuleManifest } from '@/core/modules/types';
import type { VisibleSet } from './visible';

/** Inline schema text for all visible modules while its estimate stays below this many tokens. */
export const INLINE_SCHEMA_TOKENS = 900;

/** Rough token estimate used throughout the layer: characters / 3.5. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3.5);

/** `id: description` – the `aiSchema` description, the manifest description for `chatContext`-only modules. */
export function indexLine(m: ModuleManifest): string {
  return `${m.id}: ${aiSchemaOf(m)?.description ?? m.description}`;
}

/** One line per visible module. */
export function buildIndexText(set: VisibleSet): string {
  return set.manifests.map(indexLine).join('\n');
}

/** Schema text of one module, with its action list when it is writable (what `describe_module` returns). */
export function moduleSchemaText(m: AiModule, writable = false): string {
  const schema = buildSchemaText([m]);
  const actions = writable && Object.keys(m.aiSchema.actions ?? {}).length > 0;
  return actions
    ? `${schema}\n  actions: ${buildActionText([m], false).slice(m.id.length + 2)}`
    : schema;
}

export interface Upfront {
  /** Index lines of the modules not covered by `schema` (all of them when the schema is on demand). */
  index: string;
  /** Inline schema text of all query modules; empty when it is on demand. */
  schema: string;
  /** Actions of the writable modules (only with writes and an inline schema). */
  actions: string;
  /** The schema is read with `describe_module`. */
  onDemand: boolean;
}

/**
 * The up-front text for a visible set. `onDemand` forces the index-only form (local model); `writable` are the
 * modules `propose_actions` may name.
 */
export function buildUpfront(
  set: VisibleSet,
  opts: { onDemand?: boolean; writable?: readonly AiModule[] } = {},
): Upfront {
  const writable = opts.writable ?? [];
  const schema = buildSchemaText(set.query);
  const actions = writable.length > 0 ? buildActionText(writable) : '';
  const fits = estimateTokens(`${schema}\n${actions}`) < INLINE_SCHEMA_TOKENS;
  if (set.query.length > 0 && fits && !opts.onDemand) {
    const inSchema = new Set(set.query.map((m) => m.id));
    return {
      index: set.manifests
        .filter((m) => !inSchema.has(m.id))
        .map(indexLine)
        .join('\n'),
      schema,
      actions,
      onDemand: false,
    };
  }
  return { index: buildIndexText(set), schema: '', actions: '', onDemand: set.query.length > 0 };
}
