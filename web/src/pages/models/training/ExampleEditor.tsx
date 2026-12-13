import { useState } from 'react';
import type { TrainingOp } from '@/core/ai/training/schema';
import { MAX_TRAINING_INPUT, MAX_TRAINING_OPS } from '@/core/ai/training/schema';
import type { Stage } from '@/core/ai/write/types';
import type { AiFieldType, ModuleManifest } from '@/core/modules/types';
import { tAi } from '@/strings.ai';
import {
  Button,
  Card,
  Checkbox,
  DayField,
  FormActions,
  Icon,
  IconButton,
  SelectField,
  TextArea,
  TextField,
} from '@/ui';
import {
  actionDef,
  actionFields,
  actionLabel,
  enumLabel,
  enumOptions,
  fromInput,
  toInput,
} from './fields';
import styles from './TrainingGround.module.css';
import { useLoadedAiSchemas } from '@/core/ai/loadSchemas';
import { aiSchemaOf } from '@/core/ai/scope';

/** One op while it is edited: inputs as typed; values no input can show (a repetition) are kept as they are. */
interface DraftOp {
  key: number;
  module: string;
  action: string;
  target: string;
  inputs: Record<string, string>;
  kept: Record<string, unknown>;
}

export interface ExampleDraft {
  id?: string;
  input: string;
  today: string;
  ops: TrainingOp[];
}

let nextKey = 1;

function toDraftOp(op: TrainingOp, writable: readonly ModuleManifest[]): DraftOp {
  const m = writable.find((x) => x.id === op.module);
  const fields = actionFields(m, op.action);
  const inputs: Record<string, string> = {};
  const kept: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(op.data ?? {})) {
    const f = fields.find((x) => x.field === k);
    if (f && f.type !== 'recurrence' && (typeof v !== 'object' || Array.isArray(v))) {
      inputs[k] = f.type === 'bool' ? String(Boolean(v)) : toInput(f.type, v);
    } else kept[k] = v;
  }
  return {
    key: nextKey++,
    module: op.module,
    action: op.action,
    target: op.target ?? '',
    inputs,
    kept,
  };
}

/** The ops of the draft, or `undefined` when one is not complete or a value is unreadable. */
function fromDraft(
  ops: readonly DraftOp[],
  writable: readonly ModuleManifest[],
): TrainingOp[] | undefined {
  const out: TrainingOp[] = [];
  for (const d of ops) {
    const m = writable.find((x) => x.id === d.module);
    const def = actionDef(m, d.action);
    if (!m || !def) return undefined;
    const data: Record<string, unknown> = { ...d.kept };
    for (const f of actionFields(m, d.action)) {
      const raw = d.inputs[f.field] ?? '';
      if (f.type === 'bool') {
        if (raw === 'true') data[f.field] = true;
        continue;
      }
      const v = fromInput(f.type, raw);
      if (v === null) return undefined;
      if (v !== undefined) data[f.field] = v;
    }
    out.push({
      module: d.module,
      action: d.action,
      ...(def.kind !== 'create' && d.target.trim() ? { target: d.target.trim() } : {}),
      ...(Object.keys(data).length > 0 ? { data } : {}),
    });
  }
  return out;
}

export function ExampleEditor({
  initial,
  writable,
  canSuggest,
  onSuggest,
  onSave,
  onCancel,
}: {
  initial: ExampleDraft;
  writable: readonly ModuleManifest[];
  canSuggest: boolean;
  onSuggest: (
    input: string,
    today: string,
  ) => Promise<{ ops: TrainingOp[]; stage: Stage } | undefined>;
  onSave: (draft: ExampleDraft) => Promise<void>;
  onCancel?: () => void;
}) {
  useLoadedAiSchemas(true); // lazy assistant schemas (core/ai/scope.ts): load now, re-render once they arrived
  const x = tAi.training;
  const [input, setInput] = useState(initial.input);
  const [day, setDay] = useState(initial.today);
  const [ops, setOps] = useState<DraftOp[]>(() => initial.ops.map((o) => toDraftOp(o, writable)));
  const [busy, setBusy] = useState<'suggest' | 'save' | undefined>();
  const [note, setNote] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();

  const patch = (key: number, p: Partial<DraftOp>) =>
    setOps((all) => all.map((o) => (o.key === key ? { ...o, ...p } : o)));

  async function suggest() {
    setBusy('suggest');
    setNote(undefined);
    try {
      const got = await onSuggest(input, day);
      if (got) {
        setOps(got.ops.map((o) => toDraftOp(o, writable)));
        setNote(x.suggestFrom[got.stage]);
      } else setNote(x.suggestNone);
    } finally {
      setBusy(undefined);
    }
  }

  async function save() {
    const built = fromDraft(ops, writable);
    if (!input.trim() || !built) {
      setError(x.invalid);
      return;
    }
    setError(undefined);
    setBusy('save');
    try {
      await onSave({ id: initial.id, input: input.trim(), today: day, ops: built });
    } finally {
      setBusy(undefined);
    }
  }

  const first = writable[0];
  const firstAction = first ? Object.keys(aiSchemaOf(first)?.actions ?? {})[0] : undefined;

  return (
    <Card className={styles.editor} data-testid="training-editor">
      <h2 className={styles.heading}>{initial.id ? x.editExample : x.newExample}</h2>
      <TextArea
        label={x.sentence}
        placeholder={x.sentencePlaceholder}
        value={input}
        maxLength={MAX_TRAINING_INPUT}
        rows={2}
        onChange={(e) => setInput(e.target.value)}
        data-testid="training-input"
      />
      <DayField
        label={x.day}
        hint={x.dayHint}
        value={day}
        onChange={(v: string) => setDay(v || day)}
      />
      <div className={styles.row}>
        <Button
          variant="secondary"
          disabled={!input.trim() || busy !== undefined || !canSuggest}
          onClick={() => void suggest()}
          data-testid="training-suggest"
        >
          {busy === 'suggest' ? x.suggesting : x.suggest}
        </Button>
        {note ? <span className={styles.muted}>{note}</span> : null}
      </div>

      <h3 className={styles.subheading}>{x.ops}</h3>
      {ops.length === 0 ? <p className={styles.muted}>{x.noOps}</p> : null}
      {ops.map((op) => {
        const m = writable.find((w) => w.id === op.module);
        const def = actionDef(m, op.action);
        const fields = actionFields(m, op.action);
        return (
          <fieldset key={op.key} className={styles.op} data-testid="training-op">
            <div className={styles.opHead}>
              <SelectField
                label={x.module}
                value={op.module}
                onChange={(e) => {
                  const next = writable.find((w) => w.id === e.target.value);
                  const action = Object.keys(aiSchemaOf(next)?.actions ?? {})[0] ?? '';
                  patch(op.key, { module: e.target.value, action, inputs: {}, kept: {} });
                }}
              >
                {m ? null : <option value={op.module}>{op.module}</option>}
                {writable.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label={x.action}
                value={op.action}
                onChange={(e) => patch(op.key, { action: e.target.value, inputs: {}, kept: {} })}
              >
                {def ? null : <option value={op.action}>{op.action}</option>}
                {m
                  ? Object.keys(aiSchemaOf(m)?.actions ?? {}).map((a) => (
                      <option key={a} value={a}>
                        {actionLabel(m, a)}
                      </option>
                    ))
                  : null}
              </SelectField>
              <IconButton
                label={x.removeOp}
                onClick={() => setOps((all) => all.filter((o) => o.key !== op.key))}
              >
                <Icon name="trash" size={18} />
              </IconButton>
            </div>
            {def && def.kind !== 'create' ? (
              <TextField
                label={x.target}
                value={op.target}
                onChange={(e) => patch(op.key, { target: e.target.value })}
              />
            ) : null}
            {fields.map((f) => (
              <FieldInput
                key={f.field}
                type={f.type}
                label={f.label}
                value={op.inputs[f.field] ?? ''}
                kept={op.kept[f.field] !== undefined}
                onChange={(v) => patch(op.key, { inputs: { ...op.inputs, [f.field]: v } })}
              />
            ))}
          </fieldset>
        );
      })}
      {first && firstAction && ops.length < MAX_TRAINING_OPS ? (
        <Button
          variant="secondary"
          onClick={() =>
            setOps((all) => [
              ...all,
              {
                key: nextKey++,
                module: first.id,
                action: firstAction,
                target: '',
                inputs: {},
                kept: {},
              },
            ])
          }
          data-testid="training-add-op"
        >
          <Icon name="plus" size={18} />
          {x.addOp}
        </Button>
      ) : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <FormActions>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel}>
            {x.cancel}
          </Button>
        ) : null}
        <Button
          onClick={() => void save()}
          disabled={busy !== undefined}
          data-testid="training-save"
        >
          {x.save}
        </Button>
      </FormActions>
    </Card>
  );
}

function FieldInput({
  type,
  label,
  value,
  kept,
  onChange,
}: {
  type: AiFieldType;
  label: string;
  value: string;
  kept: boolean;
  onChange: (value: string) => void;
}) {
  const x = tAi.training;
  if (type === 'recurrence') {
    return kept ? <p className={styles.muted}>{x.recurrenceKept}</p> : null;
  }
  if (type === 'bool') {
    return (
      <Checkbox
        label={label}
        checked={value === 'true'}
        onChange={(e) => onChange(String(e.target.checked))}
      />
    );
  }
  const options = enumOptions(type);
  if (options.length > 0) {
    return (
      <SelectField label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">–</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {enumLabel(o)}
          </option>
        ))}
      </SelectField>
    );
  }
  const hint = type === 'money' ? x.moneyHint : type === 'tags' ? x.tagsHint : undefined;
  return (
    <TextField
      label={label}
      hint={hint}
      value={value}
      type={type === 'date' ? 'date' : 'text'}
      inputMode={type === 'money' || type === 'num' ? 'decimal' : undefined}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
