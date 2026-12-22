import { useEffect, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { buildCommit, versionLabel } from '@/core/about/info';
import { DATE_TIME_NUMERIC, formatTimestamp } from '@/core/i18n/format';
import { isDevBuild } from '@/core/update/buildInfo';
import { checkForUpdate, useUpdateStore } from '@/core/update/controller';
import { getLastCheckAt, loadPrefs, savePrefs, type UpdatePrefs } from '@/core/update/prefs';
import { parseReleaseNotes } from '@/core/changelog/notes';
import { useLang } from '@/core/i18n/lang';
import { ReleaseNotes } from '@/layout/ReleaseNotes';
import { t } from '@/strings';
import { tAbout } from '@/strings.about';
import { Button, Card, HelpHint, SelectField, Switch } from '@/ui';
import { ChangelogHistory } from './ChangelogHistory';
import styles from './settings.module.css';

function Notes({ markdown }: { markdown: string }) {
  const { blocks } = parseReleaseNotes(markdown, useLang());
  if (blocks.length === 0) return <p className={styles.muted}>{tAbout.updates.none}</p>;
  return <ReleaseNotes blocks={blocks} />;
}

/** Version, channel and automatic checks of the installed app (browser: only a hint). */
export function UpdateSection() {
  const platform = getPlatform();
  const state = useUpdateStore((s) => s.state);
  const [prefs, setPrefs] = useState<UpdatePrefs | undefined>();
  const [version, setVersion] = useState('');
  const [last, setLast] = useState<number | undefined>();
  useEffect(() => {
    let alive = true;
    void getLastCheckAt().then((at) => alive && setLast(at));
    return () => {
      alive = false;
    };
  }, [state]);

  useEffect(() => {
    let alive = true;
    void Promise.all([loadPrefs(), platform.app.version()]).then(([p, v]) => {
      if (!alive) return;
      setPrefs(p);
      setVersion(v);
    });
    return () => {
      alive = false;
    };
  }, [platform]);

  const update = async (patch: Partial<UpdatePrefs>) => setPrefs(await savePrefs(patch));

  return (
    <>
      <Card>
        <div className={styles.form}>
          <p>{t.update.settings.intro}</p>
          <p data-testid="app-version">
            {t.update.settings.version}:{' '}
            <strong>
              {versionLabel({
                version,
                channel: isDevBuild() ? 'dev' : 'stable',
                commit: buildCommit(),
              })}
            </strong>
          </p>
          {!platform.updater.supported ? (
            <p className={styles.muted}>{t.update.settings.browserHint}</p>
          ) : prefs ? (
            <>
              {isDevBuild() ? (
                <p data-testid="update-channel-dev">
                  {t.update.settings.channel}: <strong>{t.update.settings.channelDev}</strong>{' '}
                  <HelpHint text={t.update.settings.devHelp} />
                </p>
              ) : (
                <SelectField
                  label={t.update.settings.channel}
                  value={prefs.channel}
                  onChange={(e) =>
                    void update({ channel: e.target.value as UpdatePrefs['channel'] })
                  }
                >
                  <option value="stable">{t.update.settings.channelStable}</option>
                  <option value="beta">{t.update.settings.channelBeta}</option>
                </SelectField>
              )}
              <Switch
                label={t.update.settings.auto}
                hint={t.update.settings.autoHint}
                checked={prefs.auto}
                onChange={(auto) => void update({ auto })}
              />
              <div className={styles.row}>
                <Button
                  onClick={() => void checkForUpdate({ manual: true })}
                  disabled={state.phase === 'checking' || state.phase === 'installing'}
                >
                  {t.update.settings.checkNow}
                </Button>
                <span role="status" className={styles.muted}>
                  {state.phase === 'checking'
                    ? t.update.settings.checking
                    : state.phase === 'up-to-date'
                      ? t.update.settings.upToDate
                      : state.phase === 'available'
                        ? t.update.available(state.info.version)
                        : `${tAbout.updates.lastCheck}: ${last ? formatTimestamp(last, DATE_TIME_NUMERIC) : tAbout.updates.never}`}
                </span>
              </div>
              {state.phase === 'available' ? (
                <details className={styles.details}>
                  <summary>{tAbout.updates.available(state.info.version)}</summary>
                  <Notes markdown={state.info.notes} />
                </details>
              ) : null}
              {state.phase === 'error' && !state.info ? (
                <p role="alert" className={styles.error}>
                  {t.update.errors[state.code]}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      </Card>
      <ChangelogHistory version={version} />
    </>
  );
}
