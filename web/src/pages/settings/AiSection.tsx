import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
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
import { OLLAMA_DOWNLOAD_URL, ollamaHelp } from '@/core/ai/ollamaSetup';
import { ownFailureText } from '@/core/ai/failureText';
import { PRESETS, getPreset, type Preset, type PresetId } from '@/core/ai/providers/presets';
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
import { Badge, Button, Icon, IconButton, PickTiles, Switch, TextField, type IconName } from '@/ui';
import { Card } from '@/ui';
import { Actions, PathTiles, StateBanner, Step, type PathTile } from './ConnectParts';
import { RankPlate, ServiceTile, ServiceTiles, TileNote, type TileTone } from './ServiceTiles';
import { PendingSection } from './SettingsLayout';
import styles from './settings.module.css';

const usd = (n: number) => n.toFixed(4).replace('.', ',');

/** "12,5" / "12.5" → 12.5; empty → undefined; garbage → NaN. */
function parseNumber(text: string): number | undefined {
  const trimmed = text.trim().replace(',', '.');
  return trimmed === '' ? undefined : Number(trimmed);
}
const show = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));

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

/** One line per preset in the "Anbieter hinzufügen" tiles: where it runs, what it costs, whether it needs a key. */
function presetLine(p: Preset, c: ReturnType<typeof tSettingsConnect.use>['ai']): string {
  if (p.id === 'custom') return c.lineCustom;
  if (p.tier === 'local') return c.lineLocal;
  return p.tier === 'free' ? c.lineFree : c.linePaid;
}

/** The tile's state word: the first thing that stops the provider from answering, else "Bereit". */
function providerState(
  entry: ProviderEntry,
  c: ReturnType<typeof tSettingsConnect.use>['ai'],
  down: boolean,
  paused: boolean,
  modelMissing: boolean,
  refused = false,
): { word: string; tone: TileTone; icon?: IconName } {
  if (!entry.enabled) return { word: c.stateOff, tone: 'neutral' };
  if (down)
    return {
      word: refused ? (t.ai.settings.errors.blocked ?? '') : t.ai.settings.statusDown,
      tone: 'attention',
    };
  if (paused) return { word: c.statePaused, tone: 'attention', icon: 'pause' };
  if (entry.kind !== 'ollama' && entry.keyRequired && !entry.keySet)
    return { word: c.stateNoKey, tone: 'attention' };
  if (modelMissing) return { word: c.stateModelMissing, tone: 'attention' };
  return { word: c.stateReady, tone: 'ok' };
}

function ProviderTile({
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
  const c = tSettingsConnect.use().ai;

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

  const name = entry.label || preset.label;
  const down = reach !== undefined && !reach.found;
  const refused = reach !== undefined && !reach.found && reach.refused === true;
  const modelMissing = reach?.found === true && !reach.models.includes(entry.model);
  const state = providerState(entry, c, down, cooling !== undefined, modelMissing, refused);
  const used = stats !== undefined && stats.requests + stats.errors + stats.fallbacks > 0;

  return (
    <ServiceTile
      testId={`provider-${entry.id}`}
      lead={<RankPlate n={index + 1} label={c.rank(index + 1)} />}
      title={name}
      badge={<Badge>{s.tiers[entry.tier]}</Badge>}
      state={state.word}
      tone={state.tone}
      stateIcon={state.icon}
      open={open}
      onToggle={onToggleOpen}
      buttonLabel={open ? s.collapse : s.edit}
      notes={
        <>
          {used ? (
            <p className={styles.muted} data-testid={`stats-${entry.id}`}>
              {s.stats(stats.requests, stats.errors, stats.fallbacks)}
              {stats.requests > 0
                ? ` · ${s.statsTokens(stats.inputTokens, stats.outputTokens)}`
                : ''}
              {stats.costUsd !== undefined ? ` · ${s.statsCost(usd(stats.costUsd))}` : ''}
            </p>
          ) : null}
          {entry.mayTrainOnInputs ? <TileNote>{s.trainingNotice}</TileNote> : null}
          {modelMissing ? <TileNote>{s.statusModelMissing(entry.model)}</TileNote> : null}
          {down ? (
            <TileNote>
              {refused ? s.blockedNote : ollamaHelp(entry, 'unavailable', localOffered)}
            </TileNote>
          ) : null}
          {cooling && !down ? (
            <TileNote>
              {s.coolingDown(Math.max(1, Math.ceil((cooling.until - now()) / 60_000)))}{' '}
              {s.errors[cooling.code] ?? ''} {ollamaHelp(entry, cooling.code, localOffered) ?? ''}
            </TileNote>
          ) : null}
        </>
      }
    >
      <div className={styles.form}>
        <div className={styles.row} role="group" aria-label={c.order}>
          <Switch
            label={s.enabled}
            checked={entry.enabled}
            onChange={(enabled) =>
              void onConfig((cfg) => ({
                ...cfg,
                providers: cfg.providers.map((p) => (p.id === entry.id ? { ...p, enabled } : p)),
              }))
            }
          />
          <IconButton
            label={s.moveUp(name)}
            disabled={index === 0}
            onClick={() => void onConfig((cfg) => moveProvider(cfg, entry.id, -1))}
          >
            <Icon name="chevronUp" size={18} />
          </IconButton>
          <IconButton
            label={s.moveDown(name)}
            disabled={index === count - 1}
            onClick={() => void onConfig((cfg) => moveProvider(cfg, entry.id, 1))}
          >
            <Icon name="chevronDown" size={18} />
          </IconButton>
        </div>
        {down && getPlatform().isNative ? (
          <Actions>
            <Button onClick={() => void getPlatform().app.openUrl(OLLAMA_DOWNLOAD_URL)}>
              {s.ollamaDownload}
            </Button>
          </Actions>
        ) : null}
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
            <div className={styles.form}>
              <span className={styles.legend}>{s.toolMode}</span>
              <PickTiles
                label={s.toolMode}
                value={draft.toolMode}
                onChange={(toolMode) => set({ toolMode })}
                options={[
                  { value: 'native', label: s.toolModeNative },
                  { value: 'json', label: s.toolModeJson },
                ]}
              />
            </div>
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
            {/* Mounted before the message: a status that appears together with it is not read. */}
            <span role="status">{saved ? s.saved : null}</span>
          </div>
          <div role="status">
            {test && test !== 'running' ? (
              <div data-testid={`test-${entry.id}`} className={failure ? styles.error : undefined}>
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
          </div>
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
      </div>
    </ServiceTile>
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
        <span role="status">{cleared ? t.ai.settings.cacheCleared : null}</span>
      </Actions>
    </Step>
  );
}

export function AiSection() {
  const config = useAiConfig();
  const rows = useUsageRows();
  const [openId, setOpenId] = useState<string | undefined>();
  /** "Anbieter hinzufügen" open; undefined = open exactly while no provider is set up. */
  const [adding, setAdding] = useState<boolean | undefined>();
  const [pick, setPick] = useState<PresetId | undefined>();
  const s = t.ai.settings;
  const c = tSettingsConnect.use().ai;
  const navigate = useNavigate();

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
  const showAdd = adding ?? config.providers.length === 0;
  const presetTiles: PathTile<PresetId>[] = PRESETS.map((p) => ({
    value: p.id,
    title: p.label,
    line: presetLine(p, c),
    badge: p.mayTrainOnInputs ? c.trainingBadge : undefined,
  }));

  // Always start from the stored config (not the last render): quick successive changes must not
  // overwrite each other.
  async function apply(next: (current: AiConfig) => AiConfig | Promise<AiConfig>) {
    await saveAiConfig(await next(await loadAiConfig()));
  }

  async function add(id: PresetId) {
    let addedId = '';
    await apply((cfg) => {
      const entry = entryFromPreset(id, cfg.providers);
      addedId = entry.id;
      return addProvider(cfg, entry);
    });
    setOpenId(addedId);
    setAdding(false);
    setPick(undefined);
  }

  return (
    <Card>
      <div className={styles.form}>
        <StateBanner
          icon="sparkles"
          tone={active > 0 ? 'ok' : 'neutral'}
          title={active > 0 ? c.on(active, config.providers.length) : c.off}
          line={active > 0 ? undefined : c.offLine}
          testId="ai-state"
        />
        <Step title={c.stepProviders} hint={c.stepProvidersHint} help={s.intro}>
          {config.providers.length > 0 ? (
            <ServiceTiles label={c.stepProviders}>
              {config.providers.map((p, i) => (
                <ProviderTile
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
            </ServiceTiles>
          ) : null}
          <Actions>
            <Button aria-expanded={showAdd} onClick={() => setAdding(!showAdd)}>
              {s.addProvider}
            </Button>
          </Actions>
          {showAdd ? (
            <div className={styles.form}>
              <PathTiles
                legend={c.addLegend}
                value={pick}
                onChange={setPick}
                tiles={presetTiles}
                testId="ai-presets"
              />
              <Actions>
                <Button variant="primary" disabled={!pick} onClick={() => pick && void add(pick)}>
                  {t.actions.add}
                </Button>
              </Actions>
            </div>
          ) : null}
          <p className={styles.muted}>
            <Icon name="lock" size={16} /> {s.privacy}
          </p>
        </Step>
        {/* Models and playground one click away from the providers, not only via „Lokales Modell“ or the chat's head. */}
        <Step title={c.stepTry} hint={c.stepTryHint}>
          <Actions>
            <Button onClick={() => void navigate('/models')} data-testid="ai-open-models">
              <Icon name="cpu" size={18} />
              {c.openModels}
            </Button>
            <Button
              onClick={() => void navigate('/chat/playground')}
              data-testid="ai-open-playground"
            >
              <Icon name="play" size={18} />
              {c.openPlayground}
            </Button>
          </Actions>
        </Step>
        <UsageBlock rows={rows} />
      </div>
    </Card>
  );
}
