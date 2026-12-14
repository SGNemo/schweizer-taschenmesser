import {
  FORMAT_REGIONS,
  dateTimeFormat,
  defaultRegion,
  regionLabel,
  setFormatPref,
  useFormatPref,
  type FormatPref,
} from '@/core/i18n/format';
import { formatMoney, useMainCurrency } from '@/core/money';
import { setMainCurrency } from '@/core/settings/currency';
import { useLang } from '@/core/i18n/lang';
import { CORE_SCOPE, coreSettingsSchema, DEFAULT_CORE } from '@/core/settings/core';
import { useSettings } from '@/core/settings/settings';
import { t } from '@/strings';
import {
  CurrencyField,
  Segmented,
  SelectField,
  SettingRow,
  SettingSample,
  SettingsGroup,
  TextField,
} from '@/ui';
import { LanguageSelect } from './LanguageSelect';

/** The last evening of 2026 at half past two: a fixed moment, written as the app writes it right now. */
const SAMPLE_AT = Date.UTC(2026, 11, 31, 14, 30);

/**
 * Date, time and an amount as the app writes them with the current choice (the format region, or the language's own
 * region for dates when the region speaks another language, `dateLocale`). Called on render: the section re-renders on
 * every change of the choice (`useFormatPref`).
 */
function liveSample(): string {
  const date = dateTimeFormat({
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(SAMPLE_AT);
  const time = dateTimeFormat({ timeStyle: 'short', timeZone: 'UTC' }).format(SAMPLE_AT);
  return t.settings.general.formatsSample(date, time, formatMoney(123456));
}

/**
 * Name, week start and main currency (synced scope `core`); language and number/date formats are per device;
 * the time zone is shown as a fact. A row is its label and control; the sentence sits in its "?" (CONCEPT P8).
 * "Zahlen und Datum" is a short region select with one live sample under it (P9).
 */
export function GeneralSection() {
  const [values, patch] = useSettings(CORE_SCOPE, coreSettingsSchema, DEFAULT_CORE);
  const lang = useLang();
  const formatPref = useFormatPref();
  const currency = useMainCurrency();
  if (!values) return null;
  const s = t.settings.general;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <SettingsGroup id="general" title={s.title}>
      <SettingRow id="general--displayName" label={s.name} hint={s.nameHint}>
        <TextField
          label={s.name}
          labelHidden
          defaultValue={values.displayName}
          maxLength={60}
          placeholder={s.namePlaceholder}
          autoComplete="off"
          onBlur={(e) => {
            if (e.target.value !== values.displayName) void patch({ displayName: e.target.value });
          }}
        />
      </SettingRow>
      <SettingRow id="general--language" label={s.language} hint={s.languageHint}>
        <LanguageSelect />
      </SettingRow>
      <SettingRow id="general--weekStart" label={s.weekStart} hint={s.weekStartHint}>
        <Segmented
          label={s.weekStart}
          value={values.weekStart}
          options={[
            { value: 'mon', label: s.weekStartOptions.mon },
            { value: 'sun', label: s.weekStartOptions.sun },
          ]}
          onChange={(weekStart) => void patch({ weekStart })}
        />
      </SettingRow>
      <SettingRow id="general--formats" label={s.formats} hint={s.formatsHint}>
        <div>
          <SelectField
            label={s.formats}
            labelHidden
            value={formatPref}
            onChange={(e) => setFormatPref(e.target.value as FormatPref)}
          >
            <option value="auto">{s.formatsAuto(regionLabel(defaultRegion(lang), lang))}</option>
            {FORMAT_REGIONS.map((r) => (
              <option key={r} value={r}>
                {regionLabel(r, lang)}
              </option>
            ))}
          </SelectField>
          <SettingSample label={s.formatsSampleLabel}>{liveSample()}</SettingSample>
        </div>
      </SettingRow>
      <SettingRow id="general--currency" label={s.currency} hint={s.currencyHint}>
        <CurrencyField
          label={s.currency}
          labelHidden
          hint={null}
          value={currency}
          onChange={(code) => void setMainCurrency(code)}
        />
      </SettingRow>
      <SettingRow id="general--timeZone" label={s.timeZone} hint={s.timeZoneHint}>
        <span>{zone}</span>
      </SettingRow>
    </SettingsGroup>
  );
}
