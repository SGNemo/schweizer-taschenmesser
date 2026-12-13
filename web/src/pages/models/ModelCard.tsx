import { useState } from 'react';
import { isVerifiable, modelCardUrl, type CatalogueModel } from '@/core/ai/local/catalogue';
import { estimatedSpeed, type DeviceFacts, type Fit } from '@/core/ai/local/fit';
import { numberFormat } from '@/core/i18n/format';
import { tAi } from '@/strings.ai';
import { Badge, Button, Card, Checkbox, Dialog, Icon, Progress, type IconName } from '@/ui';
import { gbNumber, gib } from './format';
import styles from './ModelsHub.module.css';

export type CardState = 'none' | 'downloading' | 'paused' | 'installed';

const FIT_LOOK: Record<
  Exclude<Fit, 'unknown'> | 'recommended',
  { tone: 'accent' | 'success' | 'warning' | 'danger'; icon: IconName }
> = {
  recommended: { tone: 'accent', icon: 'star' },
  good: { tone: 'success', icon: 'check' },
  tight: { tone: 'warning', icon: 'alert' },
  tooBig: { tone: 'danger', icon: 'close' },
};

/** The fit as a badge: always text and icon, never colour alone; nothing for `unknown`. */
function FitBadge({ fit, recommended }: { fit: Fit; recommended: boolean }) {
  const f = tAi.models.fit;
  if (fit === 'unknown' && !recommended) return null;
  const key = recommended ? 'recommended' : (fit as Exclude<Fit, 'unknown'>);
  const look = FIT_LOOK[key];
  return (
    <Badge tone={look.tone}>
      <span className={styles.badge}>
        <Icon name={look.icon} size={14} />
        {f[key]}
      </span>
    </Badge>
  );
}

export interface ModelCardProps {
  model: CatalogueModel;
  fit: Fit;
  recommended: boolean;
  facts: DeviceFacts | undefined;
  /** Measured tokens per second on this device. */
  measured?: number;
  /** No actions at all (the built-in model is missing in this app). */
  readOnly: boolean;
  state: CardState;
  active: boolean;
  useLabel: string;
  progress?: { done: number; total: number };
  /** Bytes of the paused part. */
  partBytes?: number;
  /** Label of another model that is downloading right now. */
  busyOther?: string;
  /** Another load/unload/download runs: the buttons wait. */
  locked: boolean;
  errorText?: string;
  onDownload: () => void;
  onPause: () => void;
  onResume: () => void;
  onDiscard: () => void;
  onUse: () => void;
  onRemove: () => void;
  /** "Vergleichen": ticked when chosen; `disabled` once the comparison is full. */
  compare?: { checked: boolean; disabled: boolean; onChange: (on: boolean) => void };
}

export function ModelCard(p: ModelCardProps) {
  const m = tAi.models;
  const c = m.card;
  const l = tAi.local;
  const { model } = p;
  const [confirm, setConfirm] = useState<'remove' | 'discard'>();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const ram = p.facts?.ramBytes;
  const speed = p.measured
    ? c.speedMeasured(numberFormat({ maximumFractionDigits: 1 }).format(p.measured))
    : (() => {
        const est = p.facts ? estimatedSpeed(model, p.facts) : undefined;
        return est ? c.speedEstimated(c.speed[est] ?? est) : undefined;
      })();
  const fitHint =
    ram === undefined
      ? undefined
      : p.fit === 'tight'
        ? m.fit.tightHint(gbNumber(model.ramGb), gbNumber(ram / 1024 ** 3))
        : p.fit === 'tooBig'
          ? m.fit.tooBigHint(gbNumber(model.ramGb), gbNumber(ram / 1024 ** 3))
          : undefined;
  const verifiable = isVerifiable(model);
  const percent =
    p.partBytes !== undefined
      ? numberFormat({ maximumFractionDigits: 0 }).format(
          Math.min(99, (p.partBytes / model.bytes) * 100),
        )
      : '0';

  return (
    <Card as="li" className={styles.card} data-testid={`models-card-${model.id}`}>
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>{model.label}</h3>
        <FitBadge fit={p.fit} recommended={p.recommended} />
        {p.active ? (
          <Badge tone="info">
            <span className={styles.badge}>
              <Icon name="check" size={14} />
              {c.active}
            </span>
          </Badge>
        ) : p.state === 'installed' ? (
          <Badge>{c.installed}</Badge>
        ) : null}
      </div>
      {m.strength[model.id] ? <p className={styles.strength}>{m.strength[model.id]}</p> : null}
      <ul className={styles.meta}>
        <li>
          {c.size(gib(model.bytes))} · {c.ram(gbNumber(model.ramGb))}
        </li>
        <li>{m.germanLabel(m.german[model.german] ?? model.german)}</li>
        {speed ? <li>{speed}</li> : null}
        {fitHint ? <li>{fitHint}</li> : null}
      </ul>
      <details className={styles.details} onToggle={(e) => setDetailsOpen(e.currentTarget.open)}>
        <summary aria-expanded={detailsOpen}>
          {c.details}
          <Icon name="chevronDown" size={16} />
        </summary>
        <p>
          <a href={model.license.url} target="_blank" rel="noreferrer">
            {l.license(model.license.name)}
          </a>
        </p>
        <p>
          <a href={modelCardUrl(model)} target="_blank" rel="noreferrer">
            {l.modelCard}
          </a>
        </p>
        <p>
          {l.source}
          {' · '}
          huggingface.co/{model.repo} · {model.file}
        </p>
      </details>

      {p.compare ? (
        <Checkbox
          tone="neutral"
          label={m.compare.pick}
          checked={p.compare.checked}
          disabled={p.compare.disabled}
          onChange={(e) => p.compare?.onChange(e.currentTarget.checked)}
          data-testid={`models-compare-pick-${model.id}`}
        />
      ) : null}

      {p.errorText ? (
        <p className={styles.error} role="alert" data-testid="models-card-error">
          {p.errorText}
        </p>
      ) : null}

      {p.readOnly ? null : p.state === 'downloading' && p.progress ? (
        // No live region: a status around a changing number reads every step aloud. The progress
        // bar carries the value for whoever asks for it.
        <div className={styles.state}>
          <Progress
            value={p.progress.done}
            max={p.progress.total}
            label={model.label}
            valueText={c.downloading(gib(p.progress.done), gib(p.progress.total))}
          />
          <span>{c.downloading(gib(p.progress.done), gib(p.progress.total))}</span>
          <div className={styles.actions}>
            <Button onClick={p.onPause} data-testid="models-pause">
              {m.actions.pause}
            </Button>
          </div>
        </div>
      ) : p.state === 'paused' ? (
        <div className={styles.state}>
          <span>{c.paused(percent)}</span>
          {p.busyOther ? <span className={styles.muted}>{m.busyOther(p.busyOther)}</span> : null}
          <div className={styles.actions}>
            <Button
              onClick={p.onResume}
              disabled={p.locked || !verifiable}
              data-testid="models-resume"
            >
              {m.actions.resume}
            </Button>
            <Button variant="ghost" onClick={() => setConfirm('discard')} disabled={p.locked}>
              {m.actions.discard}
            </Button>
          </div>
        </div>
      ) : p.state === 'installed' ? (
        <div className={styles.actions}>
          {p.active ? null : (
            <Button onClick={p.onUse} disabled={p.locked} data-testid={`models-use-${model.id}`}>
              {p.useLabel}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setConfirm('remove')} disabled={p.locked}>
            {m.actions.remove}
          </Button>
        </div>
      ) : (
        <div className={styles.state}>
          {!verifiable ? <span className={styles.muted}>{l.noChecksum}</span> : null}
          {verifiable && p.busyOther ? (
            <span className={styles.muted}>{m.busyOther(p.busyOther)}</span>
          ) : null}
          <div className={styles.actions}>
            <Button
              onClick={p.onDownload}
              disabled={!verifiable || p.locked}
              data-testid={`models-download-${model.id}`}
            >
              {m.actions.download}
            </Button>
          </div>
        </div>
      )}

      {confirm === 'remove' ? (
        <Dialog
          open
          onClose={() => setConfirm(undefined)}
          title={m.removeConfirm.title(model.label)}
          footer={
            <>
              <Button onClick={() => setConfirm(undefined)} data-autofocus>
                {m.removeConfirm.keep}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirm(undefined);
                  p.onRemove();
                }}
                data-testid="models-remove-confirm"
              >
                {m.removeConfirm.confirm}
              </Button>
            </>
          }
        >
          <p>{m.removeConfirm.body(gib(model.bytes))}</p>
        </Dialog>
      ) : null}
      {confirm === 'discard' ? (
        <Dialog
          open
          onClose={() => setConfirm(undefined)}
          title={m.discardConfirm.title}
          footer={
            <>
              <Button onClick={() => setConfirm(undefined)} data-autofocus>
                {m.discardConfirm.keep}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirm(undefined);
                  p.onDiscard();
                }}
              >
                {m.discardConfirm.confirm}
              </Button>
            </>
          }
        >
          <p>{m.discardConfirm.body}</p>
        </Dialog>
      ) : null}
    </Card>
  );
}
