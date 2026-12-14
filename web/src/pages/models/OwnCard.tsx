import { useState } from 'react';
import { TEMPLATES, type TemplateId } from '@/core/ai/local/catalogue';
import type { OwnModel } from '@/core/ai/local/own';
import { numberFormat } from '@/core/i18n/format';
import { tAi } from '@/strings.ai';
import { Badge, Button, Card, Checkbox, Dialog, Icon, SelectField } from '@/ui';
import { gib } from './format';
import styles from './ModelsHub.module.css';

export interface OwnCardProps {
  model: OwnModel;
  /** Measured tokens per second on this device. */
  measured?: number;
  active: boolean;
  /** "In diesem Chat nutzen"; missing where an own file cannot be used (not for one chat). */
  useLabel?: string;
  /** Another load/unload/download runs: the buttons wait. */
  locked: boolean;
  errorText?: string;
  onTemplate: (template: TemplateId) => void;
  onUse: () => void;
  onRemove: () => void;
  /** Only once a template is chosen: without one the file cannot answer. */
  compare?: { checked: boolean; disabled: boolean; onChange: (on: boolean) => void };
}

const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];

/**
 * An own GGUF file on the "Installiert" tab: no fit, no German estimate, no licence (Nemo does not
 * know them), but the template it is read with. For the chat only.
 */
export function OwnCard(p: OwnCardProps) {
  const m = tAi.models;
  const o = m.own;
  const { model } = p;
  const [confirm, setConfirm] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const ready = model.template !== undefined;

  return (
    <Card as="li" className={styles.card} data-testid={`models-own-${model.file}`}>
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>{model.label}</h3>
        <Badge>{o.badge}</Badge>
        {p.active ? (
          <Badge tone="info">
            <span className={styles.badge}>
              <Icon name="check" size={14} />
              {m.card.active}
            </span>
          </Badge>
        ) : null}
      </div>
      <ul className={styles.meta}>
        <li>{m.card.size(gib(model.bytes))}</li>
        <li>{o.chatOnly}</li>
        <li>{o.german}</li>
        {p.measured ? (
          <li>
            {m.card.speedMeasured(numberFormat({ maximumFractionDigits: 1 }).format(p.measured))}
          </li>
        ) : null}
      </ul>

      <SelectField
        label={o.template}
        value={model.template ?? ''}
        hint={ready ? undefined : o.templateHint}
        disabled={p.locked}
        onChange={(e) => {
          const v = e.currentTarget.value;
          if (v && Object.prototype.hasOwnProperty.call(TEMPLATES, v))
            p.onTemplate(v as TemplateId);
        }}
        data-testid={`models-own-template-${model.file}`}
      >
        {ready ? null : <option value="">{o.templateNone}</option>}
        {TEMPLATE_IDS.map((id) => (
          <option key={id} value={id}>
            {o.templates[id] ?? id}
          </option>
        ))}
      </SelectField>
      {ready ? null : (
        <p className={styles.muted} role="status">
          {o.templateNeeded}
        </p>
      )}

      <details className={styles.details} onToggle={(e) => setDetailsOpen(e.currentTarget.open)}>
        <summary aria-expanded={detailsOpen}>
          {m.card.details}
          <Icon name="chevronDown" size={16} />
        </summary>
        <p>{o.file(model.file)}</p>
        {model.sha256 ? <p className={styles.hash}>{o.checksum(model.sha256)}</p> : null}
      </details>

      {p.compare && ready ? (
        <Checkbox
          tone="neutral"
          label={m.compare.pick}
          checked={p.compare.checked}
          disabled={p.compare.disabled}
          onChange={(e) => p.compare?.onChange(e.currentTarget.checked)}
          data-testid={`models-compare-pick-${model.file}`}
        />
      ) : null}

      {p.errorText ? (
        <p className={styles.error} role="alert">
          {p.errorText}
        </p>
      ) : null}

      <div className={styles.actions}>
        {p.useLabel && ready && !p.active ? (
          <Button onClick={p.onUse} disabled={p.locked} data-testid={`models-use-${model.file}`}>
            {p.useLabel}
          </Button>
        ) : null}
        <Button variant="ghost" onClick={() => setConfirm(true)} disabled={p.locked}>
          {m.actions.remove}
        </Button>
      </div>

      {confirm ? (
        <Dialog
          open
          onClose={() => setConfirm(false)}
          title={m.removeConfirm.title(model.label)}
          footer={
            <>
              <Button onClick={() => setConfirm(false)} data-autofocus>
                {m.removeConfirm.keep}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirm(false);
                  p.onRemove();
                }}
                data-testid="models-remove-confirm"
              >
                {m.removeConfirm.confirm}
              </Button>
            </>
          }
        >
          <p>{o.removeBody(gib(model.bytes))}</p>
        </Dialog>
      ) : null}
    </Card>
  );
}
