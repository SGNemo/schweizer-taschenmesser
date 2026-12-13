import { formatBytes } from '@/core/i18n/format';
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  connect,
  disconnect,
  refreshServerStatus,
  resetServer,
  signOutThisDevice,
  syncNow,
  type ConnectFailure,
  type ConnectParams,
} from '@/core/sync/service';
import { useSyncStatus } from '@/core/sync/status';
import { useUiStore } from '@/stores/ui';
import { getPlatform } from '@/core/platform';
import { formatDateTime } from '@/core/time/dates';
import { isInsecureRemoteUrl } from '@/core/net/publicUrl';
import { t } from '@/strings';
import { tSync } from '@/strings.sync';
import { tSettingsConnect } from '@/strings.settingsConnect';
import { Badge, Button, Card, Dialog, NoReadAid, Switch, TextField } from '@/ui';
import {
  Actions,
  Facts,
  PathTiles,
  StateBanner,
  Step,
  WithPaste,
  type PathTile,
} from './ConnectParts';
import parts from './ConnectParts.module.css';
import { SyncConflicts } from './SyncConflicts';
import { SyncDevices } from './SyncDevices';
import { SyncRenewEncryption } from './SyncRenewEncryption';
import { FoldedGroup } from './FoldedGroup';
import { tLanSync } from '@/strings.lanSync';
import styles from './settings.module.css';

const formatTime = (at: number | undefined): string => (at ? formatDateTime(at) : tSync.never);

/**
 * Desktop app only (the hub lives in the native shell): loaded on demand, so the QR generator and
 * the hub screens never weigh on the browser's and the phone's start.
 */
const LanHubSection = lazy(() =>
  import('./LanHubSection').then((m) => ({ default: m.LanHubSection })),
);
/** The phone's side (Android app): pairing with the hub PC by its QR. Loaded on demand as well. */
const LanClientSection = lazy(() =>
  import('./LanClientSection').then((m) => ({ default: m.LanClientSection })),
);

/** A first connect proposes end-to-end encryption; the switch stays an explicit opt-out. */
export const ENCRYPT_BY_DEFAULT = true;

/** The three ways to sync, chosen as tiles before anything is typed (CONCEPT S1). */
export type SyncPath = 'home' | 'server' | 'later';

/**
 * Which way is open before anything is connected: the home network where the app can do it (the recommended way,
 * its pairing button is the one primary), else none – the browser asks. `served` is the browser's "find it for me":
 * the sync server itself serves this app, so its address is known and the own server opens.
 */
export function firstPath(lan: boolean, served = false): SyncPath | undefined {
  if (served) return 'server';
  return lan ? 'home' : undefined;
}

export function SyncSection() {
  const status = useSyncStatus();
  const c = tSettingsConnect.use().sync;
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [encrypt, setEncrypt] = useState(ENCRYPT_BY_DEFAULT);
  const [passphrase, setPassphrase] = useState('');
  const [deviceName, setDeviceName] = useState(
    () => tSync.deviceNames[getPlatform().kind] ?? tSync.deviceNames.web!,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ConnectFailure | undefined>();
  const [confirmReset, setConfirmReset] = useState(false);
  // connected from this page just now: the own server's fold opens on its new state instead of hiding it
  const [joined, setJoined] = useState(false);
  const tidy = useUiStore((s) => s.pictures === 'tidy');

  const l = tLanSync.use();
  // Desktop app: this PC can be the home-network hub; the own server moves into a folded group.
  const lanHub = getPlatform().lanHub.supported;
  const lanPhone = getPlatform().lanClient?.supported ?? false;
  const lan = lanHub || lanPhone;
  const viaLan = status.via === 'lanHub' || status.via === 'lanClient';
  const connected = status.phase !== 'off' && !viaLan;
  // nothing set up yet: the page asks how (three tiles), and only the chosen way opens below
  const choosing = !connected && !viaLan;
  const [path, setPath] = useState<SyncPath | undefined>(() => firstPath(lan));
  const urlField = useRef<HTMLInputElement>(null);
  // The Android WebView refuses a page's clipboard read: there the field's own long-press paste stays the way.
  const canPaste = getPlatform().kind !== 'android';

  // Back to choosing (disconnected, switched to the home network): the app offers its home network again, and the
  // fold that opened after a connect starts closed next time. The browser keeps its choice (the form after „Trennen“).
  // Adjusted while rendering (React's "state from a changed value"), not in an effect.
  const [wasChoosing, setWasChoosing] = useState(choosing);
  if (choosing !== wasChoosing) {
    setWasChoosing(choosing);
    if (choosing) {
      setJoined(false);
      if (lan) setPath(firstPath(lan));
    }
  }

  // The size on the server is read once per successful sync, not on every render.
  useEffect(() => {
    if (connected && status.lastSyncAt) void refreshServerStatus();
  }, [connected, status.lastSyncAt]);

  // When the sync server itself serves this app, its address is this origin: suggest it.
  useEffect(() => {
    // The installed app is not served by the sync server, so there is nothing to suggest.
    if (getPlatform().isNative) return;
    const controller = new AbortController();
    getPlatform()
      .fetch('/v1/health', { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ ok?: boolean }>) : undefined))
      .then((body) => {
        if (!body?.ok) return;
        setUrl((current) => current || window.location.origin);
        setPath((current) => current ?? firstPath(false, true));
      })
      .catch(() => undefined); // any other host answers with HTML or nothing: no suggestion
    return () => controller.abort();
  }, []);

  async function run(params: ConnectParams) {
    setBusy(true);
    setFailure(undefined);
    const result = await connect(params);
    setBusy(false);
    if (result.ok) {
      setToken('');
      setPassphrase('');
      setJoined(true);
    } else setFailure(result.reason);
  }

  /** Reads the clipboard once, on the tap (never in the background), into one field. */
  async function paste(into: (text: string) => void) {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) into(text);
    } catch {
      useUiStore.getState().toast(c.pasteFailed);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run({ url, token, encrypt, passphrase: passphrase || undefined, deviceName });
  };

  async function resetAndConnect() {
    setConfirmReset(false);
    setBusy(true);
    const problem = await resetServer({ url, token });
    setBusy(false);
    if (problem && !problem.ok) return setFailure(problem.reason);
    await run({ url, token, encrypt, passphrase: passphrase || undefined, deviceName });
  }

  // Every part keeps its slot below, so a section that changes its state while open (the hub turns on during pairing,
  // the phone gets paired, a server connects) is never mounted anew and keeps its open dialog.
  const showHome = lan && (!choosing || path === 'home');
  const showServerFolded = lan && !choosing;
  const showServerOpen = choosing ? path === 'server' : !lan;

  const serverBody = (
    <div className={styles.form}>
      {connected ? (
        <>
          <StateBanner
            icon={status.phase === 'error' ? 'alert' : 'sync'}
            tone={status.phase === 'error' ? 'attention' : 'ok'}
            title={t.sync.state[status.phase]}
            line={tSync.connected(status.server ?? '')}
            tinted={!lan}
            testId="sync-status"
          >
            <Badge tone={status.encrypted ? 'accent' : 'neutral'}>
              {status.encrypted ? tSync.encryptedBadge : tSync.plainBadge}
            </Badge>
          </StateBanner>
          <Facts
            label={c.facts}
            items={[
              { label: tSync.lastSync, value: formatTime(status.lastSyncAt) },
              {
                label: c.factPending,
                value: t.sync.pending(status.pending),
                testId: 'sync-pending',
              },
              ...(status.lastResult
                ? [
                    {
                      label: tSync.detailsTitle,
                      value: tSync.lastResult(status.lastResult.applied, status.lastResult.pushed),
                      testId: 'sync-last-result',
                    },
                  ]
                : []),
              ...(status.serverStats
                ? [
                    {
                      label: tSync.serverSize,
                      value: tSync.serverSizeValue(
                        status.serverStats.records,
                        formatBytes(status.serverStats.bytes),
                      ),
                      testId: 'sync-server-size',
                    },
                  ]
                : []),
            ]}
          />
          {status.rejected > 0 ? (
            <p role="alert" className={styles.error}>
              {tSync.rejected(status.rejected)}
            </p>
          ) : null}
          {status.quarantined > 0 ? (
            <p className={styles.muted} data-testid="sync-quarantined">
              {tSync.quarantined(status.quarantined)}
            </p>
          ) : null}
          {status.phase === 'error' ? (
            <p role="alert" className={styles.error}>
              {tSync.errors[status.error ?? 'unknown']}
            </p>
          ) : null}
          {status.phase === 'error' && status.failures > 1 ? (
            <p className={styles.muted} data-testid="sync-failures">
              {tSync.failuresInRow(status.failures)}
            </p>
          ) : null}
          <Actions>
            <Button
              variant="primary"
              onClick={() => void syncNow()}
              disabled={status.phase === 'syncing'}
            >
              {tSync.syncNow}
            </Button>
          </Actions>
          <Step title={c.stepConnection}>
            <Actions>
              <Button onClick={() => void disconnect()}>{tSync.disconnect}</Button>
              <Button
                variant="danger"
                onClick={() =>
                  void signOutThisDevice()
                    .then((r) => {
                      if (r === 'token-missing')
                        useUiStore.getState().toast(tSync.signOutTokenMissing);
                    })
                    .catch(() => useUiStore.getState().toast(tSync.signOutFailed))
                }
              >
                {tSync.signOut}
              </Button>
            </Actions>
            <p className={styles.muted}>{tSync.disconnectHint}</p>
            <p className={styles.muted}>{tSync.signOutHint}</p>
          </Step>
          <SyncDevices />
          <SyncRenewEncryption />
          <SyncConflicts />
        </>
      ) : (
        <form onSubmit={submit} className={styles.form}>
          <Step n={1} title={c.stepServer} hint={c.stepServerHint} help={tSync.intro}>
            <WithPaste
              button={
                canPaste && (
                  <Button
                    aria-label={c.pasteUrl}
                    onClick={() => void paste(setUrl)}
                    data-testid="sync-paste-url"
                  >
                    {c.paste}
                  </Button>
                )
              }
            >
              <TextField
                ref={urlField}
                label={tSync.serverUrl}
                hint={tSync.serverUrlHint}
                type="url"
                inputMode="url"
                autoComplete="off"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
            </WithPaste>
            {isInsecureRemoteUrl(url) ? (
              <p role="note" className={styles.error} data-testid="sync-http-warning">
                {tSync.httpWarning}
              </p>
            ) : null}
            {/* a secret: never shown, never marked up by the reading aid */}
            <NoReadAid>
              <WithPaste
                button={
                  canPaste && (
                    <Button
                      aria-label={c.pasteToken}
                      onClick={() => void paste(setToken)}
                      data-testid="sync-paste-token"
                    >
                      {c.paste}
                    </Button>
                  )
                }
              >
                <TextField
                  label={tSync.token}
                  type="password"
                  autoComplete="off"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  required
                />
              </WithPaste>
            </NoReadAid>
          </Step>
          <Step n={2} title={c.stepDevice} hint={c.stepDeviceHint}>
            <TextField
              label={tSync.deviceName}
              hint={tSync.deviceNameHint}
              maxLength={64}
              autoComplete="off"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
            />
            <Switch
              label={tSync.encrypt}
              hint={tSync.encryptHint}
              checked={encrypt}
              onChange={setEncrypt}
            />
            {!encrypt ? (
              <p className={styles.muted} data-testid="sync-plain-warning">
                {tSync.plainWarning}
              </p>
            ) : null}
            <TextField
              label={tSync.passphrase}
              hint={encrypt ? tSync.passphraseHint : tSync.passphraseJoinHint}
              type="password"
              autoComplete="off"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
            />
          </Step>
          {failure ? (
            <p role="alert" className={styles.error} data-testid="sync-failure">
              {tSync.failures[failure]}
            </p>
          ) : null}
          <Actions>
            {/* With the home network beside it, its pairing is the one primary: the own server is the folded
                alternative. Chosen as a tile, the form stands alone and „Verbinden“ is its primary. Once a server is
                connected, „Jetzt synchronisieren“ stays primary and the home network offers only a plain „switch“. */}
            <Button type="submit" variant={showHome ? 'secondary' : 'primary'} disabled={busy}>
              {busy ? tSync.connecting : tSync.connect}
            </Button>
            {failure === 'server-has-plain-data' || failure === 'vault-outdated' ? (
              <Button variant="danger" onClick={() => setConfirmReset(true)}>
                {tSync.resetServer}
              </Button>
            ) : null}
          </Actions>
        </form>
      )}
    </div>
  );

  const tiles: PathTile<SyncPath>[] = [
    {
      value: 'home',
      title: lanHub ? c.pathHomePc : c.pathHome,
      line: lan ? (lanHub ? c.pathHomeLinePc : c.pathHomeLine) : c.pathHomeLineWeb,
      badge: lan ? c.recommended : c.appOnly,
      picture: tidy ? undefined : <PathPicture path="home" />,
    },
    {
      value: 'server',
      title: c.pathServer,
      line: c.pathServerLine,
      picture: tidy ? undefined : <PathPicture path="server" />,
    },
    {
      value: 'later',
      title: c.pathLater,
      line: c.pathLaterLine,
      picture: tidy ? undefined : <PathPicture path="later" />,
    },
  ];

  return (
    <Card>
      <div className={styles.form}>
        {choosing ? (
          <PathTiles
            legend={c.choose}
            line={c.chooseLine}
            value={path}
            onChange={setPath}
            tiles={tiles}
            testId="sync-path"
          />
        ) : null}
        {showHome ? (
          <Suspense fallback={null}>
            {/* a PC paired with another hub PC shows the device side, like a phone */}
            {lanHub && status.via !== 'lanClient' ? <LanHubSection /> : <LanClientSection />}
          </Suspense>
        ) : null}
        {showServerFolded ? (
          <FoldedGroup
            id="server"
            section="sync"
            title={l.ownServer}
            current={[connected ? (status.server ?? '') : l.ownServerOff]}
            defaultOpen={joined}
          >
            {viaLan ? (
              <p className={styles.muted} data-testid="sync-server-blocked">
                {status.via === 'lanClient' ? l.serverBlockedPhone : l.serverBlocked}
              </p>
            ) : (
              serverBody
            )}
          </FoldedGroup>
        ) : null}
        {showServerOpen ? serverBody : null}
        {choosing && path === 'home' && !lan ? (
          <div className={styles.form} data-testid="sync-home-web">
            <p className={styles.muted}>{c.homeWeb}</p>
            <Actions>
              <Button
                variant="primary"
                onClick={() => {
                  setPath('server');
                  // the button goes with its note: keep the keyboard in the form that replaces it
                  requestAnimationFrame(() => urlField.current?.focus());
                }}
              >
                {c.homeWebAction}
              </Button>
            </Actions>
          </div>
        ) : null}
        {choosing && path === 'later' ? (
          <div className={styles.form} data-testid="sync-later">
            <p className={styles.muted}>{c.later}</p>
          </div>
        ) : null}
      </div>

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={tSync.resetTitle}
        footer={
          <>
            <Button onClick={() => setConfirmReset(false)}>{t.actions.cancel}</Button>
            <Button variant="danger" onClick={() => void resetAndConnect()}>
              {tSync.resetConfirm}
            </Button>
          </>
        }
      >
        <p>{tSync.resetText}</p>
      </Dialog>
    </Card>
  );
}

/**
 * The picture of a way (CONCEPT P2, it encodes the way): the PC and the phone inside a house, both tied to a server,
 * or this device alone with the other one only dashed. 120 × 72, tokens only, `aria-hidden` (the tile's words say it).
 */
function PathPicture({ path }: { path: SyncPath }) {
  const pc = (x: number, y: number, w = 34, h = 22) => (
    <g>
      <rect className={parts.artDevice} x={x} y={y} width={w} height={h} rx={3} />
      <path className={parts.artDetail} d={`M${x + w / 2 - 5} ${y + h + 4} h10`} />
      <path className={parts.artDetail} d={`M${x + w / 2} ${y + h} v4`} />
    </g>
  );
  const phone = (x: number, y: number, ghost = false) =>
    ghost ? (
      <rect className={parts.artGhost} x={x} y={y} width={13} height={24} rx={3} />
    ) : (
      <g>
        <rect className={parts.artDevice} x={x} y={y} width={13} height={24} rx={3} />
        <path className={parts.artDetail} d={`M${x + 5} ${y + 20} h3`} />
      </g>
    );
  return (
    <svg viewBox="0 0 120 72" width={120} height={72} focusable="false" data-path={path}>
      {path === 'home' ? (
        <>
          <path className={parts.artFrame} d="M12 32 L60 8 L108 32 M20 28 V64 H100 V28" />
          {pc(28, 36, 32, 20)}
          {phone(80, 36)}
          <path className={parts.artLink} d="M64 42 C68 36 73 36 77 42 M64 52 C68 58 73 58 77 52" />
        </>
      ) : path === 'server' ? (
        <>
          <rect className={parts.artDevice} x={46} y={6} width={28} height={20} rx={3} />
          <path className={parts.artDetail} d="M52 13 h16 M52 19 h10" />
          <path className={parts.artLink} d="M52 30 L32 40 M68 30 L92 38" />
          {pc(12, 42, 34, 20)}
          {phone(90, 42)}
        </>
      ) : (
        <>
          {pc(30, 18, 40, 26)}
          {phone(88, 24, true)}
        </>
      )}
    </svg>
  );
}
