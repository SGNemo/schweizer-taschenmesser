import { useMemo, useState } from 'react';
import { z } from 'zod';
import { getLang } from '@/core/i18n/lang';
import { dateTimeFormat } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import { useSettings } from '@/core/settings/settings';
import { t } from '@/strings';
import { Button, Checkbox, Icon, IconButton, SelectField } from '@/ui';
import { copyWithToast, useSaveAsNote, useSaveInVault } from '../shared';
import { kit } from '../kit';
import styles from '../tools.module.css';
import { COUNTRIES } from './data';
import {
  AGE_BANDS,
  countryForLang,
  DEFAULT_OPTIONS,
  FIELDS,
  generatePersona,
  rerollField,
  type AgeBandId,
  type Field,
  type GenderChoice,
  type Persona,
  type PersonaOptions,
} from './logic';
import { DEFAULT_MAIL_PROVIDER, MAIL_PROVIDERS, type MailProviderId } from './mail';

const s = t.tools.persona;

/** Choices that stay between visits (per user, synced like other settings). Nothing generated is stored. */
const schema = z.object({
  country: z.enum(COUNTRIES).optional().catch(undefined),
  age: z.enum(Object.keys(AGE_BANDS) as [AgeBandId, ...AgeBandId[]]).catch('a26'),
  gender: z.enum(['none', 'any', 'f', 'm']).catch('none'),
  bio: z.boolean().catch(false),
  passwordSymbols: z.boolean().catch(true),
  mailProvider: z.enum(['guerrilla', 'tempmail', 'tenminute']).catch(DEFAULT_MAIL_PROVIDER),
  noticeSeen: z.boolean().catch(false),
});

const birthFormat = () => dateTimeFormat({ day: '2-digit', month: '2-digit', year: 'numeric' });
/** "1990-03-15" → "15.03.1990" in the format locale (a plain local date, no time zone shifts). */
const showBirth = (iso: string): string => birthFormat().format(new Date(`${iso}T12:00:00`));

/** What a field shows and copies. */
function valueOf(p: Persona, f: Field): string | undefined {
  switch (f) {
    case 'birth':
      return showBirth(p.birth);
    case 'gender':
      return p.gender ? s.genderValues[p.gender] : undefined;
    default:
      return p[f];
  }
}

export default function PersonaTool() {
  const [stored, patch] = useSettings('tools.persona', schema, {
    age: 'a26',
    gender: 'none',
    bio: false,
    passwordSymbols: true,
    mailProvider: DEFAULT_MAIL_PROVIDER,
    noticeSeen: false,
  });
  // The stored value reaches the controls one database round trip after a change. Until then a choice
  // stays shown (otherwise a select snaps back to the old value for a moment); it stops applying as soon
  // as the stored value is no longer the one it replaced.
  const [chosen, setChosen] = useState<Record<string, { to: unknown; from: unknown }>>({});
  if (!stored) return null;
  const current: Record<string, unknown> = { ...stored };
  for (const [key, c] of Object.entries(chosen)) {
    if (current[key] === c.from) current[key] = c.to;
  }
  const value = current as typeof stored;
  const options: PersonaOptions = {
    ...DEFAULT_OPTIONS,
    country: value.country ?? countryForLang(getLang()),
    age: value.age,
    gender: value.gender as GenderChoice,
    bio: value.bio,
    passwordSymbols: value.passwordSymbols,
  };
  return (
    <Generator
      options={options}
      mailProvider={value.mailProvider as MailProviderId}
      noticeSeen={value.noticeSeen}
      patch={(p) => {
        setChosen((o) => ({
          ...o,
          ...Object.fromEntries(
            Object.entries(p).map(([k, to]) => [k, { to, from: stored[k as keyof typeof stored] }]),
          ),
        }));
        void patch(p);
      }}
    />
  );
}

function Generator({
  options,
  mailProvider,
  noticeSeen,
  patch,
}: {
  options: PersonaOptions;
  mailProvider: MailProviderId;
  noticeSeen: boolean;
  patch: (p: Partial<z.input<typeof schema>>) => void;
}) {
  const saveAsNote = useSaveAsNote();
  const saveInVault = useSaveInVault();
  const [persona, setPersona] = useState<Persona>(() => generatePersona(options));
  const rows = useMemo(
    () =>
      FIELDS.flatMap((f) => {
        const value = valueOf(persona, f);
        return value === undefined ? [] : [{ field: f, label: s.fields[f], value }];
      }),
    [persona],
  );
  // Vault: name, user name and password in their own fields, everything else as the (encrypted) note.
  const vaultEntry = {
    title: `${s.noteTitle}: ${persona.firstName} ${persona.lastName}`,
    username: persona.username,
    password: persona.password,
    notes: rows
      .filter((r) => r.field !== 'username' && r.field !== 'password')
      .map((r) => `${r.label}: ${r.value}`)
      .join('\n'),
  };
  const allText = rows.map((r) => `${r.label}: ${r.value}`).join('\n');
  const reroll = (f: Field) => setPersona((p) => rerollField(p, f, options));
  // A changed country, age, gender, bio or password setting is stored and makes a fresh persona right away.
  // The panel stays mounted, so focus stays on the control that was changed.
  const change = (stored: Partial<z.input<typeof schema>>, now: Partial<PersonaOptions>) => {
    patch(stored);
    setPersona(generatePersona({ ...options, ...now }));
  };

  return (
    <div className={styles.stack}>
      <p className={styles.muted}>{s.intro}</p>
      {noticeSeen ? null : (
        <div className={styles.stack} role="note">
          <p>{s.notice}</p>
          <div className={styles.row}>
            <Button onClick={() => patch({ noticeSeen: true })}>{s.noticeOk}</Button>
          </div>
        </div>
      )}
      <div className={styles.row}>
        <div className={styles.grow}>
          <SelectField
            label={s.country}
            value={options.country}
            onChange={(e) => {
              const country = e.target.value as (typeof COUNTRIES)[number];
              change({ country }, { country });
            }}
          >
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>
                {s.countries[c]}
              </option>
            ))}
          </SelectField>
        </div>
        <div className={styles.grow}>
          <SelectField
            label={s.age}
            value={options.age}
            onChange={(e) => {
              const age = e.target.value as AgeBandId;
              change({ age }, { age });
            }}
          >
            {(Object.keys(AGE_BANDS) as AgeBandId[]).map((a) => (
              <option key={a} value={a}>
                {s.ages[a]}
              </option>
            ))}
          </SelectField>
        </div>
        <div className={styles.grow}>
          <SelectField
            label={s.gender}
            value={options.gender}
            onChange={(e) => {
              const gender = e.target.value as GenderChoice;
              change({ gender }, { gender });
            }}
          >
            {(['none', 'any', 'f', 'm'] as const).map((g) => (
              <option key={g} value={g}>
                {s.genders[g]}
              </option>
            ))}
          </SelectField>
        </div>
      </div>
      <div className={styles.row}>
        <Checkbox
          label={s.bio}
          checked={options.bio}
          onChange={(e) => change({ bio: e.target.checked }, { bio: e.target.checked })}
        />
        <Checkbox
          label={s.symbols}
          checked={options.passwordSymbols}
          onChange={(e) =>
            change({ passwordSymbols: e.target.checked }, { passwordSymbols: e.target.checked })
          }
        />
      </div>

      <div className={kit.idCard}>
        <div className={kit.idHead}>
          <span className={kit.avatar} aria-hidden="true">
            {`${persona.firstName.charAt(0)}${persona.lastName.charAt(0)}`.toUpperCase()}
          </span>
          <p className={kit.idName}>{`${persona.firstName} ${persona.lastName}`}</p>
          <span className={kit.stamp}>{s.stamp}</span>
        </div>
        <div className={styles.table} data-testid="persona-fields">
          {rows.map((r) => (
            <PersonaRow
              key={r.field}
              label={r.label}
              value={r.value}
              mono={r.field === 'password' || r.field === 'username'}
              onCopy={() => void copyWithToast(r.value)}
              onReroll={() => reroll(r.field)}
            />
          ))}
        </div>
      </div>
      <p className={styles.muted}>{s.phoneNote}</p>

      <div className={styles.row}>
        <Button
          variant="primary"
          onClick={() => setPersona(generatePersona(options))}
          // started from the overview: a persona is already made, "Neu" is the next step
          data-launch-focus
        >
          <Icon name="shuffle" size={18} />
          {s.rerollAll}
        </Button>
        <Button onClick={() => void copyWithToast(allText)}>{s.copyAll}</Button>
        {saveAsNote ? (
          <Button onClick={() => saveAsNote(s.noteTitle, allText)}>{s.saveNote}</Button>
        ) : null}
        {saveInVault ? (
          <Button onClick={() => saveInVault(vaultEntry)}>{s.saveVault}</Button>
        ) : null}
      </div>
      {saveAsNote ? <p className={styles.muted}>{s.noteWarn}</p> : null}

      <section className={styles.stack} aria-label={s.mail}>
        <div className={styles.row}>
          <div className={styles.grow}>
            <SelectField
              label={s.mailProvider}
              value={mailProvider}
              onChange={(e) => patch({ mailProvider: e.target.value as MailProviderId })}
            >
              {(Object.keys(MAIL_PROVIDERS) as MailProviderId[]).map((id) => (
                <option key={id} value={id}>
                  {s.providers[id]}
                </option>
              ))}
            </SelectField>
          </div>
          <Button onClick={() => void getPlatform().app.openUrl(MAIL_PROVIDERS[mailProvider])}>
            {s.mail}
          </Button>
        </div>
        <p className={styles.muted}>{s.mailHint}</p>
      </section>
    </div>
  );
}

function PersonaRow({
  label,
  value,
  mono,
  onCopy,
  onReroll,
}: {
  label: string;
  value: string;
  mono: boolean;
  onCopy: () => void;
  onReroll: () => void;
}) {
  return (
    <>
      <span className={styles.label}>{label}</span>
      <span className={mono ? styles.mono : undefined}>{value}</span>
      <span className={styles.row}>
        <IconButton label={s.copyField(label)} onClick={onCopy}>
          <Icon name="copy" size={18} />
        </IconButton>
        <IconButton label={s.rerollField(label)} onClick={onReroll}>
          <Icon name="shuffle" size={18} />
        </IconButton>
      </span>
    </>
  );
}
