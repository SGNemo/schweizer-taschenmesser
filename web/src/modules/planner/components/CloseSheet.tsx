import { useEffect, useId, useState } from 'react';
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { PlanDoneEntry } from '@/core/modules/contributions';
import { dayName } from '@/core/plan/explain';
import { addDaysStr } from '@/core/time/dates';
import { Button, Dialog } from '@/ui';
import { spreadRest, takeOffMany } from '../actions';
import type { BoardDay } from '../board';
import { closeLoose, closeStays } from '../close';
import { storeClosedDay } from '../closeDay';
import { PASS_DISMISSED_KEY, readKeys } from '../pass';
import { PlannerOffError, previewUser } from '../services';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

export type CloseWay = 'spread' | 'none' | 'leave';

/** The spread's preview (the pass's step 3: from tomorrow, capacity respected): where each thing would land. */
interface Preview {
  key: string;
  loose: string[];
  landing: [string, string[]][];
  heldBack: string[];
}

/**
 * „Tag abschließen“ (planner day room 5, CONCEPT §5, COPY D3–D6): a sheet in today's room. What is done (D4), then one
 * question about what is open (D5) with one choice (D6), „Liegen lassen“ by default. Locked rows, split parts and
 * things bound to today stay and are named. One journal entry for the way chosen; closing the sheet writes nothing.
 * Afterwards `planner.closedDay` is today (device-local).
 */
export function CloseSheet({
  day,
  done,
  titles,
  onClose,
  onClosed,
}: {
  day: BoardDay;
  done: readonly PlanDoneEntry[];
  titles: Record<string, string>;
  onClose: () => void;
  onClosed: () => void;
}) {
  const id = useId();
  const tomorrow = addDaysStr(day.date, 1);
  const loose = [...new Set(closeLoose(day).map((r) => r.itemKey))];
  const stays = closeStays(day);
  const [way, setWay] = useState<CloseWay>('leave');
  const [preview, setPreview] = useState<Preview | undefined>();
  const [failed, setFailed] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const looseKey = loose.join('|');
  const titleOf = (key: string) =>
    titles[key] ?? day.rows.find((r) => r.itemKey === key)?.title ?? '';

  // Dry and queued: the preview writes nothing.
  useEffect(() => {
    if (way !== 'spread' || !looseKey) return;
    let live = true;
    const keys = looseKey.split('|');
    previewUser([], [], { loose: keys, notBefore: tomorrow })
      .then((out) => {
        if (!live) return;
        const handed = new Set(keys);
        const landing = new Map<string, string[]>();
        for (const x of [...out.result.diff.added, ...out.result.diff.moved]) {
          const key = x.id.slice(0, x.id.lastIndexOf('#'));
          if (!handed.has(key)) continue;
          const list = landing.get(x.to) ?? [];
          const title = out.titles[key] ?? titles[key] ?? '';
          if (!list.includes(title)) list.push(title);
          landing.set(x.to, list);
        }
        setPreview({
          key: looseKey,
          loose: keys,
          landing: [...landing].sort(([a], [b]) => a.localeCompare(b)),
          heldBack: out.result.heldBack ?? [],
        });
      })
      .catch((e: unknown) => {
        if (!(e instanceof PlannerOffError)) console.error('[planner] close preview failed');
        if (live) setFailed(looseKey);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the keys and the way drive the preview, not the titles
  }, [way, looseKey, tomorrow]);
  const shown = preview?.key === looseKey ? preview : undefined;
  const spreadDown = way === 'spread' && failed === looseKey;

  async function apply() {
    if (busy) return;
    setBusy(true);
    try {
      let ok = true;
      if (loose.length > 0 && way === 'spread' && shown) {
        ok = await spreadRest(shown.loose, tomorrow, titles, tomorrow);
      } else if (loose.length > 0 && way === 'none') {
        ok = await takeOffMany(loose, titles, tomorrow);
      } else if (loose.length > 0) {
        // „Liegen lassen“: nothing in the planner's tables – tomorrow they are „Noch offen“, and the pass's offer does
        // not greet him with them (device-local).
        const known = readKeys(await getMeta<unknown>(PASS_DISMISSED_KEY)) ?? [];
        await setMeta(PASS_DISMISSED_KEY, [...new Set([...known, ...loose])]);
      }
      if (!ok) return;
      await storeClosedDay(day.date);
      onClosed();
    } finally {
      setBusy(false);
    }
  }

  const ways: { id: CloseWay; label: string }[] = [
    { id: 'spread', label: tPlanner.close.spread },
    { id: 'none', label: tPlanner.close.noDay },
    { id: 'leave', label: tPlanner.close.leave },
  ];
  return (
    <Dialog
      open
      onClose={onClose}
      title={tPlanner.close.title}
      footer={
        <Button
          variant="primary"
          onClick={() => void apply()}
          disabled={busy || (way === 'spread' && loose.length > 0 && !shown)}
          aria-describedby={spreadDown ? `${id}-down` : undefined}
          data-testid="close-apply"
        >
          {tPlanner.close.title}
        </Button>
      }
    >
      <div className={styles.closeSheet} data-testid="close-sheet">
        {done.length > 0 ? (
          <section aria-labelledby={`${id}-done`}>
            <h3 id={`${id}-done`} className={styles.caps}>
              {tPlanner.close.doneHead}
            </h3>
            <ul className={styles.plain} aria-labelledby={`${id}-done`}>
              {done.map((d) => (
                <li key={d.itemKey}>{d.title}</li>
              ))}
            </ul>
          </section>
        ) : null}
        {loose.length > 0 ? (
          <fieldset className={styles.closeWays}>
            <legend className={styles.caps}>{tPlanner.close.ask}</legend>
            <ul className={styles.plain}>
              {loose.map((k) => (
                <li key={k}>{titleOf(k)}</li>
              ))}
            </ul>
            {ways.map((w) => (
              <label key={w.id} className={styles.closeWay}>
                <input
                  type="radio"
                  name={`${id}-way`}
                  value={w.id}
                  checked={way === w.id}
                  onChange={() => setWay(w.id)}
                />
                <span>{w.label}</span>
              </label>
            ))}
            {way === 'leave' ? <p className={styles.line}>{tPlanner.close.leaveNote}</p> : null}
            {way === 'spread' && shown ? (
              <ul className={styles.plain} data-testid="close-preview">
                {shown.landing.map(([date, list]) => (
                  <li key={date}>
                    {dayName(date)}: {list.join(', ')}
                  </li>
                ))}
              </ul>
            ) : null}
            {way === 'spread' && shown && shown.heldBack.length > 0 ? (
              <p className={styles.line}>{tPlanner.pass.noFit(shown.heldBack.length)}</p>
            ) : null}
            {spreadDown ? (
              <p id={`${id}-down`} className={styles.line}>
                {tPlanner.pass.spreadDown}
              </p>
            ) : null}
          </fieldset>
        ) : null}
        {stays.length > 0 ? (
          <section aria-labelledby={`${id}-stays`}>
            <p id={`${id}-stays`} className={styles.line}>
              {tPlanner.close.stays}
            </p>
            <ul className={styles.plain} aria-labelledby={`${id}-stays`}>
              {stays.map((r) => (
                <li key={r.itemKey}>{r.title}</li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </Dialog>
  );
}
