import {
  LEAVE_BUFFERS,
  MAX_PER_HOUR,
  PROMPT_SECONDS,
  REPEAT_MAX,
  REPEAT_MINUTES,
  STAGE_OPTIONS,
  useFocusSettings,
  type FocusSettings,
} from '@/core/settings/focus';
import type { ReactNode } from 'react';
import { useModuleStates } from '@/core/modules/activation';
import { getPlatform } from '@/core/platform';
import { useSettings } from '@/core/settings/settings';
import { z } from 'zod';
import { t } from '@/strings';
import { tFocus } from '@/strings.focus';
import { Chip, Chips, Segmented, SettingRow, SettingsGroup, Switch, TextField } from '@/ui';
import { FoldedGroup } from './FoldedGroup';
import { ReminderPreview } from './SettingExtras';
import styles from './settings.module.css';

type BoolKey = {
  [K in keyof FocusSettings]: FocusSettings[K] extends boolean ? K : never;
}[keyof FocusSettings];

/**
 * Settings → Benachrichtigungen → "Ruhige Erinnerungen": quiet hours, limit, stages, digest (synced
 * scope `focus`), as folded lines with the current choice ("Ruhezeit: 22:00–07:00 · Ändern").
 */
export function CalmRemindersSection() {
  const [v, patch] = useFocusSettings();
  const s = tFocus.reminders;
  // „Rest verteilen?“ belongs to the planner: offered only while it is on.
  const states = useModuleStates();
  const plannerOn = states?.planner === true;
  // the device exchange notifies at the PC only (package 4)
  const exchangeOn = states?.exchange === true && getPlatform().exchange.side === 'pc';
  const toggle = (key: BoolKey, label: string, hint: string) => (
    <SettingRow id={`calm-reminders--${key}`} label={label} description={hint}>
      <Switch
        label={label}
        labelHidden
        checked={v[key]}
        onChange={(x) => void patch({ [key]: x })}
      />
    </SettingRow>
  );
  const time = (key: 'quietFrom' | 'quietTo' | 'todoDigestTime', label: string) => (
    <TextField
      label={label}
      type="time"
      value={v[key]}
      onChange={(e) => {
        if (/^([01]\d|2[0-3]):[0-5]\d$/.test(e.target.value)) void patch({ [key]: e.target.value });
      }}
    />
  );
  const group = (id: string, title: string, current: string[], body: ReactNode) => (
    <FoldedGroup section="calm-reminders" id={id} title={title} current={current}>
      {body}
    </FoldedGroup>
  );
  return (
    <SettingsGroup id="calm-reminders" title={s.title} description={s.description}>
      {group(
        'inApp',
        s.inAppGroup,
        v.inAppPrompt
          ? [
              s.on,
              s.inAppPositions[v.inAppPosition],
              s.inAppSecondsOptions[String(v.inAppSeconds) as keyof typeof s.inAppSecondsOptions],
            ]
          : [s.off],
        <>
          {toggle('inAppPrompt', s.inAppPrompt, s.inAppPromptHint)}
          {v.inAppPrompt ? (
            <>
              <SettingRow id="calm-reminders--inAppPosition" label={s.inAppPosition}>
                <Segmented<'top' | 'bottom'>
                  label={s.inAppPosition}
                  value={v.inAppPosition}
                  options={(['top', 'bottom'] as const).map((p) => ({
                    value: p,
                    label: s.inAppPositions[p],
                  }))}
                  onChange={(inAppPosition) => void patch({ inAppPosition })}
                />
              </SettingRow>
              <SettingRow id="calm-reminders--inAppSeconds" label={s.inAppSeconds}>
                <Segmented<string>
                  label={s.inAppSeconds}
                  value={String(v.inAppSeconds)}
                  options={PROMPT_SECONDS.map((n) => ({
                    value: String(n),
                    label: s.inAppSecondsOptions[String(n) as keyof typeof s.inAppSecondsOptions],
                  }))}
                  onChange={(x) => void patch({ inAppSeconds: Number(x) })}
                />
              </SettingRow>
              <ReminderPreview position={v.inAppPosition} />
            </>
          ) : null}
        </>,
      )}
      {group(
        'quiet',
        s.quietHours,
        v.quietHours ? [`${v.quietFrom}–${v.quietTo}`] : [s.off],
        <>
          {toggle('quietHours', s.quietHours, s.quietHoursHint)}
          {v.quietHours ? (
            <SettingRow id="calm-reminders--quietTimes" label={s.quietTimes}>
              <div className={styles.timePair}>
                {time('quietFrom', s.from)}
                {time('quietTo', s.to)}
              </div>
            </SettingRow>
          ) : null}
        </>,
      )}
      {group(
        'limit',
        s.maxPerHour,
        [v.maxPerHour === 0 ? s.noLimit : String(v.maxPerHour)],
        <SettingRow
          id="calm-reminders--maxPerHour"
          label={s.maxPerHour}
          description={s.maxPerHourHint}
        >
          <Segmented<string>
            label={s.maxPerHour}
            value={String(v.maxPerHour)}
            options={MAX_PER_HOUR.map((n) => ({
              value: String(n),
              label: n === 0 ? s.noLimit : String(n),
            }))}
            onChange={(x) => void patch({ maxPerHour: Number(x) })}
          />
        </SettingRow>,
      )}
      {group(
        'staggered',
        s.staggered,
        v.staggered ? v.stages.map((m) => s.stageLabel(m)) : [s.off],
        <>
          {toggle('staggered', s.staggered, s.staggeredHint)}
          {v.staggered ? (
            <SettingRow id="calm-reminders--stages" label={s.stages}>
              <Chips label={s.stages}>
                {STAGE_OPTIONS.map((m) => (
                  <Chip
                    key={m}
                    label={s.stageLabel(m)}
                    selected={v.stages.includes(m)}
                    onClick={() =>
                      void patch({
                        stages: v.stages.includes(m)
                          ? v.stages.filter((x) => x !== m)
                          : [...v.stages, m].sort((a, b) => b - a).slice(0, 5),
                      })
                    }
                  />
                ))}
              </Chips>
            </SettingRow>
          ) : null}
        </>,
      )}
      {group(
        'leave',
        s.leaveHint,
        v.leaveHint ? [s.on, s.leaveBufferOption(v.leaveBuffer)] : [s.off],
        <>
          {toggle('leaveHint', s.leaveHint, s.leaveHintHint)}
          {v.leaveHint ? (
            <SettingRow
              id="calm-reminders--leaveBuffer"
              label={s.leaveBuffer}
              description={s.leaveBufferHint}
            >
              <Segmented<string>
                label={s.leaveBuffer}
                value={String(v.leaveBuffer)}
                options={LEAVE_BUFFERS.map((n) => ({
                  value: String(n),
                  label: s.leaveBufferOption(n),
                }))}
                onChange={(x) => void patch({ leaveBuffer: Number(x) })}
              />
            </SettingRow>
          ) : null}
        </>,
      )}
      {group(
        'backupHint',
        s.backupHint,
        [v.backupHint ? s.on : s.off],
        toggle('backupHint', s.backupHint, s.backupHintHint),
      )}
      {group(
        'leadHint',
        s.leadHintTitle,
        [v.leadHint ? s.on : s.off],
        toggle('leadHint', s.leadHintTitle, s.leadHintHint),
      )}
      {group(
        'followUp',
        s.followUp,
        v.followUp
          ? [s.repeatEveryOption(v.repeatMinutes), s.repeatMaxOption(v.repeatMax)]
          : [s.off],
        <>
          {toggle('followUp', s.followUp, s.followUpHint)}
          {v.followUp ? (
            <>
              <SettingRow id="calm-reminders--repeatMinutes" label={s.repeatEvery}>
                <Segmented<string>
                  label={s.repeatEvery}
                  value={String(v.repeatMinutes)}
                  options={REPEAT_MINUTES.map((n) => ({
                    value: String(n),
                    label: s.repeatEveryOption(n),
                  }))}
                  onChange={(x) => void patch({ repeatMinutes: Number(x) })}
                />
              </SettingRow>
              <SettingRow
                id="calm-reminders--repeatMax"
                label={s.repeatMax}
                description={s.repeatMaxHint}
              >
                <Segmented<string>
                  label={s.repeatMax}
                  value={String(v.repeatMax)}
                  options={REPEAT_MAX.map((n) => ({
                    value: String(n),
                    label: s.repeatMaxOption(n),
                  }))}
                  onChange={(x) => void patch({ repeatMax: Number(x) })}
                />
              </SettingRow>
            </>
          ) : null}
        </>,
      )}
      {group(
        'digest',
        s.todoDigest,
        v.todoDigest ? [v.todoDigestTime] : [s.off],
        <>
          {toggle('todoDigest', s.todoDigest, s.todoDigestHint)}
          {v.todoDigest ? (
            <SettingRow id="calm-reminders--digestTime" label={s.digestTime}>
              {time('todoDigestTime', s.digestTime)}
            </SettingRow>
          ) : null}
        </>,
      )}
      {plannerOn
        ? group(
            'rest',
            s.restReminder,
            [v.restReminder ? s.on : s.off],
            toggle('restReminder', s.restReminder, s.restReminderHint),
          )
        : null}
      {exchangeOn ? <ExchangeNotify group={group} /> : null}
    </SettingsGroup>
  );
}

/**
 * The device exchange's own switch (module scope, synced), read here without importing the module. Source of the shape:
 * `modules/exchange/settings.ts` – change both together.
 */
const exchangeNotifySchema = z.object({ notify: z.boolean() });

/**
 * „Bei Eingang benachrichtigen“ of the device exchange (package 4): the same switch as in its module settings, shown
 * here only at the PC (the phone gets no system notification) while the module is on. Off by default.
 */
function ExchangeNotify({
  group,
}: {
  group: (id: string, title: string, current: string[], body: ReactNode) => ReactNode;
}) {
  const s = tFocus.reminders;
  const [v, patch] = useSettings('module.exchange', exchangeNotifySchema, { notify: false });
  const label = t.exchange.meta.notify;
  const on = v?.notify === true;
  return group(
    'exchange',
    `${t.exchange.meta.name}: ${label}`,
    [on ? s.on : s.off],
    <SettingRow
      id="calm-reminders--exchangeNotify"
      label={label}
      description={t.exchange.meta.notifyHelp}
    >
      <Switch label={label} labelHidden checked={on} onChange={(x) => void patch({ notify: x })} />
    </SettingRow>,
  );
}
