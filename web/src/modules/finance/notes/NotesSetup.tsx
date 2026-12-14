/**
 * The explaining sheet of "Zahlungen aus Benachrichtigungen" (package 5, CONCEPT-INTAKE §4.2, COPY §8, A11Y §8, mockup
 * p3-notes-states 1–4). Nothing is asked before step 1 says what Android grants and what Nemo keeps. The ticked apps
 * are handed to the plugin only once Android reports the access: back from the system page without it, nothing
 * changes and nothing nags. "Zugriff erlauben" leaves the app; the steps for "Eingeschränkte Einstellungen" (a
 * sideloaded APK) stand right under it.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { Button, Checkbox, Dialog, Icon } from '@/ui';
import { appName } from './appNames';
import styles from './NotesSetup.module.css';
import { tFinance } from '@/strings.finance';

export type NotesApp = { id: string; installed: boolean; ticked: boolean };

export function NotesSetup({
  open,
  apps,
  onClose,
  onOn,
}: {
  open: boolean;
  /** The plugin's list (`status().apps`). */
  apps: readonly NotesApp[];
  onClose: () => void;
  /** Called once the apps are handed to the plugin (granted). */
  onOn: () => void;
}) {
  const n = tFinance.notes;
  const service = getPlatform().paymentNotes;
  const installed = apps.filter((a) => a.installed);
  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<string[]>(() => installed.map((a) => a.id));
  const waiting = useRef(false);
  const doneRef = useRef<HTMLParagraphElement>(null);
  const hintId = useId();

  const finish = async () => {
    if (!service) return;
    await service.setApps(picked);
    setStep(4);
    onOn();
  };

  // Back from Android's page: on only when the access is there; otherwise the sheet stays as it was.
  useEffect(() => {
    if (!open || step !== 3 || !service) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !waiting.current) return;
      waiting.current = false;
      void service.status().then((s) => (s.granted ? finish() : undefined));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  });

  useEffect(() => {
    if (step === 4) doneRef.current?.focus();
  }, [step]);

  const allow = async () => {
    if (!service) return;
    // Granted already (switched off before, the grant kept): no detour through the system page.
    if ((await service.status()).granted) return finish();
    waiting.current = true;
    await service.openAccessSettings();
  };

  const close = () => {
    waiting.current = false;
    setStep(1);
    onClose();
  };

  const later = (
    <Button variant="ghost" onClick={close}>
      {n.later}
    </Button>
  );
  const footer =
    step === 1 ? (
      <div className={styles.foot}>
        <Button variant="primary" onClick={() => setStep(2)} data-autofocus>
          {n.next}
        </Button>
        {later}
      </div>
    ) : step === 2 ? (
      <div className={styles.foot}>
        {installed.length > 0 ? (
          <Button variant="primary" onClick={() => setStep(3)} disabled={picked.length === 0}>
            {n.next}
          </Button>
        ) : null}
        {later}
      </div>
    ) : step === 3 ? (
      <div className={styles.foot}>{later}</div>
    ) : (
      <div className={styles.foot}>
        <Button variant="primary" onClick={close}>
          {n.done}
        </Button>
      </div>
    );

  return (
    <Dialog open={open} onClose={close} title={n.sheetTitle} footer={footer}>
      <ol className={styles.steps} data-testid="notes-setup" data-step={step}>
        {step === 1 ? (
          <li>
            <p className={styles.text}>{n.step1a}</p>
            <p className={styles.text}>{n.step1b}</p>
          </li>
        ) : null}
        {step === 2 ? (
          <li>
            <fieldset className={styles.apps}>
              <legend className={styles.legend}>{n.step2}</legend>
              {installed.length === 0 ? <p className={styles.muted}>{n.noApps}</p> : null}
              {installed.map((a) => (
                <Checkbox
                  key={a.id}
                  label={appName(a.id)}
                  checked={picked.includes(a.id)}
                  onChange={(e) =>
                    setPicked((p) =>
                      e.target.checked ? [...p, a.id] : p.filter((id) => id !== a.id),
                    )
                  }
                />
              ))}
              <p className={styles.muted}>{n.bankMissing}</p>
            </fieldset>
          </li>
        ) : null}
        {step === 3 ? (
          <li>
            <Button
              variant="primary"
              onClick={() => void allow()}
              aria-describedby={hintId}
              data-autofocus
              data-testid="notes-allow"
            >
              {n.allow}
            </Button>
            <span id={hintId} className="sr-only">
              {n.allowHint}
            </span>
            <div className={styles.restricted}>
              <p className={styles.muted}>{n.restricted}</p>
              <ol>
                {n.restrictedSteps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </div>
          </li>
        ) : null}
        {step === 4 ? (
          <li>
            <p ref={doneRef} tabIndex={-1} className={styles.done}>
              <Icon name="check" size={20} />
              <span>{n.on}</span>
            </p>
          </li>
        ) : null}
      </ol>
    </Dialog>
  );
}
