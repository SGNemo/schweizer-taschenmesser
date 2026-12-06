/**
 * The eye in the head of the money cards: the device setting "Werte ausblenden" (`core/focus/hideValues.ts`). A toggle
 * with a constant name and `aria-pressed` (A11Y §2), not a changing label.
 */
import { setHideValues, useHideValues } from '@/core/focus/hideValues';
import { tFocus } from '@/strings.focus';
import { Icon, IconButton } from '@/ui';

export default function HideValuesButton() {
  const hide = useHideValues();
  return (
    <IconButton
      label={tFocus.settings.hideValues}
      aria-pressed={hide}
      onClick={() => void setHideValues(!hide)}
      data-testid="hide-values"
    >
      <Icon name={hide ? 'eyeOff' : 'eye'} />
    </IconButton>
  );
}
