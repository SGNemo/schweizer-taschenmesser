import { useState } from 'react';
import { CopySchemaButton } from '@/core/dataapi/CopySchemaButton';
import { hasStartData, importersOf } from '@/core/dataapi/onboarding';
import { JSON_IMPORTER_ID } from '@/core/dataapi/importer';
import { StartDataButton } from '@/core/importer/StartDataButton';
import type { ModuleManifest, SettingField } from '@/core/modules/types';
import {
  loadSettingFields,
  settingFieldsFailed,
  settingFieldsOf,
  settingFieldsPending,
} from '@/core/settings/fields';
import { useSettingFields } from '@/core/settings/loadFields';
import { sameValue } from '@/core/settings/changed';
import { warningFor } from '@/core/settings/warnings';
import { useSettings } from '@/core/settings/settings';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { tOnboarding } from '@/strings.onboarding';
import { tFieldHelp } from '@/strings.settingsHelp';
import { tSettings2 } from '@/strings.settings2';
import { Button, Segmented, SelectField, SettingRow, SettingsGroup, Switch, TextField } from '@/ui';
import { SecurityNote } from './SettingExtras';
import { FoldedGroup } from './FoldedGroup';
import styles from './settings.module.css';

/** Short option lists read better as a segmented control than as a select. */
const prefersSegmented = (f: SettingField) =>
  f.type === 'select' &&
  f.options !== undefined &&
  f.options.length <= 4 &&
  f.options.every((o) => o.label.length <= 14);

export function FieldRow({
  sectionId,
  field: f,
  value,
  defaultValue,
  onChange,
}: {
  sectionId: string;
  field: SettingField;
  value: unknown;
  /** The module's default for this field: shows "Geändert · Auf Standard" while the value differs. */
  defaultValue?: unknown;
  onChange: (value: unknown) => void;
}) {
  const id = `${sectionId}--${f.key}`;
  const c = tSettings2.use().changed;
  const toast = useUiStore((st) => st.toast);
  const changed = defaultValue !== undefined && !sameValue(value, defaultValue);
  const note = warningFor(id, value);
  const helpTexts = tFieldHelp.use() as Record<string, string>;
  const help = f.help ?? helpTexts[`${sectionId.replace(/^module-/, '')}.${f.key}`];
  let control;
  if (f.type === 'boolean') {
    control = <Switch label={f.label} labelHidden checked={Boolean(value)} onChange={onChange} />;
  } else if (f.type === 'select' && prefersSegmented(f)) {
    control = (
      <Segmented
        label={f.label}
        value={String(value ?? '')}
        options={f.options ?? []}
        onChange={onChange}
      />
    );
  } else if (f.type === 'select') {
    control = (
      <SelectField
        label={f.label}
        labelHidden
        value={String(value ?? '')}
        onChange={(e) => onChange(e.target.value)}
      >
        {f.options?.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </SelectField>
    );
  } else {
    control = (
      <TextField
        label={f.label}
        labelHidden
        type={f.type === 'number' ? 'number' : 'text'}
        defaultValue={String(value ?? '')}
        onBlur={(e) => onChange(f.type === 'number' ? Number(e.target.value) : e.target.value)}
      />
    );
  }
  const reset = () => {
    const before = value;
    onChange(defaultValue);
    toast(c.resetFieldDone(f.label), { label: t.ui.undo, run: () => onChange(before) });
  };
  return (
    <>
      <SettingRow id={id} label={f.label} description={help}>
        {changed ? (
          <span className={styles.row}>
            <Button
              variant="ghost"
              size="sm"
              onClick={reset}
              title={c.resetFieldNamed(f.label)}
              data-testid={`reset-field-${id}`}
            >
              {c.field} · {c.resetField}
            </Button>
            {control}
          </span>
        ) : (
          control
        )}
      </SettingRow>
      {note ? <SecurityNote kind={note} /> : null}
    </>
  );
}

const MAX_SHOWN = 3;

/** What the closed line says for one field: "label: value", or just the label of a switch that is on; `undefined` = nothing to say. */
function fieldSummary(f: SettingField, value: unknown): string | undefined {
  if (f.type === 'boolean') return value ? f.label : undefined;
  const text =
    f.type === 'select'
      ? (f.options?.find((o) => o.value === String(value))?.label ?? '')
      : String(value ?? '');
  return text === '' ? undefined : `${f.label}: ${text}`;
}

/** The current values in field order, at most three, then "+ n". */
export function fieldsLine(fields: SettingField[], values: Record<string, unknown>): string[] {
  const all = fields.flatMap((f) => fieldSummary(f, values[f.key]) ?? []);
  const rest = all.length - MAX_SHOWN;
  return rest > 0 ? [...all.slice(0, MAX_SHOWN), t.settings.moduleGroups.more(rest)] : all;
}

/** The module's rows could not be loaded (lazy chunk): say so calmly and offer a retry, never an empty look. */
export function FieldsFailedRow({ manifest }: { manifest: ModuleManifest }) {
  const sectionId = `module-${manifest.id}`;
  const o = tSettings2.use().modulePage;
  const [busy, setBusy] = useState(false);
  // A retry that failed too is most likely a stale chunk after an update: then only a reload helps.
  const [tried, setTried] = useState(false);
  const retry = () => {
    if (busy) return;
    setBusy(true);
    void loadSettingFields([manifest]).finally(() => {
      setBusy(false);
      setTried(true);
    });
  };
  return (
    <SettingRow id={`${sectionId}--fields-failed`} label={o.fieldsFailed}>
      {tried ? (
        <Button variant="ghost" onClick={() => window.location.reload()}>
          {t.actions.reload}
        </Button>
      ) : (
        // aria-disabled, not disabled: the focused button keeps focus while the retry runs
        <Button variant="ghost" aria-disabled={busy} aria-busy={busy} onClick={retry}>
          {t.ui.retry}
        </Button>
      )}
    </SettingRow>
  );
}

/** One module's settings (declared in `manifest.settings.fields`, stored in scope `module.<id>`) plus its start-data actions. */
export function ModuleSection({ manifest }: { manifest: ModuleManifest }) {
  const { schema, defaults } = manifest.settings;
  useSettingFields(manifest); // lazy rows (core/settings/fields.ts): load now, re-render once they arrived
  const fields = settingFieldsOf(manifest);
  const [values, patch] = useSettings(`module.${manifest.id}`, schema, defaults);
  if (!values || settingFieldsPending([manifest])) return null;
  const v = values as Record<string, unknown>;
  const sectionId = `module-${manifest.id}`;
  const startData = hasStartData(manifest);
  return (
    <SettingsGroup id={sectionId} title={manifest.name}>
      {settingFieldsFailed(manifest) ? <FieldsFailedRow manifest={manifest} /> : null}
      {fields.length > 0 ? (
        <FoldedGroup
          section={sectionId}
          id="fields"
          title={t.settings.moduleGroups.fields}
          current={fieldsLine(fields, v)}
        >
          {fields.map((f) => (
            <FieldRow
              key={f.key}
              sectionId={sectionId}
              field={f}
              value={v[f.key]}
              defaultValue={defaults[f.key]}
              onChange={(value) => void patch({ [f.key]: value })}
            />
          ))}
        </FoldedGroup>
      ) : null}
      {startData ? (
        <SettingRow
          id={`${sectionId}--startdata`}
          label={tOnboarding.rowLabel}
          description={tOnboarding.rowHint}
        >
          <span className={styles.row}>
            {importersOf(manifest).some((i) => i.id === JSON_IMPORTER_ID) ? (
              <CopySchemaButton manifest={manifest} />
            ) : null}
            <StartDataButton moduleId={manifest.id} setupLink={false} />
          </span>
        </SettingRow>
      ) : null}
    </SettingsGroup>
  );
}
