import { changedFields } from '@/core/db/patch';
import { formatMinutes } from '@/core/i18n/format';
import { useState } from 'react';
import { useModuleStates } from '@/core/modules/activation';
import { PlanMark } from '@/core/entitylinks/PlanMark';
import { addDaysStr, startOfWeekStr } from '@/core/time/dates';
import { useLiveQuery } from 'dexie-react-hooks';
import { today } from '@/core/time/now';
import { useWeekStart } from '@/core/settings/core';
import type { Stored } from '@/core/db/types';
import { weekdayShort } from '@/core/recurrence/describe';
import { deleteWithUndo } from '@/core/undo/withToast';
import { t } from '@/strings';
import {
  AdvancedFields,
  Button,
  Dialog,
  Form,
  FormActions,
  SelectField,
  Switch,
  TextField,
  TimeField,
} from '@/ui';
import { entryRepo, goalRepo } from '../repo';
import { nextTurn } from '../logic';
import { goalSchema, type Goal } from '../schema';
import styles from '../habits.module.css';
import { tHabits } from '@/strings.habits';

export type GoalTarget = Stored<Goal> | 'new' | null;

type TemplateId = 'water' | 'walk' | 'stretch' | 'pill';
/** „Zeit im Plan freihalten“ (concept H1): the offered lengths; „Andere Dauer …“ takes 5–240 minutes. */
const KEEP_FREE = [15, 30, 60] as const;
/** Starting points; the name and unit come from the strings, the rest is fixed here. */
const TEMPLATES: Record<TemplateId, Partial<Goal>> = {
  // No reminder window: six nudges a day are not a starting point (QA 8 H12, FOCUS-GUIDELINES); whoever wants some
  // switches them on at „Erinnerung“, where they show.
  water: { kind: 'count', target: 8 },
  walk: { kind: 'yesno', target: 1, weekdays: [1, 2, 3, 4, 5] },
  stretch: { kind: 'yesno', target: 1, period: 'week', weeklyTimes: 3 },
  pill: { kind: 'yesno', target: 1, reminder: { kind: 'time', time: '08:00' } },
};

export function GoalEditor({
  target,
  nextOrder,
  onClose,
}: {
  target: GoalTarget;
  nextOrder: number;
  onClose: () => void;
}) {
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={target === 'new' || target === null ? tHabits.add : tHabits.edit}
    >
      {target ? (
        <Fields
          key={target === 'new' ? 'new' : target.id}
          target={target}
          nextOrder={nextOrder}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function Fields({
  target,
  nextOrder,
  onClose,
}: {
  target: NonNullable<GoalTarget>;
  nextOrder: number;
  onClose: () => void;
}) {
  const existing = target === 'new' ? null : target;
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<Goal['kind']>(existing?.kind ?? 'yesno');
  const [goal, setGoal] = useState(String(existing?.target ?? 1));
  const [unit, setUnit] = useState(existing?.unit ?? '');
  const [period, setPeriod] = useState<Goal['period']>(existing?.period ?? 'day');
  const [weekdays, setWeekdays] = useState<number[]>(existing?.weekdays ?? []);
  const [weekly, setWeekly] = useState(String(existing?.weeklyTimes ?? 3));
  const [remKind, setRemKind] = useState<'off' | 'time' | 'window'>(
    existing?.reminder?.kind ?? 'off',
  );
  const rem = existing?.reminder;
  const [time, setTime] = useState(rem?.kind === 'time' ? rem.time : '08:00');
  const [from, setFrom] = useState(rem?.kind === 'window' ? rem.from : '09:00');
  const [to, setTo] = useState(rem?.kind === 'window' ? rem.to : '19:00');
  const [every, setEvery] = useState(String(rem?.kind === 'window' ? rem.everyMin : 120));
  const [error, setError] = useState('');
  // Planner hub S4: 'none', one of `KEEP_FREE`, or 'other' with its own minutes.
  const [keep, setKeep] = useState<string>(
    existing?.minutes === undefined
      ? 'none'
      : (KEEP_FREE as readonly number[]).includes(existing.minutes)
        ? String(existing.minutes)
        : 'other',
  );
  const [keepOther, setKeepOther] = useState(String(existing?.minutes ?? 45));
  const [keepError, setKeepError] = useState('');
  // „Im Plan zeigen“ (G8, planner day room 2b): only offered while the planner is on. A stored goal keeps its choice; a
  // new one starts on for „pro Woche“ (Wochenziele, package C: a weekly goal is what the plan should carry) and off for
  // a daily one, until he flips the switch himself.
  const [inPlanSet, setInPlan] = useState<boolean>();
  const inPlan = inPlanSet ?? (existing ? existing.planner === true : period === 'week');
  const plannerOn = useModuleStates()?.planner === true;

  function template(id: TemplateId) {
    const tpl = TEMPLATES[id];
    setName(tHabits.templates[id].name);
    setUnit(tHabits.templates[id].unit);
    setKind(tpl.kind ?? 'yesno');
    setGoal(String(tpl.target ?? 1));
    setPeriod(tpl.period ?? 'day');
    setWeekdays(tpl.weekdays ?? []);
    setWeekly(String(tpl.weeklyTimes ?? 3));
    const r = tpl.reminder;
    setRemKind(r?.kind ?? 'off');
    if (r?.kind === 'time') setTime(r.time);
    if (r?.kind === 'window') {
      setFrom(r.from);
      setTo(r.to);
      setEvery(String(r.everyMin));
    }
  }

  async function save() {
    // „Andere Dauer …“ says its own range at the field, not only the generic line below the form.
    const other = Number(keepOther);
    if (
      period === 'day' &&
      keep === 'other' &&
      (keepOther.trim() === '' || !Number.isInteger(other) || other < 5 || other > 240)
    )
      return setKeepError(tHabits.form.keepFreeRange);
    setKeepError('');
    const data = {
      name: name.trim(),
      kind,
      target: kind === 'count' ? Number(goal) || 1 : 1,
      unit: kind === 'count' ? unit.trim() || undefined : undefined,
      period,
      weekdays: period === 'day' && weekdays.length > 0 ? [...weekdays].sort() : undefined,
      weeklyTimes: Number(weekly) || 3,
      reminder:
        remKind === 'time'
          ? { kind: 'time' as const, time }
          : remKind === 'window'
            ? { kind: 'window' as const, from, to, everyMin: Number(every) || 120 }
            : undefined,
      // Only a daily goal has a day to keep free.
      minutes:
        period !== 'day' || keep === 'none'
          ? undefined
          : keep === 'other'
            ? Number(keepOther)
            : Number(keep),
      order: existing?.order ?? nextOrder,
      // Only what he could see is stored: with the planner off the switch is hidden and left as it is.
      planner: plannerOn ? inPlan || undefined : existing?.planner,
      archived: existing?.archived,
    };
    const parsed = goalSchema.safeParse(data);
    // A window may run past midnight (22:00–01:00); one without length is no window.
    if (!parsed.success || (remKind === 'window' && from === to)) return setError(t.errors.generic);
    if (existing) await goalRepo.update(existing.id, changedFields(opened ?? existing, data));
    else await goalRepo.create(data);
    onClose();
  }

  // „Im Plan · Di“ (planner day room 2b, L5): the day of the goal's next open turn in the plan – none when it is off,
  // done for the week or resting. In the detail only, so the list keeps its stimulus budget.
  const day = today();
  const weekStart = useWeekStart();
  const entries = useLiveQuery(
    () =>
      existing
        ? entryRepo.table
            .where('date')
            .between(startOfWeekStr(day, weekStart), addDaysStr(day, 6), true, true)
            .filter((e) => e.goalId === existing.id && e.deletedAt === null)
            .toArray()
        : [],
    [existing?.id, day, weekStart],
  );
  const turn = existing && entries ? nextTurn(existing, entries, day, weekStart) : undefined;
  return (
    <Form onSubmit={save}>
      {existing && turn ? (
        <PlanMark
          module="habits"
          id={existing.id}
          variant="detail"
          onGo={onClose}
          fallbackDay={turn.day}
          fallbackKey={turn.key}
        />
      ) : null}
      {existing ? null : (
        <div className={styles.days} role="group" aria-label={tHabits.form.templates}>
          {(['water', 'walk', 'stretch', 'pill'] as const).map((id) => (
            <Button key={id} variant="secondary" size="sm" onClick={() => template(id)}>
              {tHabits.templates[id].name}
            </Button>
          ))}
        </div>
      )}
      <TextField
        label={tHabits.form.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        data-autofocus
      />
      <SelectField
        label={tHabits.form.kind}
        value={kind}
        onChange={(e) => setKind(e.target.value as Goal['kind'])}
      >
        <option value="yesno">{tHabits.form.yesno}</option>
        <option value="count">{tHabits.form.count}</option>
      </SelectField>
      {kind === 'count' ? (
        <div className={styles.split}>
          <TextField
            label={tHabits.form.target}
            type="number"
            inputMode="numeric"
            min={1}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
          <TextField
            label={tHabits.form.unit}
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          />
        </div>
      ) : null}
      <SelectField
        label={tHabits.form.reminder}
        value={remKind}
        onChange={(e) => setRemKind(e.target.value as 'off' | 'time' | 'window')}
        hint={remKind === 'window' ? tHabits.form.reminderHint : undefined}
      >
        <option value="off">{tHabits.form.reminderOff}</option>
        <option value="time">{tHabits.form.reminderTime}</option>
        <option value="window">{tHabits.form.reminderWindow}</option>
      </SelectField>
      {remKind === 'time' ? (
        <TimeField label={tHabits.form.at} value={time} onChange={setTime} />
      ) : null}
      {remKind === 'window' ? (
        <div className={styles.split}>
          <TimeField label={tHabits.form.from} value={from} onChange={setFrom} />
          <TimeField label={tHabits.form.to} value={to} onChange={setTo} />
          <TextField
            label={tHabits.form.every}
            type="number"
            inputMode="numeric"
            min={15}
            value={every}
            onChange={(e) => setEvery(e.target.value)}
          />
        </div>
      ) : null}
      <AdvancedFields
        moduleId="habits"
        hasData={period === 'week' || weekdays.length > 0 || keep !== 'none'}
      >
        <SelectField
          label={tHabits.form.period}
          value={period}
          onChange={(e) => setPeriod(e.target.value as Goal['period'])}
        >
          <option value="day">{tHabits.form.day}</option>
          <option value="week">{tHabits.form.week}</option>
        </SelectField>
        {period === 'week' ? (
          <TextField
            label={tHabits.form.weeklyTimes}
            type="number"
            inputMode="numeric"
            min={1}
            max={7}
            value={weekly}
            onChange={(e) => setWeekly(e.target.value)}
          />
        ) : (
          <div role="group" aria-label={tHabits.form.weekdays}>
            <p className={styles.meta}>
              {tHabits.form.weekdays} · {tHabits.form.weekdaysHint}
            </p>
            <div className={styles.days}>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={styles.chip}
                  aria-pressed={weekdays.includes(d)}
                  onClick={() =>
                    setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))
                  }
                >
                  {weekdayShort(d)}
                </button>
              ))}
            </div>
          </div>
        )}
        {plannerOn ? (
          <Switch
            label={tHabits.form.inPlan}
            hint={tHabits.form.inPlanHint}
            checked={inPlan}
            onChange={setInPlan}
          />
        ) : null}
        {period === 'day' ? (
          <>
            <SelectField
              label={tHabits.form.keepFree}
              hint={tHabits.form.keepFreeHint}
              value={keep}
              onChange={(e) => setKeep(e.target.value)}
            >
              <option value="none">{tHabits.form.keepFreeNone}</option>
              {KEEP_FREE.map((m) => (
                <option key={m} value={String(m)}>
                  {formatMinutes(m)}
                </option>
              ))}
              <option value="other">{tHabits.form.keepFreeOther}</option>
            </SelectField>
            {keep === 'other' ? (
              <TextField
                label={tHabits.form.keepFreeMinutes}
                type="number"
                inputMode="numeric"
                min={5}
                max={240}
                value={keepOther}
                onChange={(e) => {
                  setKeepOther(e.target.value);
                  setKeepError('');
                }}
                {...(keepError ? { error: keepError } : {})}
              />
            ) : null}
          </>
        ) : null}
      </AdvancedFields>
      {error ? <p role="alert">{error}</p> : null}
      <FormActions
        start={
          existing ? (
            <Button
              variant="danger"
              onClick={async () => {
                const entries = (
                  await entryRepo.table.where('goalId').equals(existing.id).toArray()
                )
                  .filter((e) => e.deletedAt === null)
                  .map((e) => e.id);
                await deleteWithUndo(async () => {
                  await entryRepo.removeMany(entries);
                  await goalRepo.remove(existing.id);
                });
                onClose();
              }}
            >
              {t.actions.delete}
            </Button>
          ) : undefined
        }
      >
        <Button onClick={onClose}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {existing ? t.actions.save : tHabits.add}
        </Button>
      </FormActions>
    </Form>
  );
}
