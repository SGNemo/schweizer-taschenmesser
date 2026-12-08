import { dryRunAll } from '@/core/automation';
import { tAuto } from '@/strings.automation';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, useSyncExternalStore } from 'react';
import {
  applySeed,
  DEMO_PASSPHRASE,
  isSeedSyncOn,
  readSeedState,
  removeSeed,
  resetEverything,
  seedCounts,
  setSeedSync,
} from '@/core/seed/dev';
import {
  SIMULATE_KEY,
  SIMULATIONS,
  setSimulation,
  type Simulation,
} from '@/core/supporter/devSupporter';
import { db } from '@/core/db/db';
import {
  getSnapshot as measureSnapshot,
  subscribe as measureSubscribe,
} from '@/core/measure/recorder';
import { reloadAndMeasure, startMeasure } from '@/layout/measure/measureActions';
import {
  ARRIVAL_FADES,
  getSnapshot as arrivalSnapshot,
  setDevArrival,
  subscribe as arrivalSubscribe,
  type ArrivalFade,
} from '@/layout/arrival/devArrival';
import { SEED_SCALES, type SeedScale } from '@/core/seed/types';
import { availableManifests } from '@/core/modules/available';
import { tDev } from '@/strings.dev';
import { useUiStore } from '@/stores/ui';
import { Button, Card, DangerZone, Segmented, SelectField, Switch, TextField } from '@/ui';
import { RemoteLatencyProbe } from './RemoteLatencyProbe';
import styles from './settings.module.css';

/** Dev-Preview only: generated test data (see `core/seed/`). Stable builds never mount this. */
export default function DeveloperSection() {
  const toast = useUiStore((s) => s.toast);
  const state = useLiveQuery(() => readSeedState(), []);
  const counts = useLiveQuery(() => seedCounts(), []);
  const syncOn = useLiveQuery(() => isSeedSyncOn(), []);
  const simulation = useLiveQuery(async () => {
    const value = (await db.table('_meta').get(SIMULATE_KEY))?.value;
    return (SIMULATIONS as readonly unknown[]).includes(value) ? (value as Simulation) : 'default';
  }, []);
  const [scale, setScale] = useState<SeedScale>('medium');
  const [busy, setBusy] = useState<string | undefined>();
  const [progress, setProgress] = useState('');
  const [confirm, setConfirm] = useState('');
  const total = Object.values(counts ?? {}).reduce((a, b) => a + b, 0);
  const measuring = useSyncExternalStore(measureSubscribe, measureSnapshot).recording;
  const arrival = useSyncExternalStore(arrivalSubscribe, arrivalSnapshot);

  async function run(label: string, action: () => Promise<string>) {
    setBusy(label);
    try {
      toast(await action());
    } catch {
      toast(tDev.load.error);
    } finally {
      setBusy(undefined);
      setProgress('');
    }
  }

  return (
    <Card>
      <div className={styles.form}>
        <p className={styles.muted}>{tDev.intro}</p>
        <SelectField
          label={tDev.load.scale}
          value={scale}
          onChange={(e) => setScale(e.target.value as SeedScale)}
        >
          {SEED_SCALES.map((s) => (
            <option key={s} value={s}>
              {tDev.load[s]}
            </option>
          ))}
        </SelectField>
        <div className={styles.row}>
          <Button
            variant="primary"
            disabled={busy !== undefined}
            data-testid="seed-load"
            onClick={() =>
              void run('load', async () => {
                let shown = 0;
                await applySeed({
                  scale,
                  onProgress: (done, all) => {
                    if (done - shown >= 500 || done === all) {
                      shown = done;
                      setProgress(tDev.load.busy(done, all));
                    }
                  },
                });
                return tDev.load.done(Object.values(await seedCounts()).reduce((a, b) => a + b, 0));
              })
            }
          >
            {busy === 'load' && progress ? progress : tDev.load.button}
          </Button>
          <Button
            disabled={busy !== undefined || total === 0}
            data-testid="seed-remove"
            onClick={() =>
              void run('remove', async () => tDev.remove.done((await removeSeed()).removed))
            }
          >
            {tDev.remove.button}
          </Button>
        </div>
        <p className={styles.muted}>{tDev.remove.hint}</p>
        <div className={styles.row}>
          <Button
            disabled={busy !== undefined}
            data-testid="automation-dry-run"
            onClick={() =>
              void run('dry', async () => {
                const n = await dryRunAll();
                return n > 0 ? tAuto.get().dev.dryRunDone(n) : tAuto.get().dev.dryRunNone;
              })
            }
          >
            {tAuto.get().dev.dryRunAll}
          </Button>
        </div>

        <Switch
          label={tDev.sync.label}
          hint={tDev.sync.hint}
          checked={syncOn === true}
          onChange={(on) => void setSeedSync(on)}
        />

        <SelectField
          label={tDev.supporter.label}
          hint={tDev.supporter.hint}
          value={simulation ?? 'default'}
          data-testid="supporter-simulate"
          onChange={(e) => void setSimulation(e.target.value as Simulation)}
        >
          {SIMULATIONS.map((s) => (
            <option key={s} value={s}>
              {tDev.supporter.options[s]}
            </option>
          ))}
        </SelectField>

        <h3>{tDev.status.title}</h3>
        {state ? (
          <dl className={styles.status} data-testid="seed-status">
            <dt>{tDev.status.version}</dt>
            <dd>{state.version}</dd>
            <dt>{tDev.status.reference}</dt>
            <dd>{state.today}</dd>
            <dt>{tDev.status.scale}</dt>
            <dd>{tDev.load[state.scale === 'xl' ? 'large' : state.scale]}</dd>
            <dt>{tDev.status.entries}</dt>
            <dd>
              {total}
              {counts
                ? ` (${availableManifests()
                    .filter((m) => counts[m.id])
                    .map((m) => `${m.name} ${counts[m.id]}`)
                    .join(', ')})`
                : ''}
            </dd>
          </dl>
        ) : (
          <p className={styles.muted}>{tDev.status.none}</p>
        )}
        <p className={styles.muted}>{tDev.status.demoVault(DEMO_PASSPHRASE)}</p>

        <h3>{tDev.measure.title}</h3>
        <p className={styles.muted}>{tDev.measure.intro}</p>
        <div className={styles.row}>
          <Button disabled={measuring} data-testid="measure-start" onClick={startMeasure}>
            {tDev.measure.start}
          </Button>
          <Button disabled={measuring} data-testid="measure-reload" onClick={reloadAndMeasure}>
            {tDev.measure.reload}
          </Button>
        </div>
        <p className={styles.muted}>{tDev.measure.shortcut}</p>

        <h3>{tDev.arrival.title}</h3>
        <p className={styles.muted}>{tDev.arrival.intro}</p>
        <Segmented<ArrivalFade>
          label={tDev.arrival.fade}
          value={arrival.fade}
          options={ARRIVAL_FADES.map((v) => ({
            value: v,
            label: tDev.arrival.fades[v],
            testId: `arrival-fade-${v}`,
          }))}
          onChange={(fade) => setDevArrival({ fade })}
        />
        <div data-testid="arrival-hold">
          <Switch
            label={tDev.arrival.hold}
            checked={arrival.hold}
            onChange={(hold) => setDevArrival({ hold })}
          />
        </div>

        <RemoteLatencyProbe />

        <DangerZone>
          <h3>{tDev.reset.title}</h3>
          <p className={styles.muted}>{tDev.reset.hint}</p>
          <TextField
            label={tDev.reset.field}
            value={confirm}
            autoComplete="off"
            onChange={(e) => setConfirm(e.target.value)}
          />
          <div className={styles.row}>
            <Button
              variant="danger"
              disabled={confirm !== tDev.reset.phrase}
              onClick={() => void resetEverything()}
            >
              {tDev.reset.button}
            </Button>
          </div>
        </DangerZone>
      </div>
    </Card>
  );
}
