/** "Changes in this version" plus older versions, from the embedded changelog data (offline). */
import { useEffect, useRef, useState } from 'react';
import { loadChangelog } from '@/core/changelog/load';
import { newToken, selectChangelog } from '@/core/changelog/select';
import {
  SEEN_EVENT,
  isUnread,
  loadHint,
  loadSeen,
  markSeen,
  saveHint,
} from '@/core/changelog/seen';
import type { ChangelogData, ChangelogVersion } from '@/core/changelog/types';
import { useLang } from '@/core/i18n/lang';
import { dateTimeFormat } from '@/core/i18n/format';
import { VersionNotes } from './VersionNotes';
import { t } from '@/strings';
import { tAbout } from '@/strings.about';
import { Button, SettingRow, Switch } from '@/ui';
import styles from './settings.module.css';

/**
 * The patch notes behind a closed toggle: the changelog (hundreds of KB, a thousand entries) loads and renders only
 * after the first click, so "Über Nemo" opens at once. The "new" switch stays visible without opening them.
 */
export function ChangelogList({ version }: { version: string }) {
  const [shown, setShown] = useState(false);
  const [hint, setHint] = useState(true);
  useEffect(() => {
    let alive = true;
    void loadHint().then((h) => alive && setHint(h));
    return () => {
      alive = false;
    };
  }, []);
  const c = t.about.changes;
  return (
    <>
      <div className={styles.row}>
        <Button
          aria-expanded={shown}
          data-testid="changelog-toggle"
          onClick={() => setShown((v) => !v)}
        >
          {c.open}
        </Button>
      </div>
      {shown ? <ChangelogNotes version={version} hint={hint} /> : null}
      <SettingRow id="about-updates--hint" label={c.hint} description={c.hintDescription}>
        <Switch
          checked={hint}
          onChange={(on: boolean) => {
            setHint(on);
            void saveHint(on);
          }}
          label={c.hint}
          labelHidden
        />
      </SettingRow>
    </>
  );
}

function ChangelogNotes({ version, hint }: { version: string; hint: boolean }) {
  const lang = useLang();
  const [data, setData] = useState<ChangelogData | undefined>();
  const [seen, setSeen] = useState<string[]>([]);
  // Every async result is dropped once the list is gone: no state update after unmount. Marking a version
  // seen fires SEEN_EVENT, which reloads the seen list here.
  useEffect(() => {
    let alive = true;
    const reloadSeen = () => void loadSeen().then((s) => alive && setSeen(s));
    void loadChangelog().then((d) => alive && setData(d));
    reloadSeen();
    window.addEventListener(SEEN_EVENT, reloadSeen);
    return () => {
      alive = false;
      window.removeEventListener(SEEN_EVENT, reloadSeen);
    };
  }, []);
  const c = t.about.changes;
  const view = data ? selectChangelog(data, version) : undefined;
  const open = (v: string) => void markSeen(v);
  const token = view ? newToken(view) : undefined;
  const unread = hint && isUnread(seen, token);
  const dateOf = (v: ChangelogVersion) =>
    v.date
      ? ` · ${dateTimeFormat({ dateStyle: 'medium' }).format(new Date(v.date + 'T00:00:00'))}`
      : '';
  // Once shown, the newest notes are open: the unreleased ones in a preview, else the running version.
  const openFirst = view?.unreleased ? 'unreleased' : view?.current?.version;
  // Closing the list or leaving the page after it was shown counts as having seen the newest notes (they were
  // open); the mark stays while you read. Never shown = never marked seen.
  const tokenRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    tokenRef.current = token;
  }, [token]);
  useEffect(
    () => () => {
      if (tokenRef.current) void markSeen(tokenRef.current);
    },
    [],
  );
  const block = (v: ChangelogVersion, title: string) =>
    data ? (
      <details
        className={styles.details}
        key={v.version}
        data-testid={`changelog-${v.version}`}
        onToggle={(e) => e.currentTarget.open && open(v.version)}
        open={v.version === openFirst || undefined}
      >
        <summary>
          {title}
          {v.version === openFirst && unread ? (
            <span data-testid="changelog-new"> · {c.fresh}</span>
          ) : null}
        </summary>
        <VersionNotes version={v} data={data} lang={lang} />
      </details>
    ) : null;
  return (
    <>
      {view?.unreleased ? block(view.unreleased, `${c.unreleased} · ${c.unreleasedNote}`) : null}
      {view?.current ? (
        block(view.current, `${c.version(view.current.version)}${dateOf(view.current)}`)
      ) : view?.unreleased ? null : (
        <details className={styles.details}>
          <summary>{tAbout.updates.current}</summary>
          <p className={styles.muted}>{tAbout.updates.none}</p>
        </details>
      )}
      {view && view.older.length > 0 ? (
        <details className={styles.details}>
          <summary>{c.older}</summary>
          {view.older.map((v) => block(v, `${c.version(v.version)}${dateOf(v)}`))}
        </details>
      ) : null}
    </>
  );
}
