import { useState } from 'react';
import { getPlatform } from '@/core/platform';
import type { NotificationPermissionState } from '@/core/notifications/service';
import { patchFocusSettings, useFocusSettings } from '@/core/settings/focus';
import { Button, Checkbox, SelectField, Segmented } from '@/ui';
import styles from '../routes/calendar.module.css';
import { tCalendar } from '@/strings.calendar';

const QUICK = ['none', '60', '1440'] as const;

/** Lead times offered besides the quick choices, in minutes. */
export const NOTIFY_LEADS = [0, 5, 10, 15, 30, 60, 1440] as const;
export const leadLabel = (m: number): string =>
  m === 0
    ? tCalendar.notify.atStart
    : m === 60
      ? tCalendar.notify.hour
      : m === 1440
        ? tCalendar.notify.day
        : tCalendar.notify.minutes(m);

/**
 * "Erinnern: keine · 1 h · 1 Tag" for an appointment with a time. A choice can be remembered
 * (synced `focus.eventLead`); the editor applies it to a new appointment (`EventEditor`), so it only preselects the chip, nothing is switched on
 * for other appointments. A calm hint appears when the system permission is missing.
 */
export function LeadRow({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [focus] = useFocusSettings();
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getPlatform().notifications.permission(),
  );
  const [other, setOther] = useState(false);
  const n = tCalendar.notify;

  const quick = (QUICK as readonly string[]).includes(value);
  const showSelect = other || !quick;
  const set = onChange;
  const missing = permission === 'default' || permission === 'denied';
  return (
    <div className={styles.leadRow} data-testid="lead-row">
      <Segmented<string>
        label={n.rowLabel}
        value={showSelect ? 'other' : value}
        options={[
          { value: 'none', label: n.noneShort },
          { value: '60', label: n.hourShort },
          { value: '1440', label: n.dayShort },
          { value: 'other', label: n.other },
        ]}
        onChange={(v) => {
          if (v === 'other') {
            setOther(true);
            if (quick) set('15');
          } else {
            setOther(false);
            set(v);
          }
        }}
      />
      {showSelect ? (
        <SelectField label={n.label} value={value} onChange={(e) => set(e.target.value)}>
          {NOTIFY_LEADS.map((m) => (
            <option key={m} value={m}>
              {leadLabel(m)}
            </option>
          ))}
        </SelectField>
      ) : null}
      {value !== 'none' ? (
        <Checkbox
          label={n.remember}
          checked={focus.eventLead === Number(value)}
          onChange={(e) =>
            void patchFocusSettings({ eventLead: e.target.checked ? Number(value) : null })
          }
        />
      ) : null}
      {value !== 'none' && missing && focus.leadHint ? (
        <div className={styles.leadHint} role="note" data-testid="lead-permission-hint">
          <span>{permission === 'denied' ? n.permissionDenied : n.permissionMissing}</span>
          {permission === 'default' ? (
            <Button
              variant="ghost"
              onClick={async () =>
                setPermission(await getPlatform().notifications.requestPermission())
              }
            >
              {n.allow}
            </Button>
          ) : null}
          <Button variant="ghost" onClick={() => void patchFocusSettings({ leadHint: false })}>
            {n.hintOff}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
