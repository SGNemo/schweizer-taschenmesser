import { useState } from 'react';
import { CURRENCY_CHOICES, isCurrencyCode } from '@/core/money';
import { t } from '@/strings';
import { SelectField, TextField } from './Fields';

const OTHER = 'other';

/**
 * Currency of an account or invoice (or the main currency): a short list plus "Andere …" for any other ISO 4217 code. The
 * value is always the code; the parent checks it with `isCurrencyCode` before saving.
 */
export function CurrencyField({
  label,
  value,
  onChange,
  labelHidden,
  hint = t.money.currencyHint,
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  labelHidden?: boolean;
  /** Defaults to "nothing is converted"; `null` shows none. */
  hint?: string | null;
}) {
  const known = (CURRENCY_CHOICES as readonly string[]).includes(value);
  const [custom, setCustom] = useState(!known);
  const [draft, setDraft] = useState(known ? '' : value);
  const invalid = custom && draft.length === 3 && !isCurrencyCode(draft);
  return (
    <>
      <SelectField
        label={label}
        labelHidden={labelHidden}
        hint={hint ?? undefined}
        value={custom ? OTHER : value}
        onChange={(e) => {
          if (e.target.value === OTHER) {
            setCustom(true);
            onChange(draft);
          } else {
            setCustom(false);
            onChange(e.target.value);
          }
        }}
      >
        {CURRENCY_CHOICES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
        <option value={OTHER}>{t.money.currencyOther}</option>
      </SelectField>
      {custom ? (
        <TextField
          label={t.money.currencyCode}
          value={draft}
          maxLength={3}
          autoCapitalize="characters"
          spellCheck={false}
          error={invalid ? t.money.currencyInvalid : undefined}
          onChange={(e) => {
            const code = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
            setDraft(code);
            onChange(code);
          }}
        />
      ) : null}
    </>
  );
}
