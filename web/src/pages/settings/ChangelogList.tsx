/** "Über Nemo": the patch notes by calendar week, from the embedded changelog data (offline). */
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
import { itemsFromEntries } from '@/core/changelog/summary';
import { useNewChangelog } from '@/core/changelog/useNewChangelog';
import type { ChangelogData } from '@/core/changelog/types';
import { datedEntries, groupByWeek } from '@/core/changelog/weeks';
import { useLang } from '@/core/i18n/lang';
import { useModuleStates } from '@/core/modules/activation';
import { today } from '@/core/time/now';
import { WeekList } from '@/layout/ChangeSummary';
import { t } from '@/strings';
import { tAbout } from '@/strings.about';
import { Badge, Button, SettingRow, Switch } from '@/ui';
import styles from './settings.module.css';

/**
 * The patch notes behind a closed toggle: the changelog (hundreds of KB, a thousand entries) loads and renders only
 * after the first click, so "Über Nemo" opens at once. The "new" switch stays visible without opening them.
 */
export function ChangelogList({ version }: { version: string }) {
  const [shown, setShown] = useState(false);
  const [hint, setHint] = useState(true);
  // The quiet "Neu" from the token alone: the changelog itself stays unloaded until the toggle is clicked.
  const fresh = useNewChangelog();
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
          {shown ? c.hide : c.open}
        </Button>
        {fresh && hint && !shown ? (
          <span data-testid="changelog-toggle-new">
            <Badge>{c.fresh}</Badge>
          </span>
        ) : null}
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
  const moduleStates = useModuleStates();
  const [data, setData] = useState<ChangelogData | undefined>();
  const [seen, setSeen] = useState<string[]>([]);
  // Every async result is dropped once the list is gone: no state update after unmount. Marking the notes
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
  const token = view ? newToken(view) : undefined;
  const unread = hint && isUnread(seen, token);
  // Closing the list or leaving the page after it was shown counts as having seen the newest notes (the newest
  // week was open); the mark stays while you read. Never shown = never marked seen.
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
  if (!data || !view) return null;
  const weeks = groupByWeek(
    itemsFromEntries(
      datedEntries([view.unreleased, view.current, ...view.older]),
      data.areas,
      lang,
    ),
    { ...(moduleStates ? { moduleStates } : {}), lang, fallbackDate: today() },
  );
  if (weeks.length === 0) return <p className={styles.muted}>{tAbout.updates.none}</p>;
  return (
    <WeekList
      weeks={weeks}
      mark={unread ? <span data-testid="changelog-new">· {c.fresh}</span> : undefined}
    />
  );
}
