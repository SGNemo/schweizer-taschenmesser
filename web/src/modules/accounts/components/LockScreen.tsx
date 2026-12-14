import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { onPageBack } from '@/core/shell/backStack';
import { Button, Form, Icon, TextField } from '@/ui';
import {
  biometricStatus,
  unlockWithBiometrics,
  type BiometricStatus,
  type BiometricUnlockResult,
} from '../biometric';
import { unlockVault, VaultError } from '../vault';
import { LockedDoor } from './AccountsHead';
import { ResetVaultDialog } from './ResetVaultDialog';
import styles from '../accounts.module.css';
import { tAccounts } from '@/strings.accounts';

export function LockScreen() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState<BiometricStatus>();
  const [resetting, setResetting] = useState(false);
  const prompted = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  // `data-autofocus` is read by Dialog only; the lock screen is a page, so it focuses its field itself:
  // on mount, and on a Back to this page that comes before the page left had rendered (a router
  // transition on a busy device keeps this screen mounted). Closing a sheet leaves the focus alone.
  // The route this screen was shown for (the browser URL can already be the next page's).
  const routePath = useLocation().pathname;
  const path = useRef(routePath);
  useEffect(() => {
    const focusField = () => root.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    focusField();
    return onPageBack(() => {
      if (window.location.pathname === path.current) focusField();
    });
  }, []);

  async function unlockWithBiometric() {
    setError('');
    let result: BiometricUnlockResult;
    try {
      result = await unlockWithBiometrics();
    } catch {
      // The OS refused (keystore gone, stale seal, prompt failure): the master password always works.
      result = 'invalid';
    }
    if (result === 'invalid') setError(tAccounts.biometric.invalid);
    if (result === 'invalid' || result === 'unavailable') {
      setBio(await biometricStatus().catch(() => ({ available: false, enrolled: false })));
    }
  }

  useEffect(() => {
    void biometricStatus().then((status) => {
      setBio(status);
      // Offer the prompt once when the lock screen appears; dismissing it leaves the password field.
      if (status.enrolled && !prompted.current) {
        prompted.current = true;
        void unlockWithBiometric();
      }
    });
  }, []);

  async function submit() {
    setBusy(true);
    try {
      await unlockVault(password);
      setPassword('');
    } catch (e) {
      setPassword('');
      if (e instanceof VaultError && e.code === 'wrong-password') setError(tAccounts.lock.wrong);
      else if (e instanceof VaultError && e.code === 'throttled') {
        setError(tAccounts.lock.throttled(Math.ceil((e.retryInMs ?? 1000) / 1000)));
      } else setError(tAccounts.lock.corrupt);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${styles.center} ${styles.lock}`} ref={root} data-testid="lock-column">
      {/* The door and the state first, on the form's axis: one column like every lock screen (QA 8 T4-O17). */}
      <LockedDoor />
      <p className={styles.intro}>
        <Icon name="lock" size={18} /> {tAccounts.lock.intro}
      </p>
      <Form onSubmit={() => void submit()}>
        <TextField
          label={tAccounts.lock.password}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError('');
          }}
          error={error}
          data-autofocus
        />
        <Button type="submit" variant="primary" disabled={busy || password === ''}>
          {busy ? tAccounts.lock.unlocking : tAccounts.lock.unlock}
        </Button>
      </Form>
      {bio?.enrolled ? (
        <Button onClick={() => void unlockWithBiometric()}>{tAccounts.biometric.unlock}</Button>
      ) : null}
      {/* Quiet on purpose: it deletes, it never opens (no way around the master password). */}
      <Button variant="ghost" onClick={() => setResetting(true)}>
        {tAccounts.reset.forgot}
      </Button>
      <ResetVaultDialog open={resetting} onClose={() => setResetting(false)} />
    </div>
  );
}
