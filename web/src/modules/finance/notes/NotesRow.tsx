/**
 * "Zahlungen aus Benachrichtigungen" in Einstellungen → Finanzen (package 5, CONCEPT-INTAKE §4.2, COPY §8, A11Y §8,
 * mockup p3-notes-states 7–8). Only in the Android APK, and only while Nemo's list has an app (an app joins with its
 * sample texts); elsewhere the row does not exist. Off by default. Turning the switch on opens the explaining sheet
 * and does not toggle by itself. Switching off or unticking an app clears its waiting suggestions; Nemo cannot hand
 * the access back, so while Android still grants it the row says so and offers the system page.
 */
import { useEffect, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { Button, Checkbox, Icon, SettingRow, Switch } from '@/ui';
import styles from '../components/BankFolderRow.module.css';
import { appName } from './appNames';
import { NotesSetup, type NotesApp } from './NotesSetup';
import { clearSuggestions, drain } from './suggestions';
import { tFinance } from '@/strings.finance';

type State = { granted: boolean; apps: NotesApp[] };

export default function NotesRow() {
  const n = tFinance.notes;
  const service = getPlatform().paymentNotes;
  const [state, setState] = useState<State | null>(null);
  const [sheet, setSheet] = useState(false);
  const [note, setNote] = useState<'off' | { app: string } | null>(null);

  const refresh = async () => {
    if (!service?.supported) return;
    setState(await service.status().catch(() => null));
  };

  useEffect(() => {
    if (!service?.supported) return;
    let live = true;
    const load = () =>
      void service.status().then(
        (s) => live && setState(s),
        () => live && setState(null),
      );
    load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [service]);

  if (!service?.supported || !state || state.apps.length === 0) return null;
  const ticked = state.apps.filter((a) => a.ticked);
  const on = state.granted && ticked.length > 0;

  const switchOff = async () => {
    await service.switchOff();
    await clearSuggestions();
    setNote('off');
    await refresh();
  };

  const untick = async (id: string) => {
    const rest = ticked.filter((a) => a.id !== id).map((a) => a.id);
    if (rest.length === 0) return switchOff();
    await service.setApps(rest);
    await service.clearApp(id);
    await clearSuggestions(id);
    setNote({ app: id });
    await refresh();
  };

  const description = on ? n.stateOn(ticked.map((a) => appName(a.id)).join(', ')) : n.stateOff;
  return (
    <div className={styles.wrap} data-testid="notes-row">
      <SettingRow
        id="module-finance--paymentNotes"
        label={n.setting}
        description={description}
        hint={n.settingHint}
      >
        <Switch
          label={n.setting}
          labelHidden
          checked={on}
          onChange={(v) => {
            if (v) {
              setNote(null);
              setSheet(true);
            } else void switchOff();
          }}
        />
      </SettingRow>
      {on ? (
        <div className={styles.acts}>
          {state.apps
            .filter((a) => a.installed)
            .map((a) => (
              <Checkbox
                key={a.id}
                label={appName(a.id)}
                checked={a.ticked}
                onChange={(e) => {
                  // Adding an app is a widening: it goes through the explaining sheet again (rule 7).
                  if (e.target.checked) {
                    setNote(null);
                    setSheet(true);
                  } else void untick(a.id);
                }}
              />
            ))}
        </div>
      ) : null}
      <div className={styles.note} aria-live="polite" data-testid="notes-row-note">
        {note === 'off' ? (
          <>
            <Icon name="info" size={16} />
            <div>
              <p>{n.off}</p>
              {state.granted ? (
                <>
                  <p>{n.offGrant}</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void service.openAccessSettings()}
                  >
                    {n.openAndroid}
                  </Button>
                </>
              ) : null}
            </div>
          </>
        ) : note ? (
          <>
            <Icon name="info" size={16} />
            <p>{n.appOff(appName(note.app))}</p>
          </>
        ) : null}
      </div>
      {sheet ? (
        <NotesSetup
          open
          apps={state.apps}
          onClose={() => {
            setSheet(false);
            void refresh();
          }}
          onOn={() => {
            void refresh();
            void drain();
          }}
        />
      ) : null}
    </div>
  );
}
