/**
 * Field editing of the training ground: which fields an action takes, how a stored value shows in an
 * input and how the input becomes a value again (money in cents, tags as a list), and a one-line summary.
 */
import { enumLabel, fieldLabel, formatFieldValue } from '@/core/ai/query/format';
import type { TrainingOp } from '@/core/ai/training/schema';
import { formatMoneyInput, parseMoney } from '@/core/money';
import type { AiFieldType, ModuleManifest } from '@/core/modules/types';
import { DATE_RE } from '@/core/time/dates';
import { t } from '@/strings';
import { tAi } from '@/strings.ai';
import { aiSchemaOf } from '@/core/ai/scope';

export interface EditField {
  field: string;
  type: AiFieldType;
  label: string;
}

export const actionDef = (m: ModuleManifest | undefined, action: string) =>
  aiSchemaOf(m)?.actions?.[action];

/** The fields a create/update action may set, with their types. */
export function actionFields(m: ModuleManifest | undefined, action: string): EditField[] {
  const def = actionDef(m, action);
  if (!aiSchemaOf(m) || !def || (def.kind !== 'create' && def.kind !== 'update')) return [];
  const types = aiSchemaOf(m)!.collections[def.collection]?.fields ?? {};
  return (def.fields ?? [])
    .filter((f) => types[f] !== undefined)
    .map((f) => ({ field: f, type: types[f]!, label: fieldLabel(f) }));
}

export const actionLabel = (m: ModuleManifest, action: string): string =>
  t.aiLabels.actions[`${m.id}.${action}`] ?? actionDef(m, action)?.label ?? action;

export const enumOptions = (type: AiFieldType): string[] =>
  type.startsWith('enum:') ? type.slice(5).split('|') : [];

/** A stored value as the input shows it. */
export function toInput(type: AiFieldType, value: unknown): string {
  if (value === undefined || value === null) return '';
  if (type === 'money' && typeof value === 'number') return formatMoneyInput(value);
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return '';
  return String(value);
}

/** The input as a stored value; `undefined` = leave the field out, `null` = not readable. */
export function fromInput(type: AiFieldType, raw: string): unknown {
  const s = raw.trim();
  if (s === '') return undefined;
  switch (type) {
    case 'money':
      return parseMoney(s, { allowNegative: true }) ?? null;
    case 'num':
    case 'ts': {
      const n = Number(s.replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    }
    case 'date':
      return DATE_RE.test(s) ? s : null;
    case 'tags':
      return s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    default:
      return s;
  }
}

/** "Kalender · Termin anlegen · Titel: Zahnarzt, Datum: Fr, 2. Okt. 2026" */
export function summarizeOp(op: TrainingOp, manifests: readonly ModuleManifest[]): string {
  const m = manifests.find((x) => x.id === op.module);
  if (!m) return `${op.module} · ${op.action}`;
  const def = actionDef(m, op.action);
  const types = def ? (aiSchemaOf(m)?.collections[def.collection]?.fields ?? {}) : {};
  const values = Object.entries(op.data ?? {})
    .map(([k, v]) => {
      const shown = formatFieldValue(types[k] ?? 'text', v);
      return shown ? `${fieldLabel(k)}: ${shown}` : undefined;
    })
    .filter(Boolean);
  const target = op.target ? `„${op.target}“` : undefined;
  return [m.name, actionLabel(m, op.action), target, ...values].filter(Boolean).join(' · ');
}

export const summarize = (ops: readonly TrainingOp[], manifests: readonly ModuleManifest[]) =>
  ops.length === 0
    ? tAi.training.summaryNone
    : ops.map((o) => summarizeOp(o, manifests)).join(' + ');

export { enumLabel };
