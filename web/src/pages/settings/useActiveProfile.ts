import { useEffect, useState } from 'react';
import { useFocusSettings } from '@/core/settings/focus';
import { activeProfile, lastAppliedProfileId, type Profile } from '@/core/settings/profiles';
import { ALL_VALUE_KEYS, isUiKey, readValues } from '@/core/settings/values';
import { useUiStore } from '@/stores/ui';

const UI_KEYS = ALL_VALUE_KEYS.filter(isUiKey);

/** The look values a profile can set, as one string: a toast or an open dialog leaves it unchanged (no re-read). */
const lookOf = (s: object): string =>
  JSON.stringify(UI_KEYS.map((k) => (s as Record<string, unknown>)[k]));

/** The id of the profile whose values are all set right now, if any (re-checked when the look or the focus settings change). */
export function useActiveProfileId(profiles: readonly Profile[]): string | undefined {
  const look = useUiStore(lookOf);
  const [focus] = useFocusSettings();
  const [active, setActive] = useState<string>();
  useEffect(() => {
    let live = true;
    void readValues(ALL_VALUE_KEYS).then((cur) => {
      if (live) setActive(activeProfile(profiles, cur, lastAppliedProfileId())?.id);
    });
    return () => {
      live = false;
    };
  }, [profiles, look, focus]);
  return active;
}
