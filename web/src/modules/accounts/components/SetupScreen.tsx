import { UserDocLink } from '@/core/help/UserDocLink';
import { useState } from 'react';
import { t } from '@/strings';
import { tHelp } from '@/strings.help';
import { Button, Form, HelpHint, TextField } from '@/ui';
import { createVault, MIN_MASTER_LENGTH, VaultError } from '../vault';
import styles from '../accounts.module.css';
import { measureStrength, StrengthUnavailable, type Score } from '../strength';
import { StrengthMeter } from './StrengthMeter';
import { isWeakScore, WeakPasswordHelp } from './WeakPasswordHelp';
import { tAccounts } from '@/strings.accounts';

export function SetupScreen() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [score, setScore] = useState<Score | undefined>();
  const [weakOk, setWeakOk] = useState(false);

  async function submit() {
    if ([...password].length < MIN_MASTER_LENGTH)
      return setError(tAccounts.setup.tooShort(MIN_MASTER_LENGTH));
    if (password !== confirm) return setError(tAccounts.setup.mismatch);
    setBusy(true);
    try {
      // A weak password is allowed, but only after the person said so.
      // Offline before the dictionaries ever loaded: no score, so no advice (it never blocks anyway).
      const measured =
        score ??
        (await measureStrength(password).then(
          (m) => m.score,
          (e: unknown) => {
            if (e instanceof StrengthUnavailable) return undefined;
            throw e;
          },
        ));
      const weak = isWeakScore(measured);
      if (weak && !weakOk) {
        setError(tAccounts.setup.weakNeedAck);
        return;
      }
      await createVault(password);
    } catch (e) {
      setError(
        e instanceof VaultError && e.code === 'exists'
          ? tAccounts.setup.exists
          : tAccounts.lock.corrupt,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.center}>
      <p className={styles.intro}>
        {tAccounts.setup.intro} <HelpHint text={tHelp.vault} label={t.help.label} />{' '}
        <UserDocLink page="passwords" />
      </p>
      <p className={styles.warning} role="note">
        {tAccounts.setup.warning}
      </p>
      <Form onSubmit={() => void submit()}>
        <TextField
          label={tAccounts.setup.password}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setScore(undefined);
            setWeakOk(false);
            setError('');
          }}
          data-autofocus
        />
        <StrengthMeter password={password} onMeasured={setScore} />
        {isWeakScore(score) ? (
          <WeakPasswordHelp
            acknowledged={weakOk}
            onAcknowledge={setWeakOk}
            onSuggest={(phrase) => {
              setPassword(phrase);
              setConfirm(phrase);
              setScore(undefined);
              setWeakOk(false);
              setError('');
            }}
          />
        ) : null}
        <TextField
          label={tAccounts.setup.confirm}
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            setError('');
          }}
          error={error}
        />
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? tAccounts.setup.creating : tAccounts.setup.create}
        </Button>
      </Form>
    </div>
  );
}
