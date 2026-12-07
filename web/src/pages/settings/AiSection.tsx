import { useEffect, useState, type FormEvent } from 'react';
import { clearAiCache } from '@/core/ai/cache';
import {
  addProvider,
  entryFromPreset,
  keyName,
  loadAiConfig,
  moveProvider,
  removeProvider,
  saveAiConfig,
  setProviderKey,
  useAiConfig,
  type AiConfig,
  type ProviderEntry,
} from '@/core/ai/config';
import { localModelOffered } from '@/core/ai/local/availability';
import { useLocalModel } from '@/core/ai/local/state';
import { detectOllama, type OllamaDetection } from '@/core/ai/detectOllama';
import { ownFailureText } from '@/core/ai/failureText';
import { PRESETS, getPreset, type PresetId } from '@/core/ai/providers/presets';
import { coolingDown, clearCooldown } from '@/core/ai/router';
import { testConnection, type ConnectionTest } from '@/core/ai/testConnection';
import {
  resetUsage,
  totalsByProvider,
  totalsOf,
  useUsageRows,
  type UsageRow,
  type UsageTotals,
} from '@/core/ai/usage';
import { numberFormat } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import { now } from '@/core/time/now';
import { t } from '@/strings';
import { tSettingsConnect } from '@/strings.settingsConnect';
import { Badge, Button, Icon, IconButton, SelectField, Switch, TextField } from '@/ui';
import { Card } from '@/ui';
import { Actions, StateBanner, Step } from './ConnectParts';
import { PendingSection } from './SettingsLayout';
import styles from './settings.module.css';

const usd = (n: number) => n.toFixed(4).replace('.', ',');

/** "12,5" / "12.5" → 12.5; empty → undefined; garbage → NaN. */
function parseNumber(text: string): number | undefined {
  const trimmed = text.trim().replace(',', '.');
  return trimmed === '' ? undefined : Number(trimmed);
}
const show = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));

/** Concrete next step when a local Ollama can't be reached (the common first-run problem). */
function ollamaHelp(
  entry: ProviderEntry,
  code: string | undefined,
  localOffered: boolean,
): string | undefined {
  if (entry.kind !== 'ollama' || code !== 'unavailable') return undefined;
  if (!getPlatform().isNative) return t.ai.settings.ollamaHelpWeb(window.location.origin);
  // Only point to "Lokales Modell" when this build can actually download one there.
  return localOffered ? t.ai.settings.ollamaHelpNative : t.ai.settings.ollamaHelpNoLocal;
}

/**
 * Title + body of a failed connection test: the shared texts (`failureText`); for a code without
 * its own text the short label, and for a local Ollama the concrete next step.
 */
function testFailureText(
  entry: ProviderEntry,
  failure: { code: string },
  model: string,
  localOffered: boolean,
): { title: string; body?: string } {
  const s = t.ai.settings;
  const text = ownFailureText(failure.code, { model });
  const help = ollamaHelp(entry, failure.code, localOffered);
  if (text) return { title: text.title, body: help ?? text.body };
  return { title: s.testFailed(s.errors[failure.code] ?? failure.code), body: help };
}

function ProviderCard({
  entry,
  index,
  count,
  stats,
  open,
  onToggleOpen,
  onConfig,
}: {
  entry: ProviderEntry;
  index: number;
  count: number;
  stats: UsageTotals | undefined;
  open: boolean;
  onToggleOpen: () => void;
  onConfig: (next: (current: AiConfig) => AiConfig | Promise<AiConfig>) => Promise<void>;
}) {
  const [draft, setDraft] = useState(entry);
  const [key, setKey] = useState('');
  const [limitReq, setLimitReq] = useState(show(entry.limits.requestsPerDay));
  const [limitCost, setLimitCost] = useState(show(entry.limits.costUsdPerMonth));
  const [priceIn, setPriceIn] = useState(show(entry.price?.inputPerMTok));
  const [priceOut, setPriceOut] = useState(show(entry.price?.outputPerMTok));
  const [saved, setSaved] = useState(false);
  const localOffered = useLocalModel((st) => localModelOffered(st.status));
  useEffect(() => {
    const local = useLocalModel.getState();
    if (entry.kind === 'ollama' && !local.status) void local.refresh();
  }, [entry.kind]);
  const [test, setTest] = useState<ConnectionTest | 'running' | undefined>();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const preset = getPreset(entry.preset);
  const [reach, setReach] = useState<OllamaDetection | undefined>();
  useEffect(() => {
    if (entry.kind !== 'ollama') return;
    let live = true;
    void detectOllama(undefined, 1500, entry.baseUrl || undefined).then((r) => live && setReach(r));
    return () => {
      live = false;
    };
  }, [entry.kind, entry.baseUrl, test]);
  const cooling = coolingDown(entry.id, now());
  const s = t.ai.settings;

  const set = (patch: Partial<ProviderEntry>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setSaved(false);
  };

  function built(): ProviderEntry {
    const requestsPerDay = parseNumber(limitReq);
    const costUsdPerMonth = parseNumber(limitCost);
    const inPrice = parseNumber(priceIn);
    const outPrice = parseNumber(priceOut);
    return {
      ...draft,
      // toggled / key state live in the stored entry, not in this form's draft
      enabled: entry.enabled,
      keySet: entry.keySet,
      limits: {
        requestsPerDay:
          requestsPerDay !== undefined && requestsPerDay >= 0
            ? Math.floor(requestsPerDay)
            : undefined,
        costUsdPerMonth:
          costUsdPerMonth !== undefined && costUsdPerMonth >= 0 ? costUsdPerMonth : undefined,
      },
      price:
        inPrice !== undefined || outPrice !== undefined
          ? {
              inputPerMTok: Math.max(0, inPrice ?? 0) || 0,
              outputPerMTok: Math.max(0, outPrice ?? 0) || 0,
            }
          : undefined,
    };
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const next = built();
    await onConfig(async (config) => {
      let updated = {
        ...config,
        providers: config.providers.map((p) => (p.id === next.id ? next : p)),
      };
      if (key.trim()) updated = await setProviderKey(updated, next.id, key);
      return updated;
    });
    clearCooldown(next.id);
    setKey('');
    setSaved(true);
  }

  async function runTest() {
    setTest('running');
    const stored = (await getPlatform().secrets.get(keyName(entry.id))) ?? '';
    setTest(await testConnection(built(), key.trim() || stored));
  }

  const failure = test && test !== 'running' && !test.ok ? test : undefined;
  /** What is missing and where to fix it – the same words as the chat's error card. */
  const failed = failure ? testFailureText(entry, failure, draft.model, localOffered) : undefined;

  return (
    <li className={styles.provider} data-testid={`provider-${entry.id}`}>
      <div className={styles.providerHead}>
        <span className={styles.providerTitle}>
          {entry.label || preset.label}
          <Badge>{s.tiers[entry.tier]}</Badge>
          {reach ? (
            <Badge tone={reach.found ? undefined : 'accent'}>
              {reach.found ? s.statusRunning : s.statusDown}
            </Badge>
          ) : null}
          {entry.mayTrainOnInputs ? <Badge tone="accent">{s.trainingNotice}</Badge> : null}
        </span>
        <span className={styles.row}>
          <Switch
            label={s.enabled}
            checked={entry.enabled}
            onChange={(enabled) =>
              void onConfig((c) => ({
                ...c,
                providers: c.providers.map((p) => (p.id === entry.id ? { ...p, enabled } : p)),
              }))
            }
          />
          <IconButton
            label={s.moveUp(entry.label || preset.label)}
            disabled={index === 0}
            onClick={() => void onConfig((c) => moveProvider(c, entry.id, -1))}
          >
            <Icon name="chevronUp" size={18} />
          </IconButton>
          <IconButton
            label={s.moveDown(entry.label || preset.label)}
            disabled={index === count - 1}
            onClick={() => void onConfig((c) => moveProvider(c, entry.id, 1))}
          >
            <Icon name="chevronDown" size={18} />
          </IconButton>
        </span>
      </div>

      <p className={styles.muted} data-testid={`stats-${entry.id}`}>
        {stats ? s.stats(stats.requests, stats.errors, stats.fallbacks) : s.stats(0, 0, 0)}
        {stats && stats.requests > 0
          ? ` · ${s.statsTokens(stats.inputTokens, stats.outputTokens)}`
          : ''}
        {stats?.costUsd !== undefined ? ` · ${s.statsCost(usd(stats.costUsd))}` : ''}
      </p>
      {reach?.found && !reach.models.includes(entry.model) ? (
        <p className={styles.muted} role="status">
          {s.statusModelMissing(entry.model)}
        </p>
      ) : null}
      {reach && !reach.found ? (
        <p className={styles.muted} role="status">
          {ollamaHelp(entry, 'unavailable', localOffered)}
          {getPlatform().isNative ? (
            <>
              {' '}
              <Button onClick={() => void getPlatform().app.openUrl('https://ollama.com/download')}>
                {s.ollamaDownload}
              </Button>
            </>
          ) : null}
        </p>
      ) : null}
      {cooling && !(reach && !reach.found) ? (
        <p className={styles.muted} role="status">
          {s.coolingDown(Math.max(1, Math.ceil((cooling.until - now()) / 60_000)))}{' '}
          {s.errors[cooling.code] ?? ''} {ollamaHelp(entry, cooling.code, localOffered) ?? ''}
        </p>
      ) : null}

      <div className={styles.row}>
        <Button onClick={onToggleOpen} aria-expanded={open}>
          {open ? s.collapse : s.edit}
        </Button>
      </div>

      {open ? (
        <form className={styles.form} onSubmit={(e) => void save(e)}>
          <TextField
            label={s.label}
            value={draft.label}
            onChange={(e) => set({ label: e.target.value })}
          />
          {entry.kind !== 'anthropic' ? (
            <TextField
              label={s.baseUrl}
              type="url"
              inputMode="url"
              autoComplete="off"
              value={draft.baseUrl}
              onChange={(e) => set({ baseUrl: e.target.value })}
            />
          ) : null}
          <TextField
            label={s.model}
            autoComplete="off"
            value={draft.model}
            onChange={(e) => set({ model: e.target.value })}
          />
          {entry.kind !== 'ollama' ? (
            <TextField
              label={s.apiKey}
              hint={
                (entry.keySet ? `${s.apiKeySet}. ` : '') +
                (draft.keyRequired ? '' : `${s.apiKeyOptional} `) +
                s.keyStorage
              }
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                setSaved(false);
              }}
            />
          ) : null}
          {preset.keyUrl ? (
            <p className={styles.muted}>
              <a href={preset.keyUrl} target="_blank" rel="noreferrer noopener">
                {s.getKey}
              </a>
            </p>
          ) : null}
          {entry.kind === 'openai-compatible' ? (
            <SelectField
              label={s.toolMode}
              value={draft.toolMode}
              onChange={(e) => set({ toolMode: e.target.value as ProviderEntry['toolMode'] })}
            >
              <option value="native">{s.toolModeNative}</option>
              <option value="json">{s.toolModeJson}</option>
            </SelectField>
          ) : null}
          <details className={styles.form}>
            <summary>{s.advanced}</summary>
            <TextField
              label={s.limitRequests}
              hint={s.limitHint}
              inputMode="numeric"
              value={limitReq}
              onChange={(e) => {
                setLimitReq(e.target.value);
                setSaved(false);
              }}
            />
            {entry.tier !== 'local' ? (
              <>
                <TextField
                  label={s.limitCost}
                  inputMode="decimal"
                  value={limitCost}
                  onChange={(e) => {
                    setLimitCost(e.target.value);
                    setSaved(false);
                  }}
                />
                <TextField
                  label={s.priceIn}
                  hint={s.priceHint}
                  inputMode="decimal"
                  value={priceIn}
                  onChange={(e) => {
                    setPriceIn(e.target.value);
                    setSaved(false);
                  }}
                />
                <TextField
                  label={s.priceOut}
                  inputMode="decimal"
                  value={priceOut}
                  onChange={(e) => {
                    setPriceOut(e.target.value);
                    setSaved(false);
                  }}
                />
              </>
            ) : null}
          </details>
          {!getPlatform().isNative && entry.kind === 'openai-compatible' ? (
            <p className={styles.muted}>{s.browserNote}</p>
          ) : null}
          <div className={styles.row}>
            <Button type="submit" variant="primary">
              {s.save}
            </Button>
            <Button onClick={() => void runTest()} disabled={test === 'running'}>
              {test === 'running' ? s.testing : s.test}
            </Button>
            {saved ? <span role="status">{s.saved}</span> : null}
          </div>
          {test && test !== 'running' ? (
            <div
              role="status"
              data-testid={`test-${entry.id}`}
              className={failure ? styles.error : undefined}
            >
              {test.ok ? (
                test.unreported ? (
                  s.testOkDetail(test.ms, test.model)
                ) : (
                  s.testOkDetail(
                    test.ms,
                    test.model,
                    numberFormat().format(test.inputTokens),
                    numberFormat().format(test.outputTokens),
                  )
                )
              ) : (
                <>
                  <p>
                    <strong>{failed!.title}</strong>
                    {failed!.body ? ` ${failed!.body}` : ''}
                  </p>
                  {test.detail && test.detail !== test.code ? (
                    <details className={styles.testDetails}>
                      <summary>{s.testDetails}</summary>
                      <p>
                        {test.status !== undefined ? `HTTP ${test.status} · ` : ''}
                        {test.detail}
                        {test.requestId ? ` · ${test.requestId}` : ''}
                      </p>
                    </details>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
          <div className={styles.row}>
            {confirmRemove ? (
              <Button
                variant="danger"
                onClick={() => void onConfig((c) => removeProvider(c, entry.id))}
              >
                {s.confirmRemove}
              </Button>
            ) : (
              <Button variant="danger" onClick={() => setConfirmRemove(true)}>
                {s.remove}
              </Button>
            )}
          </div>
        </form>
      ) : null}
    </li>
  );
}

function UsageBlock({ rows }: { rows: UsageRow[] }) {
  const [cleared, setCleared] = useState(false);
  const usageHint = tSettingsConnect.use().ai.stepUsageHint;
  const usage = totalsOf(rows);
  const empty = usage.requests === 0 && usage.cacheHits === 0 && usage.errors === 0;
  return (
    <Step title={t.ai.settings.usageTitle} hint={usageHint}>
      {empty ? (
        <p className={styles.muted}>{t.ai.settings.usageEmpty}</p>
      ) : (
        <ul data-testid="ai-usage" className={styles.muted}>
          <li>{t.ai.settings.usageRequests(usage.requests)}</li>
          <li>{t.ai.settings.usageCacheHits(usage.cacheHits)}</li>
          <li>{t.ai.settings.usageTokens(usage.inputTokens, usage.outputTokens)}</li>
          {usage.costUsd !== undefined ? (
            <li>{t.ai.settings.usageCost(usd(usage.costUsd))}</li>
          ) : null}
        </ul>
      )}
      <Actions>
        <Button onClick={() => void resetUsage()} disabled={empty}>
          {t.ai.settings.usageReset}
        </Button>
        <Button
          onClick={async () => {
            await clearAiCache();
            setCleared(true);
          }}
        >
          {t.ai.settings.clearCache}
        </Button>
        {cleared ? <span role="status">{t.ai.settings.cacheCleared}</span> : null}
      </Actions>
    </Step>
  );
}

export function AiSection() {
  const config = useAiConfig();
  const rows = useUsageRows();
  const [openId, setOpenId] = useState<string | undefined>();
  const s = t.ai.settings;
  const c = tSettingsConnect.use().ai;

  // The tab waits for the stored config and counts (`TabBody`): read after it was shown, the usage block pushed the
  // sections below down (layout shift up to 0.05 on Einstellungen → KI).
  if (!config || !rows)
    return (
      <Card>
        <PendingSection />
      </Card>
    );
  const stats = totalsByProvider(rows);
  const active = config.providers.filter((p) => p.enabled).length;

  // Always start from the stored config (not the last render): quick successive changes must not
  // overwrite each other.
  async function apply(next: (current: AiConfig) => AiConfig | Promise<AiConfig>) {
    await saveAiConfig(await next(await loadAiConfig()));
  }

  async function add(id: PresetId) {
    let addedId = '';
    await apply((c) => {
      const entry = entryFromPreset(id, c.providers);
      addedId = entry.id;
      return addProvider(c, entry);
    });
    setOpenId(addedId);
  }

  return (
    <Card>
      <div className={styles.form}>
        <StateBanner
          icon="sparkles"
          tone={active > 0 ? 'ok' : 'neutral'}
          title={active > 0 ? c.on(active, config.providers.length) : c.off}
          line={active > 0 ? s.intro : c.offLine}
          testId="ai-state"
        />
        <p className={styles.muted}>{s.privacy}</p>
        <Step title={s.providers} hint={c.stepProvidersHint}>
          {config.providers.length === 0 ? <p className={styles.muted}>{s.noProviders}</p> : null}
          <ul className={styles.providerList} aria-label={s.providers}>
            {config.providers.map((p, i) => (
              <ProviderCard
                key={p.id}
                entry={p}
                index={i}
                count={config.providers.length}
                stats={stats.get(p.id)}
                open={openId === p.id}
                onToggleOpen={() => setOpenId(openId === p.id ? undefined : p.id)}
                onConfig={apply}
              />
            ))}
          </ul>
          <SelectField
            label={s.addProvider}
            value=""
            onChange={(e) => {
              if (e.target.value) void add(e.target.value as PresetId);
            }}
          >
            <option value="">{s.addPlaceholder}</option>
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>
        </Step>
        <UsageBlock rows={rows} />
      </div>
    </Card>
  );
}
