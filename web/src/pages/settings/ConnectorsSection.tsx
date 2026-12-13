import { useLiveQuery } from 'dexie-react-hooks';
import { createElement, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createContext } from '@/core/connectors/context';
import { UserDocLink } from '@/core/help/UserDocLink';
import { connectors, isVisible } from '@/core/connectors/registry';
import {
  addAccount,
  connectOAuth,
  describeError,
  disconnect,
  hasClient,
  listCalendars,
  removeAccount,
  saveClient,
  selectCalendars,
  selectedCalendarIds,
  storedCalendars,
  syncCalendars,
} from '@/core/connectors/service';
import { beginBrowserLogin, browserLoginAvailable } from '@/core/connectors/oauthRedirect';
import { saveStatus, useConnectorStatus } from '@/core/connectors/state';
import type { ConnectorContext, ConnectorDef, ExternalCalendar } from '@/core/connectors/types';
import { requireNotice } from '@/core/legal/notices';
import { getPlatform } from '@/core/platform';
import { formatDay, pad2, toDateString } from '@/core/time/dates';
import { t } from '@/strings';
import { tConnectors } from '@/strings.connectors';
import { tLegal } from '@/strings.legal';
import { tSettingsConnect } from '@/strings.settingsConnect';
import { useUiStore } from '@/stores/ui';
import { Badge, Button, Card, Checkbox, Dialog, LeadPlate, TextField } from '@/ui';
import { ChoiceList, Facts, StateBanner, Step } from './ConnectParts';
import { disconnectChoices, disconnectText } from './disconnectText';
import { ServiceTile, ServiceTiles, type TileTone } from './ServiceTiles';
import styles from './settings.module.css';

const s = t.connectors;

function formatWhen(ms: number): string {
  const d = new Date(ms);
  const day = toDateString(d);
  return `${formatDay(day, 'd. MMM yyyy')}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function ClientForm({ def, onSaved }: { def: ConnectorDef; onSaved: () => void }) {
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [known, setKnown] = useState<boolean | undefined>();
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    void hasClient(def.id).then((v) => alive && setKnown(v));
    return () => {
      alive = false;
    };
  }, [def.id]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!clientId.trim()) return setMessage(tConnectors.client.missing);
    await saveClient(def.id, { clientId, clientSecret });
    setClientId('');
    setClientSecret('');
    setKnown(true);
    setMessage(tConnectors.client.saved);
    onSaved();
  }

  return (
    <form
      onSubmit={(e) => void save(e)}
      className={styles.form}
      aria-label={def.client?.title ?? tConnectors.client.title}
    >
      <p className={styles.muted}>{def.client?.intro ?? tConnectors.client.intro}</p>
      {def.id === 'google' || def.id === 'spotify' ? <UserDocLink page={def.id} /> : null}
      <TextField
        label={tConnectors.client.id}
        value={clientId}
        onChange={(e) => setClientId(e.target.value)}
        placeholder={known ? '••••••••' : ''}
        autoComplete="off"
        spellCheck={false}
      />
      {def.client?.secret === false ? null : (
        <TextField
          label={tConnectors.client.secret}
          hint={tConnectors.client.secretHint}
          type="password"
          value={clientSecret}
          onChange={(e) => setClientSecret(e.target.value)}
          autoComplete="off"
        />
      )}
      <div className={styles.row}>
        <Button type="submit">{tConnectors.client.save}</Button>
        {/* Mounted before the message: a status that appears together with it is not read. */}
        <span role="status">{message || null}</span>
      </div>
    </form>
  );
}

/** The connector's own settings UI (a static component of the connector). */
function ExtraSettings({
  def,
  ctx,
  onChanged,
}: {
  def: ConnectorDef;
  ctx: ConnectorContext;
  onChanged: () => void;
}) {
  return def.settings ? createElement(def.settings, { ctx, onChanged }) : null;
}

/**
 * A connector's state and form. `embedded`: inside its tile on Settings → Verbindungen, which already shows the name
 * and the state word (no card, no banner); without it a card of its own (setup assistant).
 */
export function ConnectorCard({ def, embedded }: { def: ConnectorDef; embedded?: boolean }) {
  const legal = tLegal.use();
  const cc = tSettingsConnect.use().connectors;
  const platform = getPlatform();
  const toast = useUiStore((st) => st.toast);
  const status = useConnectorStatus(def.id);
  const showPreview = useUiStore((st) => st.showPreview);
  const ctx = useMemo(() => createContext(def), [def]);
  const [features, setFeatures] = useState<string[] | undefined>();
  const [busy, setBusy] = useState<'connect' | 'sync' | 'account' | undefined>();
  const [removing, setRemoving] = useState<{ id: string; name: string } | undefined>();
  const calendars: ExternalCalendar[] = useLiveQuery(() => storedCalendars(def.id), [def.id]) ?? [];
  const selected: string[] = useLiveQuery(() => selectedCalendarIds(def.id), [def.id]) ?? [];
  const [confirm, setConfirm] = useState(false);
  const [clientVersion, setClientVersion] = useState(0);

  // Preview connectors only with "In Arbeit anzeigen" or while connected (core/connectors/registry.ts).
  const listed = isVisible(def, { showPreview, connected: status?.state === 'connected' });

  const nativeLogin = def.platforms.includes(platform.kind) && platform.oauth.supported;
  const canLogin = def.authType === 'oauth-pkce' && (nativeLogin || browserLoginAvailable(def));
  const state = status?.state ?? 'disconnected';
  // A card that was never connected has no choice yet: start from the defaults (an empty stored list
  // would otherwise leave every box unticked and "Verbinden" disabled).
  const stored = status && status.features.length > 0 ? status.features : undefined;
  const active =
    features ?? stored ?? def.features.filter((f) => f.defaultOn !== false).map((f) => f.id);
  const connected = state === 'connected' || state === 'rate-limited' || state === 'error';

  // A login that is still waiting for the browser is abandoned when the card goes away.
  const loginAbort = useRef<AbortController | null>(null);
  useEffect(() => () => loginAbort.current?.abort(), []);

  async function login() {
    setBusy('connect');
    const controller = new AbortController();
    loginAbort.current = controller;
    try {
      if (def.id === 'google') await requireNotice('connector-google');
      if (!nativeLogin) {
        // Browser login: the page leaves for the provider and the callback route finishes it.
        await beginBrowserLogin(def, active);
        return;
      }
      const next = await connectOAuth(def, active, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (next.state === 'connected' && def.calendar && active.includes('calendar')) {
        try {
          await listCalendars(def);
        } catch (e) {
          await saveStatus(def.id, { message: describeError(e) });
        }
      }
    } finally {
      setBusy(undefined);
    }
  }

  async function addAnother() {
    setBusy('account');
    const controller = new AbortController();
    loginAbort.current = controller;
    try {
      if (def.id === 'google') await requireNotice('connector-google');
      await addAccount(def, active, { signal: controller.signal });
    } finally {
      setBusy(undefined);
    }
  }

  async function syncNow() {
    setBusy('sync');
    try {
      const r = await syncCalendars(def);
      toast(tConnectors.syncDone(r.added, r.updated, r.removed));
    } finally {
      setBusy(undefined);
    }
  }

  async function configurationChanged() {
    const configured = (await def.isConfigured?.(ctx)) ?? false;
    await saveStatus(
      def.id,
      configured
        ? { state: 'connected', message: undefined }
        : { state: 'disconnected', lastSyncAt: undefined },
    );
    if (configured) await syncNow();
    else await syncCalendars(def);
  }

  async function toggleCalendar(id: string, on: boolean) {
    const next = on ? [...selected, id] : selected.filter((c) => c !== id);
    await selectCalendars(def, next);
    if (on) await syncNow();
  }

  if (!listed) return null;
  const body = (
    <>
      <div className={styles.form}>
        {embedded ? null : (
          <StateBanner
            // One card per connector: none of them takes the tab's single tint (settings identity v3.1).
            tinted={false}
            icon={def.icon}
            tone={state === 'connected' ? 'ok' : state === 'error' ? 'attention' : 'neutral'}
            title={tConnectors.status[state] ?? state}
            line={def.description}
          >
            {def.maturity === 'preview' ? <Badge>{t.settings.maturity.badge}</Badge> : null}
          </StateBanner>
        )}
        {status?.lastSyncAt ? (
          <Facts
            label={tConnectors.statusLabel}
            items={[
              {
                label: tConnectors.calendars,
                value: tConnectors.lastSync(formatWhen(status.lastSyncAt)),
              },
            ]}
          />
        ) : null}
        {status?.message ? (
          <p className={styles.error} role="alert">
            {status.message}
          </p>
        ) : null}

        {def.authType === 'oauth-pkce' && !canLogin ? (
          <p className={styles.muted}>{def.unavailableHint ?? s.desktopOnly}</p>
        ) : null}

        {canLogin ? (
          <>
            <Step n={1} title={cc.stepAccess} hint={cc.stepAccessHint}>
              <ClientForm
                key={clientVersion}
                def={def}
                onSaved={() => setClientVersion((v) => v + 1)}
              />
              <p className={styles.muted}>{def.client?.note ?? legal.googleTesting}</p>
            </Step>
            <Step n={2} title={cc.stepFeatures} hint={cc.stepFeaturesHint}>
              <ChoiceList legend={tConnectors.features}>
                {def.features.map((f) => (
                  <Checkbox
                    key={f.id}
                    label={f.label}
                    description={f.description}
                    checked={active.includes(f.id)}
                    onChange={(e) =>
                      setFeatures(
                        e.target.checked ? [...active, f.id] : active.filter((x) => x !== f.id),
                      )
                    }
                  />
                ))}
              </ChoiceList>
              <div className={styles.row}>
                {/* Secondary (settings identity v3.1): one card per connector, none outranks the others. */}
                <Button
                  disabled={busy !== undefined || active.length === 0}
                  onClick={() => void login()}
                >
                  {busy === 'connect'
                    ? tConnectors.connecting
                    : state === 'expired' || connected
                      ? tConnectors.reconnect
                      : tConnectors.connect}
                </Button>
                {busy === 'connect' ? (
                  <Button onClick={() => loginAbort.current?.abort()}>
                    {tConnectors.cancelLogin}
                  </Button>
                ) : null}
                {connected ? (
                  <Button onClick={() => setConfirm(true)}>{tConnectors.disconnect}</Button>
                ) : null}
              </div>
            </Step>
          </>
        ) : null}

        {def.multiAccount && connected && nativeLogin ? (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>{tConnectors.accounts}</legend>
            <p className={styles.muted}>{tConnectors.accountsHint}</p>
            {(status?.accounts ?? []).map((a, i) => {
              const name = a.email ?? tConnectors.accountUnnamed(i + 2);
              return (
                <div key={a.id} className={styles.row} data-testid="connector-account">
                  <span>{name}</span>
                  <Button onClick={() => setRemoving({ id: a.id, name })}>
                    {tConnectors.removeAccount}
                  </Button>
                </div>
              );
            })}
            <div className={styles.row}>
              <Button
                disabled={busy !== undefined || active.length === 0}
                onClick={() => void addAnother()}
              >
                {busy === 'account' ? tConnectors.connecting : tConnectors.addAccount}
              </Button>
              {busy === 'account' ? (
                <Button onClick={() => loginAbort.current?.abort()}>
                  {tConnectors.cancelLogin}
                </Button>
              ) : null}
            </div>
          </fieldset>
        ) : null}

        {def.settings ? (
          <ExtraSettings def={def} ctx={ctx} onChanged={() => void configurationChanged()} />
        ) : null}

        {def.authType === 'oauth-pkce' && connected && def.calendar && calendars.length > 0 ? (
          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>{tConnectors.calendars}</legend>
            <p className={styles.muted}>{tConnectors.calendarsHint}</p>
            {calendars.map((c) => (
              <Checkbox
                key={c.id}
                label={c.name}
                checked={selected.includes(c.id)}
                onChange={(e) => void toggleCalendar(c.id, e.target.checked)}
              />
            ))}
          </fieldset>
        ) : null}

        {connected && def.calendar ? (
          <div className={styles.row}>
            <Button disabled={busy !== undefined} onClick={() => void syncNow()}>
              {busy === 'sync' ? tConnectors.syncing : tConnectors.syncNow}
            </Button>
          </div>
        ) : null}
      </div>

      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={tConnectors.disconnectTitle(def.name)}
        footer={<Button onClick={() => setConfirm(false)}>{t.actions.cancel}</Button>}
      >
        <div className={styles.form}>
          <p>{disconnectText(def)}</p>
          <div className={styles.row}>
            {disconnectChoices(def).map((choice) => (
              <Button
                key={choice}
                variant={choice === 'keep' ? undefined : 'danger'}
                onClick={() => {
                  void disconnect(def, { keepData: choice !== 'delete' }).then(() =>
                    setConfirm(false),
                  );
                }}
              >
                {choice === 'keep'
                  ? tConnectors.keepData
                  : choice === 'delete'
                    ? tConnectors.deleteData
                    : tConnectors.disconnect}
              </Button>
            ))}
          </div>
        </div>
      </Dialog>
      <Dialog
        open={removing !== undefined}
        onClose={() => setRemoving(undefined)}
        title={tConnectors.removeAccountTitle(removing?.name ?? '')}
        footer={<Button onClick={() => setRemoving(undefined)}>{t.actions.cancel}</Button>}
      >
        <div className={styles.form}>
          <p>{tConnectors.removeAccountBody}</p>
          <Button
            variant="danger"
            onClick={() => {
              if (removing) void removeAccount(def, removing.id).then(() => setRemoving(undefined));
            }}
          >
            {tConnectors.removeAccount}
          </Button>
        </div>
      </Dialog>
    </>
  );
  return embedded ? (
    body
  ) : (
    <Card title={def.name} data-testid={`connector-${def.id}`}>
      {body}
    </Card>
  );
}

const TONE: Record<string, TileTone> = {
  connected: 'ok',
  error: 'attention',
  expired: 'attention',
};

/** A connector as a tile: icon, name, state word and one button that opens its form across the row. */
function ConnectorTile({
  def,
  open,
  onToggle,
}: {
  def: ConnectorDef;
  open: boolean;
  onToggle: () => void;
}) {
  const cc = tSettingsConnect.use().connectors;
  const status = useConnectorStatus(def.id);
  const showPreview = useUiStore((st) => st.showPreview);
  const state = status?.state ?? 'disconnected';
  // Same rule as the card: preview connectors only with "In Arbeit anzeigen" or while connected.
  if (!isVisible(def, { showPreview, connected: state === 'connected' })) return null;
  const connected = state === 'connected' || state === 'rate-limited' || state === 'error';
  return (
    <ServiceTile
      testId={`connector-${def.id}`}
      lead={<LeadPlate icon={def.icon} />}
      title={def.name}
      badge={def.maturity === 'preview' ? <Badge>{t.settings.maturity.badge}</Badge> : undefined}
      state={tConnectors.status[state] ?? state}
      tone={TONE[state] ?? 'neutral'}
      stateIcon={state === 'rate-limited' ? 'pause' : undefined}
      line={def.description}
      open={open}
      onToggle={onToggle}
      buttonLabel={open ? cc.collapse : connected ? cc.manage : cc.setUp}
    >
      <ConnectorCard def={def} embedded />
    </ServiceTile>
  );
}

/**
 * Settings → Verbindungen: one tile per connector (`src/connectors/*`, CONCEPT ui-ideas-2026-12 §2); one form open at
 * a time. What connections may do is behind the heading's "?" (P8).
 */
export function ConnectorsSection() {
  const cc = tSettingsConnect.use().connectors;
  const [openId, setOpenId] = useState<string | undefined>();
  return (
    <ServiceTiles label={cc.services} on="page">
      {connectors.map((def) => (
        <ConnectorTile
          key={def.id}
          def={def}
          open={openId === def.id}
          onToggle={() => setOpenId(openId === def.id ? undefined : def.id)}
        />
      ))}
    </ServiceTiles>
  );
}
