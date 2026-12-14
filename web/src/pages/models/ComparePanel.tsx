import { useEffect, useRef, useState } from 'react';
import { estimatedSpeed, type DeviceFacts, type Fit } from '@/core/ai/local/fit';
import { numberFormat } from '@/core/i18n/format';
import { tAi } from '@/strings.ai';
import { Button, Card, Icon, TextArea } from '@/ui';
import { runTrial, type CompareItem, type TrialDeps, type TrialState } from './compare';
import { gbNumber, gib } from './format';
import styles from './ModelsHub.module.css';

export interface ComparePanelProps {
  items: readonly CompareItem[];
  facts: DeviceFacts | undefined;
  fitOf: (model: Extract<CompareItem, { kind: 'builtin' }>['model']) => Fit;
  /** Measured tokens per second by file. */
  measured: Record<string, number> | undefined;
  /** No trial question at all (the built-in model is missing in this app): facts only. */
  readOnly: boolean;
  onBack: () => void;
  deps?: TrialDeps;
}

const oneDecimal = () => numberFormat({ maximumFractionDigits: 1 });

/** The chosen models in columns: the same rows for each, then one trial question for all. */
export function ComparePanel({
  items,
  facts,
  fitOf,
  measured,
  readOnly,
  onBack,
  deps,
}: ComparePanelProps) {
  const m = tAi.models;
  const c = m.compare;
  const tr = c.trial;
  const [question, setQuestion] = useState<string>(tr.question);
  const [states, setStates] = useState<Record<string, TrialState>>({});
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | undefined>(undefined);

  // Leaving the page stops the run: the model that answers now ends, the rest never start.
  useEffect(() => () => abort.current?.abort(), []);

  const askable = items.filter(
    (x) => x.kind === 'ollama' || (!readOnly && (x.kind === 'own' || x.installed)),
  );

  async function ask() {
    const text = question.trim();
    if (!text || running) return;
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    try {
      await runTrial(
        readOnly ? items.filter((x) => x.kind === 'ollama') : items,
        text,
        tr.system,
        controller.signal,
        (key, state) => setStates((prev) => ({ ...prev, [key]: state })),
        deps,
      );
    } finally {
      if (abort.current === controller) abort.current = undefined;
      setRunning(false);
    }
  }

  const rowsOf = (item: CompareItem): { label: string; value: string }[] => {
    const r = c.rows;
    if (item.kind === 'ollama')
      return [
        { label: r.size, value: c.unknown },
        { label: r.ram, value: c.unknown },
        { label: r.speed, value: c.unknown },
        { label: r.strength, value: c.ollamaStrength },
      ];
    if (item.kind === 'own') {
      const tps = measured?.[item.model.file];
      return [
        { label: r.size, value: m.card.size(gib(item.model.bytes)) },
        { label: r.ram, value: c.unknown },
        { label: r.speed, value: tps ? c.speedMeasured(oneDecimal().format(tps)) : c.unknown },
        { label: r.german, value: c.notEstimated },
        { label: r.strength, value: c.ownStrength },
      ];
    }
    const model = item.model;
    const tps = measured?.[model.file];
    const est = facts ? estimatedSpeed(model, facts) : undefined;
    const fit = fitOf(model);
    return [
      { label: r.size, value: m.card.size(gib(model.bytes)) },
      { label: r.ram, value: c.about(gbNumber(model.ramGb)) },
      {
        label: r.speed,
        value: tps
          ? c.speedMeasured(oneDecimal().format(tps))
          : est
            ? c.speedEstimated(m.card.speed[est] ?? est)
            : c.unknown,
      },
      { label: r.german, value: m.german[model.german] ?? model.german },
      { label: r.fit, value: fit === 'unknown' ? c.unknown : m.fit[fit] },
      { label: r.strength, value: m.strength[model.id] ?? c.unknown },
    ];
  };

  const answer = (item: CompareItem) => {
    const s: TrialState | undefined =
      states[item.key] ??
      (item.kind !== 'ollama' && (readOnly || (item.kind === 'builtin' && !item.installed))
        ? { state: 'skipped' }
        : undefined);
    if (!s) return null;
    if (s.state === 'skipped') return <p className={styles.muted}>{tr.notInstalled}</p>;
    if (s.state === 'waiting') return <p className={styles.muted}>{tr.waiting}</p>;
    if (s.state === 'failed')
      return (
        <p className={styles.error} role="alert">
          {tr.failed}
        </p>
      );
    if (s.state === 'cancelled') return <p className={styles.muted}>{tr.cancelled}</p>;
    if (s.state === 'running')
      return (
        <div className={styles.answer}>
          <p className={styles.muted}>{tr.running}</p>
          {s.text ? <p className={styles.answerText}>{s.text}</p> : null}
        </div>
      );
    const seconds = oneDecimal().format(s.ms / 1000);
    return (
      <div className={styles.answer} data-testid={`models-compare-answer-${item.key}`}>
        <p className={styles.answerText}>{s.text}</p>
        <p className={styles.muted}>
          {tr.took(seconds)}
          {s.tokensPerSecond ? ` · ${tr.speed(oneDecimal().format(s.tokensPerSecond))}` : ''}
        </p>
      </div>
    );
  };

  return (
    <section
      className={styles.section}
      aria-labelledby="models-compare"
      data-testid="models-compare"
    >
      <Button
        variant="ghost"
        className={styles.backButton}
        onClick={onBack}
        data-testid="models-compare-back"
      >
        <Icon name="chevronLeft" size={18} />
        {c.back}
      </Button>
      <h2 id="models-compare">{c.title}</h2>

      <Card className={styles.section} data-testid="models-trial">
        <h3 className={styles.cardTitle}>{tr.title}</h3>
        {askable.length === 0 ? (
          <p className={styles.muted}>{tr.none}</p>
        ) : (
          <>
            <p className={styles.muted}>{tr.intro}</p>
            <TextArea
              label={tr.label}
              value={question}
              onChange={(e) => setQuestion(e.currentTarget.value)}
              rows={2}
              disabled={running}
              data-testid="models-trial-question"
            />
            <div className={styles.actions}>
              {running ? (
                <Button onClick={() => abort.current?.abort()} data-testid="models-trial-stop">
                  {tr.stop}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => void ask()}
                  disabled={!question.trim()}
                  data-testid="models-trial-ask"
                >
                  {tr.ask}
                </Button>
              )}
            </div>
          </>
        )}
      </Card>

      <ul className={styles.compareGrid}>
        {items.map((item) => (
          <Card
            as="li"
            key={item.key}
            className={styles.card}
            data-testid={`models-compare-${item.key}`}
          >
            <h3 className={styles.cardTitle}>
              {item.kind === 'ollama' ? (
                <span className={styles.mono}>{item.model}</span>
              ) : (
                item.model.label
              )}
            </h3>
            {item.kind === 'ollama' ? <p className={styles.muted}>{c.ollama}</p> : null}
            {item.kind === 'own' ? <p className={styles.muted}>{m.own.badge}</p> : null}
            <dl className={styles.compareFacts}>
              {rowsOf(item).map((f) => (
                <div key={f.label}>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
            {answer(item)}
          </Card>
        ))}
      </ul>
    </section>
  );
}
