import { useEffect, useRef, useState } from 'react';
import { getPlatform } from '@/core/platform';
import type { TweakState } from '@/core/platform/optimize';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Dialog, EmptyState, SelectField, Skeleton, Switch } from '@/ui';
import {
  changedHere,
  choiceLabel,
  isMicrosoftSource,
  resetMessage,
  switchState,
} from '../logic/tweaks';
import { MeasureFacts, MeasureGroup } from './MeasureGroup';
import styles from './TweakGroups.module.css';

/** The title of a setting (read at render time); an id without a text shows as itself. */
export const tweakTitle = (id: string): string => t.disk.tweaks.title[id] ?? id;

/** Focus wish for the foot of the groups (no setting has this id). */
const TOP = ':top';

/** The power plan has the group "Energie"; every other setting is in "Ruhiger und privater". */
const isPlan = (x: TweakState): boolean => x.id === 'powerPlan';

/**
 * The groups "Energie" and "Ruhiger und privater" of "Alle Maßnahmen": the small catalogue of
 * settings Windows offers itself, each with what it brings, what it costs, for whom, where Windows
 * shows it and the Microsoft page that documents it. A change is made natively only after the
 * state from before is stored, can be taken back in the notice and later in "Verlauf", and "Alle
 * zurücksetzen" in the foot puts every setting changed here back. Nothing is switched without a
 * click. The tab reads the list (`list`) and reads it again after every change (`onReload`).
 */
export function TweakGroups({
  list,
  failed,
  onReload,
  folds,
}: {
  list: TweakState[] | null;
  failed: boolean;
  onReload: () => void;
  folds: {
    energie: [boolean, (open: boolean) => void];
    ruhiger: [boolean, (open: boolean) => void];
  };
}) {
  const optimize = getPlatform().disk.optimize;
  const toast = useUiStore((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const foot = useRef<HTMLParagraphElement>(null);
  const resetWrap = useRef<HTMLDivElement>(null);
  const focusWish = useRef<string | null>(null);
  const x = t.disk.tweaks;
  const o = t.disk.opt;

  // A change can replace the very control that had the focus (two buttons become a switch, the
  // reset button leaves with the last change). The focus then goes to what stands in its place,
  // never to the page body; a focus the user moved elsewhere is left alone.
  useEffect(() => {
    const wish = focusWish.current;
    if (wish === null || !list) return;
    focusWish.current = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const target =
      wish === TOP
        ? (resetWrap.current?.querySelector<HTMLElement>('button') ?? foot.current)
        : rows.current
            .get(wish)
            ?.querySelector<HTMLElement>('[data-control] :is([role="switch"], select, button)');
    target?.focus();
  }, [list]);

  /** Reads the list again; the focus follows to `wish` if its control is gone by then. */
  const readAgain = (wish: string | null) => {
    focusWish.current = wish;
    onReload();
  };

  const takeBack = (tweakId: string, entryId: number) => {
    // Like a change: one thing at a time, so reloads and the focus do not cross.
    if (busy) return;
    setBusy(true);
    optimize
      .undo(entryId)
      .then(() => toast(t.disk.history.undoDone))
      .catch((e: unknown) =>
        toast(
          e instanceof Error && e.message === 'changed-elsewhere'
            ? t.disk.history.changedElsewhere
            : t.disk.history.undoFailed,
        ),
      )
      .finally(() => {
        setBusy(false);
        readAgain(tweakId);
      });
  };

  const change = (tweak: TweakState, target: boolean | string) => {
    // One change at a time. The controls stay enabled meanwhile (a disabled one would lose the
    // keyboard focus); a second press is simply not taken.
    if (busy) return;
    setBusy(true);
    const title = tweakTitle(tweak.id);
    optimize
      .setTweak(tweak.id, target)
      .then((entryId) => {
        if (entryId === null) return;
        toast(
          typeof target === 'boolean'
            ? x.switched(title, target)
            : x.chosen(title, tweak.options.find((o) => o.id === target)?.label ?? ''),
          { label: t.disk.history.undo, run: () => takeBack(tweak.id, entryId) },
        );
      })
      .catch(() => toast(x.setFailed))
      .finally(() => {
        setBusy(false);
        readAgain(tweak.id);
      });
  };

  const resetAll = () => {
    setConfirming(false);
    if (busy) return;
    setBusy(true);
    optimize
      .resetTweaks()
      .then((r) => toast(resetMessage(r, tweakTitle, x)))
      .catch(() => toast(x.setFailed))
      .finally(() => {
        setBusy(false);
        readAgain(TOP);
      });
  };

  const openRestorePoint = () => {
    optimize.openTool('systemProtection').catch(() => toast(t.disk.tidy.windows.openFailed));
  };

  const shown = list ? list.filter((s) => s.applicable) : [];
  const plan = shown.find(isPlan);
  const calm = shown.filter((s) => !isPlan(s));
  const changed = list ? changedHere(list) : [];
  const row = (tweak: TweakState) => (
    <li
      key={tweak.id}
      ref={(el) => {
        if (el) rows.current.set(tweak.id, el);
        else rows.current.delete(tweak.id);
      }}
      className={styles.row}
      data-testid={`tweak-${tweak.id}`}
    >
      <Row tweak={tweak} onChange={(target) => change(tweak, target)} />
    </li>
  );

  return (
    <>
      {failed ? (
        <div className={styles.failed}>
          <p role="alert">{x.failed}</p>
          <Button onClick={() => readAgain(TOP)}>{x.again}</Button>
        </div>
      ) : null}
      {!list && !failed ? (
        <div role="status">
          <span className="sr-only">{x.loading}</span>
          <Skeleton width="60%" height="1.25rem" />
        </div>
      ) : null}
      {plan ? (
        <MeasureGroup
          id="energie"
          name={o.group.energie}
          open={folds.energie[0]}
          onToggle={folds.energie[1]}
          busy={busy}
        >
          {row(plan)}
        </MeasureGroup>
      ) : null}
      {calm.length > 0 ? (
        <MeasureGroup
          id="ruhiger"
          name={o.group.ruhiger}
          note={o.group.ruhigerNote}
          open={folds.ruhiger[0]}
          onToggle={folds.ruhiger[1]}
          busy={busy}
        >
          {calm.map(row)}
        </MeasureGroup>
      ) : null}
      {list && shown.length === 0 ? <EmptyState title={x.none} /> : null}
      {shown.length > 0 ? (
        <div className={styles.foot}>
          {changed.length > 0 ? (
            <div className={styles.bar}>
              <p className={styles.status}>{x.changedCount(changed.length)}</p>
              <div ref={resetWrap}>
                <Button onClick={() => (busy ? undefined : setConfirming(true))}>
                  {x.resetAll}
                </Button>
              </div>
            </div>
          ) : null}
          <p ref={foot} tabIndex={-1} className={styles.muted}>
            {o.resetHint}
          </p>
          <div className={styles.restore}>
            <p className={styles.muted}>{x.restorePointHint}</p>
            <Button variant="ghost" onClick={openRestorePoint}>
              {x.restorePoint}
            </Button>
          </div>
        </div>
      ) : null}
      {confirming ? (
        <Dialog
          open
          onClose={() => setConfirming(false)}
          title={x.resetTitle}
          footer={
            <>
              <Button onClick={() => setConfirming(false)} data-autofocus>
                {x.cancel}
              </Button>
              <Button variant="primary" onClick={resetAll}>
                {x.resetConfirm}
              </Button>
            </>
          }
        >
          <p className={styles.dialogText}>{x.resetText}</p>
          <ul className={styles.dialogList}>
            {changed.map((c) => (
              <li key={c.id}>{tweakTitle(c.id)}</li>
            ))}
          </ul>
        </Dialog>
      ) : null}
    </>
  );
}

/**
 * The power plan: the select only chooses, "Übernehmen" applies. (A select that applies on change
 * would switch the plan of the whole PC on every arrow key.)
 */
function Choice({
  tweak,
  title,
  onApply,
}: {
  tweak: TweakState;
  title: string;
  onApply: (id: string) => void;
}) {
  const x = t.disk.tweaks;
  const [picked, setPicked] = useState<string | null>(null);
  // Whenever the active plan changes (applied, taken back, reset) the select shows it again.
  const [seen, setSeen] = useState(tweak.choice);
  if (seen !== tweak.choice) {
    setSeen(tweak.choice);
    setPicked(null);
  }
  // A picked plan that Windows no longer lists is forgotten.
  const listed = picked !== null && tweak.options.some((o) => o.id === picked) ? picked : null;
  const value = listed ?? tweak.choice ?? '';
  const same = value === (tweak.choice ?? '');
  const hintId = `disk-tweak-${tweak.id}-apply`;
  return (
    <div className={styles.pair}>
      <SelectField
        label={x.chooseLabel(title)}
        labelHidden
        value={value}
        onChange={(e) => setPicked(e.currentTarget.value)}
      >
        {tweak.choice === null ? <option value="">{x.noPlan}</option> : null}
        {tweak.options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </SelectField>
      {/* Locked with `aria-disabled`, not `disabled`: the button keeps the focus after applying. */}
      <Button
        className={styles.apply}
        aria-label={x.applyLabel(title)}
        aria-disabled={same}
        aria-describedby={same ? hintId : undefined}
        onClick={() => (same ? undefined : onApply(value))}
      >
        {x.apply}
      </Button>
      {/* Says why the button does nothing while the chosen plan is the active one. */}
      <span id={hintId} className="sr-only">
        {x.applyLocked}
      </span>
    </div>
  );
}

/** One setting: what it is, its control, and the folded details with risk and source. */
function Row({
  tweak,
  onChange,
}: {
  tweak: TweakState;
  onChange: (target: boolean | string) => void;
}) {
  const x = t.disk.tweaks;
  const o = t.disk.opt;
  const title = tweakTitle(tweak.id);
  const state = switchState(tweak);
  const plan = isPlan(tweak);
  const openSource = () => {
    if (isMicrosoftSource(tweak.sourceUrl)) void getPlatform().app.openUrl(tweak.sourceUrl);
  };
  return (
    <>
      <div className={styles.head}>
        <div className={styles.text}>
          <h4 className={styles.name}>{title}</h4>
          {plan ? (
            <MeasureFacts gain={o.row.plan.gain} cost={o.row.plan.cost} forText={o.row.plan.for} />
          ) : (
            <>
              <p className={styles.what}>{x.what[tweak.id]}</p>
              <MeasureFacts forText={o.label.forRow[tweak.id]} />
            </>
          )}
          {plan ? <p className={styles.what}>{o.power.allAccounts}</p> : null}
          {tweak.changedHere ? <p className={styles.changed}>{x.changedHere}</p> : null}
        </div>
        <div className={styles.control} data-control>
          {state === 'unreadable' ? null : tweak.kind === 'choice' ? (
            <Choice tweak={tweak} title={title} onApply={onChange} />
          ) : state === 'default' || state === 'custom' ? (
            // No known state (Windows decides itself, or a value this catalogue cannot place):
            // no switch pretends to know it.
            <div className={styles.pair}>
              <Button size="sm" aria-label={x.turnOnLabel(title)} onClick={() => onChange(true)}>
                {x.turnOn}
              </Button>
              <Button size="sm" aria-label={x.turnOffLabel(title)} onClick={() => onChange(false)}>
                {x.turnOff}
              </Button>
            </div>
          ) : (
            <Switch
              label={title}
              labelHidden
              tone="neutral"
              checked={state === 'on'}
              onChange={onChange}
            />
          )}
        </div>
      </div>
      <p className={styles.state}>
        {state === 'unreadable'
          ? x.unreadable
          : tweak.kind === 'choice'
            ? x.stateChoice(choiceLabel(tweak))
            : state === 'default'
              ? x.windowsDefault
              : state === 'custom'
                ? x.customValue
                : state === 'on'
                  ? x.stateOn
                  : x.stateOff}
      </p>
      <details className={styles.more}>
        <summary aria-label={x.moreLabel(title)}>{x.more}</summary>
        <div className={styles.moreBody}>
          {plan ? <p>{x.what[tweak.id]}</p> : null}
          <p>{x.detail[tweak.id]}</p>
          {tweak.risk === 'low' ? (
            <p>
              {x.riskLow} {x.riskNote[tweak.id] ?? ''}
            </p>
          ) : null}
          {tweak.refresh === 'explorer' ? <p>{x.refresh.explorer}</p> : null}
          {isMicrosoftSource(tweak.sourceUrl) ? (
            <p>
              <a
                href={tweak.sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                aria-label={x.sourceLabel(title)}
                onClick={(e) => {
                  e.preventDefault();
                  openSource();
                }}
              >
                {x.source}
              </a>
            </p>
          ) : null}
        </div>
      </details>
    </>
  );
}
