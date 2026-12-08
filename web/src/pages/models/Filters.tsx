import type { CatalogueModel } from '@/core/ai/local/catalogue';
import type { Fit } from '@/core/ai/local/fit';
import { tAi } from '@/strings.ai';
import { useState } from 'react';
import { Chip, Chips, Icon, Switch } from '@/ui';
import styles from './ModelsHub.module.css';

export type SizeFilter = 'all' | 'small' | 'medium' | 'large';
export type PurposeFilter = 'all' | CatalogueModel['purpose'][number];
export type GermanFilter = 'all' | 'good' | 'ok';

export interface ModelFilters {
  size: SizeFilter;
  purpose: PurposeFilter;
  german: GermanFilter;
  fitsOnly: boolean;
}

export const NO_FILTERS: ModelFilters = {
  size: 'all',
  purpose: 'all',
  german: 'all',
  fitsOnly: false,
};

const GIB = 1024 ** 3;

/** Does `model` pass the filters? `fit` is its device fit (for "Nur passende"). */
export function passes(model: CatalogueModel, fit: Fit, f: ModelFilters): boolean {
  const gb = model.bytes / GIB;
  if (f.size === 'small' && gb > 2) return false;
  if (f.size === 'medium' && (gb <= 2 || gb > 4)) return false;
  if (f.size === 'large' && gb <= 4) return false;
  if (f.purpose !== 'all' && !model.purpose.includes(f.purpose)) return false;
  if (f.german === 'good' && model.german !== 'good') return false;
  if (f.german === 'ok' && model.german === 'basic') return false;
  if (f.fitsOnly && fit !== 'good' && fit !== 'tight') return false;
  return true;
}

function Group<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.filterGroup}>
      <span className={styles.filterLabel} aria-hidden="true">
        {label}
      </span>
      <Chips label={label}>
        {options.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            selected={value === o.value}
            onClick={() => onChange(o.value)}
          />
        ))}
      </Chips>
    </div>
  );
}

/** How many filters differ from `NO_FILTERS`. */
export function activeFilters(f: ModelFilters): number {
  return (Object.keys(NO_FILTERS) as (keyof ModelFilters)[]).filter((k) => f[k] !== NO_FILTERS[k])
    .length;
}

/**
 * The filters of "Finden", folded under one summary that counts the active ones (closed at first: nine
 * models need no filter to be seen). Inside: one single choice per group, "Nur passende" on its own row.
 */
export function Filters({
  value,
  onChange,
}: {
  value: ModelFilters;
  onChange: (next: ModelFilters) => void;
}) {
  const m = tAi.models;
  const f = m.filter;
  const [open, setOpen] = useState(false);
  const active = activeFilters(value);
  return (
    <details
      className={styles.filterFold}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      data-testid="models-filters"
    >
      <summary aria-expanded={open}>
        {active > 0 ? f.active(active) : f.title}
        <Icon name="chevronDown" size={16} />
      </summary>
      <div className={styles.filters}>
        <Group<SizeFilter>
          label={f.size}
          value={value.size}
          options={[
            { value: 'all', label: f.all },
            { value: 'small', label: f.sizeSmall },
            { value: 'medium', label: f.sizeMedium },
            { value: 'large', label: f.sizeLarge },
          ]}
          onChange={(size) => onChange({ ...value, size })}
        />
        <Group<PurposeFilter>
          label={f.purpose}
          value={value.purpose}
          options={[
            { value: 'all', label: f.all },
            { value: 'chat', label: m.purpose.chat! },
            { value: 'entry', label: m.purpose.entry! },
            { value: 'light', label: m.purpose.light! },
          ]}
          onChange={(purpose) => onChange({ ...value, purpose })}
        />
        <Group<GermanFilter>
          label={f.german}
          value={value.german}
          options={[
            { value: 'all', label: f.all },
            { value: 'good', label: m.german.good! },
            { value: 'ok', label: m.german.ok! },
          ]}
          onChange={(german) => onChange({ ...value, german })}
        />
        <div className={styles.filterSwitch}>
          <Switch
            label={f.fitsOnly}
            checked={value.fitsOnly}
            onChange={(fitsOnly) => onChange({ ...value, fitsOnly })}
          />
        </div>
      </div>
    </details>
  );
}
