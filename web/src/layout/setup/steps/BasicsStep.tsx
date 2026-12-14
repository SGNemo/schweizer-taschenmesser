import { useEffect, useState } from 'react';
import {
  CORE_SCOPE,
  coreSettingsSchema,
  DEFAULT_CORE,
  type CoreSettings,
} from '@/core/settings/core';
import { setSettings, useSettings } from '@/core/settings/settings';
import {
  FORMAT_REGIONS,
  defaultRegion,
  regionLabel,
  setFormatPref,
  useFormatPref,
  type FormatPref,
} from '@/core/i18n/format';
import { useLang } from '@/core/i18n/lang';
import { useMainCurrency } from '@/core/money';
import { regionCurrency, setMainCurrency } from '@/core/settings/currency';
import type { SetupStepProps } from '@/core/setup/types';
import { t } from '@/strings';
import { useUiStore, type TextSizeChoice, type ThemeChoice } from '@/stores/ui';
import { CurrencyField, SelectField } from '@/ui';
import { LanguageSelect } from '@/pages/settings/LanguageSelect';

const s = t.setup.steps.basics;
const SIZE_ORDER: readonly TextSizeChoice[] = ['small', 'normal', 'large', 'xlarge'];

/**
 * Language, region, currency, theme and week start. Region (device-local) and currency (synced) are drafts until
 * "Weiter"; picking a region suggests its currency as long as the currency was not picked by hand. The language switches at once (the rest of the assistant
 * then speaks it); the other drafts stay local until "Weiter"; the current values are shown. No name field: the
 * greeting is without a name (decisions/ui-shell-identity.md), so the setup does not ask (QA round 8, E4); the
 * name stays in Settings → Allgemein.
 */
export default function BasicsStep({ registerCommit, mode }: SetupStepProps) {
  const [saved] = useSettings(CORE_SCOPE, coreSettingsSchema, DEFAULT_CORE);
  const theme = useUiStore((st) => st.theme);
  const setTheme = useUiStore((st) => st.setTheme);
  const textSize = useUiStore((st) => st.textSize);
  const setTextSize = useUiStore((st) => st.setTextSize);
  const [draft, setDraft] = useState<CoreSettings | undefined>();
  const [themeDraft, setThemeDraft] = useState<ThemeChoice | undefined>();
  const lang = useLang();
  const formatPref = useFormatPref();
  const mainCurrency = useMainCurrency();
  const [regionDraft, setRegionDraft] = useState<FormatPref | undefined>();
  const [currencyDraft, setCurrencyDraft] = useState<{ code: string; byHand: boolean }>();
  const values = draft ?? saved;
  const chosenTheme = themeDraft ?? theme;

  useEffect(() => {
    registerCommit(async () => {
      if (draft) await setSettings(CORE_SCOPE, draft);
      if (themeDraft) setTheme(themeDraft);
      if (regionDraft) setFormatPref(regionDraft);
      if (currencyDraft && currencyDraft.code !== mainCurrency)
        await setMainCurrency(currencyDraft.code);
    });
    return () => registerCommit(null);
  }, [registerCommit, draft, themeDraft, setTheme, regionDraft, currencyDraft, mainCurrency]);

  if (!values) return null;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const quick = mode === 'quick';
  const region = regionDraft ?? formatPref;
  const currency = currencyDraft?.code ?? mainCurrency;
  const pickRegion = (next: FormatPref) => {
    setRegionDraft(next);
    if (currencyDraft?.byHand) return;
    const resolved = next === 'auto' ? defaultRegion(lang) : next;
    setCurrencyDraft({ code: regionCurrency(resolved), byHand: false });
  };
  const more = (
    <>
      <SelectField
        label={t.settings.theme}
        value={chosenTheme}
        onChange={(e) => setThemeDraft(e.target.value as ThemeChoice)}
      >
        <option value="system">{t.settings.themeSystem}</option>
        <option value="light">{t.settings.themeLight}</option>
        <option value="dark">{t.settings.themeDark}</option>
      </SelectField>
      <SelectField
        label={s.weekStart}
        value={values.weekStart}
        onChange={(e) =>
          setDraft({ ...values, weekStart: e.target.value as CoreSettings['weekStart'] })
        }
      >
        <option value="mon">{s.monday}</option>
        <option value="sun">{s.sunday}</option>
      </SelectField>
      <div>
        <strong>{s.fixedTitle}</strong>
        <ul>
          <li>{s.timezone(zone)}</li>
        </ul>
      </div>
    </>
  );
  return (
    <>
      <LanguageSelect labelHidden={false} />
      {/* Applied at once: someone who needs larger text must see the effect of the choice. */}
      <SelectField
        label={s.textSize}
        value={textSize}
        onChange={(e) => setTextSize(e.target.value as TextSizeChoice)}
      >
        {SIZE_ORDER.map((size) => (
          <option key={size} value={size}>
            {t.settings.textSizeOptions[size]}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={s.region}
        value={region}
        onChange={(e) => pickRegion(e.target.value as FormatPref)}
      >
        <option value="auto">
          {t.settings.general.formatsAuto(regionLabel(defaultRegion(lang), lang))}
        </option>
        {FORMAT_REGIONS.map((r) => (
          <option key={r} value={r}>
            {regionLabel(r, lang)}
          </option>
        ))}
      </SelectField>
      <CurrencyField
        label={s.currency}
        hint={s.currencyHint}
        value={currency}
        onChange={(code) => setCurrencyDraft({ code, byHand: true })}
      />
      {quick ? (
        <details>
          <summary>{s.more}</summary>
          {more}
        </details>
      ) : (
        more
      )}
    </>
  );
}
