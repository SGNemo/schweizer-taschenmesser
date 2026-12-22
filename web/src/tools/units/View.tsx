import { t } from '@/strings';
import { Button, Icon, SelectField, TextField } from '@/ui';
import { Flow, kit } from '../kit';
import { copyWithToast, fmt } from '../shared';
import styles from '../tools.module.css';
import type { UnitKind } from '@/core/calc/units';
import { UNIT_KINDS, useUnitConversion } from '@/core/calc/useUnitConversion';

const s = t.tools.units;

export default function UnitsTool() {
  const { kind, setKind, value, setValue, units, fromId, setFrom, toId, setTo, result, copyValue } =
    useUnitConversion();

  return (
    <div className={styles.stack}>
      <SelectField
        label={s.kind}
        value={kind}
        onChange={(e) => setKind(e.target.value as UnitKind)}
      >
        {UNIT_KINDS.map((k) => (
          <option key={k} value={k}>
            {s.kinds[k]}
          </option>
        ))}
      </SelectField>
      <Flow
        start={
          <>
            <TextField
              label={s.value}
              className={kit.bigInput}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              inputMode="decimal"
              autoComplete="off"
            />
            <SelectField label={s.from} value={fromId} onChange={(e) => setFrom(e.target.value)}>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </SelectField>
          </>
        }
        between={<Icon name="arrowRight" size={28} />}
        end={
          <>
            <p className={kit.bigNumber} role="status" aria-label={s.result}>
              {result !== undefined ? fmt(result) : s.invalid}
            </p>
            <SelectField label={s.to} value={toId} onChange={(e) => setTo(e.target.value)}>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </SelectField>
            {copyValue !== undefined ? (
              <Button onClick={() => void copyWithToast(copyValue)}>{t.tools.calc.copy}</Button>
            ) : null}
          </>
        }
      />
    </div>
  );
}
