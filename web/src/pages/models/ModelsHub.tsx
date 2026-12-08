import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useAiConfig } from '@/core/ai/config';
import { localModelGap } from '@/core/ai/local/availability';
import {
  findModelByFile,
  isVerifiable,
  LOCAL_MODELS,
  type CatalogueModel,
} from '@/core/ai/local/catalogue';
import { readDeviceFacts } from '@/core/ai/local/device';
import { deviceFit, recommendedModel, type DeviceFacts, type Fit } from '@/core/ai/local/fit';
import { useLocalPrefs, writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { ollamaEntryOf, setEntryModel } from '@/core/ai/ollamaSetup';
import { getPlatform } from '@/core/platform';
import { BUILD_CHANNEL } from '@/core/update/buildInfo';
import { STABLE_RELEASE_PAGE } from '@/core/update/github';
import { useUiStore } from '@/stores/ui';
import { tAi } from '@/strings.ai';
import { Button, Card, EmptyState, Icon, PageHeader, Segmented, SkeletonRows } from '@/ui';
import { ComparePanel } from './ComparePanel';
import { builtinKey, MAX_COMPARE, ollamaKey, toggleKey, type CompareItem } from './compare';
import { ConsentDialog } from './ConsentDialog';
import { DeviceStrip } from './DeviceStrip';
import { Filters, NO_FILTERS, passes, type ModelFilters } from './Filters';
import { ModelCard, type CardState } from './ModelCard';
import { OllamaPanel, useOllama } from './OllamaPanel';
import styles from './ModelsHub.module.css';

export type ModelChoice =
  { kind: 'builtin'; model: CatalogueModel } | { kind: 'ollama'; entryId: string; model: string };

export interface ModelsHubProps {
  /** Shown as a link above the title. */
  back?: { label: string; to: string };
  /** What is "Aktiv" in this context; default: the device default (`prefs.file`). */
  activeChoice?: { kind: 'builtin'; id: string } | { kind: 'ollama'; model: string };
  /** Default `models.actions.use`. */
  useLabel?: string;
  /**
   * Takes over "use": the device default stays as it is (set only while there is none yet); without
   * it, "use" sets the device default (`setDeviceDefault`).
   */
  onUse?: (choice: ModelChoice) => Promise<void> | void;
}

/** Makes a built-in model the device default and unloads another one that is loaded. */
export function setDeviceDefault(model: CatalogueModel): void {
  writeLocalPrefs({ file: model.file });
  const { status, unload } = useLocalModel.getState();
  if (status?.loaded && status.loaded.file !== model.file) void unload();
}

type Tab = 'find' | 'installed';

const FIT_ORDER: Record<Fit, number> = { good: 1, tight: 2, unknown: 3, tooBig: 4 };

/**
 * The models page: what this device can run, the built-in models to find, load and use, and the
 * models of a local Ollama. Shared by `/models` and the chat's own models page (`onUse` there).
 */
export function ModelsHub({ back, activeChoice, useLabel, onUse }: ModelsHubProps) {
  const m = tAi.models;
  const prefs = useLocalPrefs();
  const {
    status,
    busy,
    progress,
    downloadFile,
    error,
    refresh,
    download,
    pauseDownload,
    discardPartial,
    remove,
  } = useLocalModel();
  const config = useAiConfig();
  const ollamaEntry = ollamaEntryOf(config);
  const ollama = useOllama(ollamaEntry);
  const toast = useUiStore((st) => st.toast);
  const [facts, setFacts] = useState<DeviceFacts>();
  const [tab, setTab] = useState<Tab>();
  const [filters, setFilters] = useState<ModelFilters>(NO_FILTERS);
  const [asking, setAsking] = useState<CatalogueModel & { sha256: string }>();
  /** The file the last action of this page was about: its failure shows on that card. */
  const [actionFile, setActionFile] = useState<string>();
  /** Models chosen to compare (`compare.ts` keys), in the order they were ticked. */
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);

  useEffect(() => {
    void refresh();
    let live = true;
    void readDeviceFacts().then((f) => live && setFacts(f));
    return () => {
      live = false;
    };
  }, [refresh]);

  const kind = getPlatform().kind;
  const gap = status ? localModelGap(status, kind, BUILD_CHANNEL) : undefined;
  const readOnly = gap !== undefined;
  const catalogue = useMemo(
    () => (kind === 'android' ? LOCAL_MODELS.filter((x) => x.profile === 'light') : LOCAL_MODELS),
    [kind],
  );
  const installed = useMemo(() => new Set(status?.models.map((x) => x.file)), [status]);
  const parts = useMemo(
    () => new Map(status?.partials?.map((x) => [x.file, x.bytes] as const)),
    [status],
  );
  const deviceFacts: DeviceFacts | undefined = facts
    ? { ...facts, freeBytes: status?.freeBytes ?? facts.freeBytes }
    : undefined;
  const fitOf = (model: CatalogueModel): Fit =>
    deviceFacts ? deviceFit(model, deviceFacts) : 'unknown';
  const recommended = deviceFacts ? recommendedModel(catalogue, deviceFacts) : undefined;

  const downloading = busy === 'download' ? downloadFile : undefined;
  const stateOf = (model: CatalogueModel): CardState =>
    downloading === model.file
      ? 'downloading'
      : installed.has(model.file)
        ? 'installed'
        : parts.has(model.file)
          ? 'paused'
          : 'none';

  const rank = (model: CatalogueModel) =>
    model.id === recommended?.id ? 0 : FIT_ORDER[fitOf(model)];
  const ordered = catalogue
    .map((model, index) => ({ model, index }))
    .sort((a, b) => rank(a.model) - rank(b.model) || a.index - b.index)
    .map((x) => x.model);

  const shown = ordered.filter((model) => passes(model, fitOf(model), filters));
  const mine = readOnly ? [] : ordered.filter((model) => stateOf(model) !== 'none');
  const installedCount = catalogue.filter((x) => installed.has(x.file)).length + ollama.count;
  const current: Tab = tab ?? (installedCount > 0 ? 'installed' : 'find');
  // The default tab is chosen once, when the status (and an Ollama probe) is back: a download finishing on
  // "Finden" must not move the page to "Installiert".
  if (tab === undefined && status && ollama.state.phase !== 'searching') setTab(current);

  const activeBuiltin =
    activeChoice === undefined
      ? findModelByFile(prefs.file)?.id
      : activeChoice.kind === 'builtin'
        ? activeChoice.id
        : undefined;
  const activeOllama =
    activeChoice === undefined
      ? ollamaEntry?.model
      : activeChoice.kind === 'ollama'
        ? activeChoice.model
        : undefined;
  const label = useLabel ?? m.actions.use;

  const errorText = error
    ? (m.errors[error] ?? tAi.local.errors[error] ?? tAi.local.errors.fallback)
    : undefined;
  const errorOnCard = errorText !== undefined && catalogue.some((x) => x.file === actionFile);

  async function applyBuiltin(model: CatalogueModel) {
    if (onUse) {
      // A choice for one chat leaves the device default alone, unless there is none yet.
      if (!prefs.file) writeLocalPrefs({ file: model.file });
      await onUse({ kind: 'builtin', model });
      return;
    }
    setDeviceDefault(model);
    toast(m.used(model.label));
  }

  async function applyOllama(entryId: string, model: string) {
    if (onUse) {
      await onUse({ kind: 'ollama', entryId, model });
      return;
    }
    await setEntryModel(entryId, model);
    toast(m.used(model));
  }

  const ollamaModels = ollama.state.phase === 'found' ? ollama.state.models : [];
  const compareItems: CompareItem[] = picked.flatMap((key): CompareItem[] => {
    const model = catalogue.find((x) => builtinKey(x.id) === key);
    if (model) return [{ kind: 'builtin', key, model, installed: installed.has(model.file) }];
    const name = ollamaModels.find((x) => ollamaKey(x) === key);
    return name && ollamaEntry ? [{ kind: 'ollama', key, entry: ollamaEntry, model: name }] : [];
  });
  const full = compareItems.length >= MAX_COMPARE;
  // An Ollama model that vanished (Ollama stopped) can leave fewer than two: back to the list, once.
  if (comparing && compareItems.length < 2) setComparing(false);
  const pick = (key: string) => {
    const checked = compareItems.some((x) => x.key === key);
    return {
      checked,
      disabled: !checked && full,
      onChange: (on: boolean) =>
        setPicked(
          toggleKey(
            compareItems.map((x) => x.key),
            key,
            on,
          ),
        ),
    };
  };

  const busyLabel = downloading ? findModelByFile(downloading)?.label : undefined;

  const card = (model: CatalogueModel) => {
    const state = stateOf(model);
    return (
      <ModelCard
        key={model.id}
        model={model}
        fit={fitOf(model)}
        recommended={model.id === recommended?.id}
        facts={deviceFacts}
        measured={prefs.speed?.[model.file]}
        readOnly={readOnly}
        state={state}
        active={state === 'installed' && model.id === activeBuiltin}
        useLabel={label}
        progress={state === 'downloading' ? progress : undefined}
        partBytes={parts.get(model.file)}
        busyOther={downloading && downloading !== model.file ? busyLabel : undefined}
        locked={busy !== undefined}
        errorText={errorOnCard && actionFile === model.file ? errorText : undefined}
        onDownload={() => {
          if (isVerifiable(model)) setAsking(model);
        }}
        onPause={pauseDownload}
        onResume={() => {
          setActionFile(model.file);
          void download(model);
        }}
        onDiscard={() => {
          setActionFile(model.file);
          void discardPartial(model.file);
        }}
        onUse={() => void applyBuiltin(model)}
        onRemove={() => {
          setActionFile(model.file);
          void remove(model.file);
        }}
        compare={pick(builtinKey(model.id))}
      />
    );
  };

  return (
    <div className={styles.hub} data-testid="models-hub">
      {back ? (
        <Link to={back.to} className={styles.back} data-testid="models-back">
          <Icon name="chevronLeft" size={18} />
          {back.label}
        </Link>
      ) : null}
      <PageHeader title={m.title} />
      <p className={styles.intro}>{m.intro}</p>

      <DeviceStrip facts={facts} status={status} />

      {gap ? (
        <Card className={styles.notice} data-testid="models-unavailable">
          <p className={styles.notice}>{tAi.local.unavailable[gap]}</p>
          {gap === 'testBuild' ? (
            <Button onClick={() => void getPlatform().app.openUrl(STABLE_RELEASE_PAGE)}>
              {tAi.local.getStable}
            </Button>
          ) : null}
        </Card>
      ) : null}

      {errorText && !errorOnCard ? (
        <p className={styles.error} role="alert" data-testid="models-error">
          {errorText}
        </p>
      ) : null}

      {comparing && compareItems.length >= 2 ? (
        <ComparePanel
          items={compareItems}
          facts={deviceFacts}
          fitOf={fitOf}
          measured={prefs.speed}
          readOnly={readOnly}
          onBack={() => setComparing(false)}
        />
      ) : (
        <>
          <Segmented<Tab>
            label={m.title}
            value={current}
            options={[
              { value: 'find', label: m.tabs.find },
              { value: 'installed', label: m.tabs.installed(installedCount) },
            ]}
            onChange={setTab}
          />

          {compareItems.length > 0 ? (
            <div
              className={styles.compareBar}
              role="group"
              aria-label={m.compare.title}
              data-testid="models-compare-bar"
            >
              <span role="status">
                {full
                  ? m.compare.full(MAX_COMPARE)
                  : compareItems.length < 2
                    ? m.compare.needTwo
                    : m.compare.chosen(compareItems.length, MAX_COMPARE)}
              </span>
              <Button
                variant="primary"
                disabled={compareItems.length < 2}
                onClick={() => setComparing(true)}
                data-testid="models-compare-open"
              >
                {m.compare.open}
              </Button>
              <Button variant="ghost" onClick={() => setPicked([])}>
                {m.compare.clear}
              </Button>
            </div>
          ) : null}

          {!status ? (
            <SkeletonRows />
          ) : current === 'find' ? (
            <section className={styles.section} aria-label={m.tabs.find} data-testid="models-find">
              <Filters value={filters} onChange={setFilters} />
              <p className={styles.muted}>{m.germanNote}</p>
              {shown.length === 0 ? (
                <EmptyState title={m.filter.none}>
                  <Button onClick={() => setFilters(NO_FILTERS)}>{m.filter.reset}</Button>
                </EmptyState>
              ) : (
                <ul className={styles.cards}>{shown.map(card)}</ul>
              )}
            </section>
          ) : (
            <div className={styles.section} data-testid="models-installed">
              <section className={styles.section} aria-labelledby="models-builtin">
                <h2 id="models-builtin">{m.builtIn}</h2>
                {mine.length === 0 ? (
                  <EmptyState title={m.installedEmpty.title}>
                    <p>{m.installedEmpty.body}</p>
                    <Button variant="primary" onClick={() => setTab('find')}>
                      {m.installedEmpty.action}
                    </Button>
                  </EmptyState>
                ) : (
                  <ul className={styles.cards}>{mine.map(card)}</ul>
                )}
              </section>
              <OllamaPanel
                entry={ollamaEntry}
                state={ollama.state}
                onSearch={() => void ollama.search()}
                activeModel={activeOllama}
                useLabel={label}
                onUse={(entryId, model) => void applyOllama(entryId, model)}
                compare={(name) => pick(ollamaKey(name))}
              />
            </div>
          )}
        </>
      )}

      {asking ? (
        <ConsentDialog
          model={asking}
          freeBytes={status?.freeBytes}
          partBytes={parts.get(asking.file)}
          onClose={() => setAsking(undefined)}
          onConfirm={() => {
            const model = asking;
            setAsking(undefined);
            setActionFile(model.file);
            // A choice whose file is gone (cancelled, failed, removed) is replaced by the new download.
            if (!prefs.file || !installed.has(prefs.file)) writeLocalPrefs({ file: model.file });
            void download(model);
          }}
        />
      ) : null}
    </div>
  );
}

export default ModelsHub;
