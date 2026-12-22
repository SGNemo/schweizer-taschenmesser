import { useState } from 'react';
import { formatNumber } from '@/core/i18n/format';
import { num } from './num';
import { convert, UNITS, type UnitKind } from './units';

export const UNIT_KINDS = Object.keys(UNITS) as UnitKind[];

/** State of a unit converter: shared by the unit tool and the calculator's units tab. */
export function useUnitConversion() {
  const [kind, setKindOnly] = useState<UnitKind>('length');
  const [value, setValue] = useState('1');
  const [from, setFrom] = useState<string | undefined>();
  const [to, setTo] = useState<string | undefined>();
  const units = UNITS[kind];
  // Fall back to the first units of the kind when nothing (valid) is chosen yet.
  const fromId = units.some((u) => u.id === from) ? from! : units[0]!.id;
  const toId = units.some((u) => u.id === to) ? to! : units[1]!.id;
  const v = num(value);
  const result = v !== undefined ? convert(kind, fromId, toId, v) : undefined;
  return {
    kind,
    setKind(next: UnitKind) {
      setKindOnly(next);
      setFrom(undefined);
      setTo(undefined);
    },
    value,
    setValue,
    units,
    fromId,
    setFrom,
    toId,
    setTo,
    result,
    /** For the clipboard: the decimal mark of the app's language, no thousands separator. */
    copyValue:
      result !== undefined
        ? formatNumber(result, { maximumFractionDigits: 6, useGrouping: false })
        : undefined,
  };
}
