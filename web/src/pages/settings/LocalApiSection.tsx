import { formatTimestamp } from '@/core/i18n/format';
import { useState } from 'react';
import { useApiBatches } from '@/core/dataapi/pending';
import { apiModules } from '@/core/dataapi/scope';
import { batchStatus, countRecords, undoImport } from '@/core/importer/batches';
import {
  createToken,
  DEFAULT_PORT,
  isExpired,
  MAX_PORT,
  MIN_PORT,
  revokeToken,
  updateConfig,
  useLocalApiConfig,
  type ApiToken,
  type Grant,
} from '@/core/localapi/config';
import { clearLog, lastUsed, useAccessLog } from '@/core/localapi/log';
import { buildApiPrompt } from '@/core/localapi/prompt';
import { useLocalApiStatus } from '@/core/localapi/service';
import { useModuleStates } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { availableManifests } from '@/core/modules/available';
import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import { tOnboarding } from '@/strings.onboarding';
import { tLocalApi } from '@/strings.localApi';
import { useUiStore } from '@/stores/ui';
import { Badge, Button, Card, Checkbox, Dialog, SelectField, Switch, TextField } from '@/ui';
import styles from './settings.module.css';

const EXPIRY_CHOICES = ['30', '90', '365', 'never'];
const dateTime = { format: (at: number | Date) => formatTimestamp(new Date(at).getTime()) };
const date = {
  format: (at: number | Date) => formatTimestamp(new Date(at).getTime(), { dateStyle: 'medium' }),
};

type Draft = { name: string; expiry: string; grants: Record<string, Grant>; autoCommit: boolean };
const emptyDraft = (): Draft => ({ name: '', expiry: '90', grants: {}, autoCommit: false });

/** Settings → "KI-Zugriff": switch, port, access tokens with rights, recent requests. */
export function LocalApiSection() {
  const status = useLocalApiStatus();
  const config = useLocalApiConfig();
  const log = useAccessLog();
  const batches = useApiBatches();
  const states = useModuleStates();
  const toast = useUiStore((s) => s.toast);
  const [port, setPort] = useState<string | undefined>();
  const [portError, setPortError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState('');
  const [shown, setShown] = useState<string | null>(null);
  const [pending, setPending] = useState<{ kind: 'revoke' | 'renew'; token: ApiToken } | null>(
    null,
  );

  if (status.state === 'unsupported') {
    return (
      <Card>
        <p className={styles.muted}>{tLocalApi.unsupported}</p>
      </Card>
    );
  }
  if (!config) return null;

  const modules = states ? apiModules(availableManifests(), states) : [];
  const used = lastUsed(log ?? []);
  const statusText = () => {
    if (status.state === 'error') return tLocalApi.startErrors[status.error ?? 'listen-failed'];
    const entry = tLocalApi.status[status.state];
    return typeof entry === 'function' ? entry(status.port ?? config.port) : entry;
  };

  async function applyPort() {
    const n = Number(port);
    if (!Number.isInteger(n) || n < MIN_PORT || n > MAX_PORT) {
      setPortError(tLocalApi.portInvalid);
      return;
    }
    setPortError('');
    await updateConfig({ port: n });
    setPort(undefined);
  }

  async function submitDraft() {
    if (!draft) return;
    if (!draft.name.trim()) return setDraftError(tLocalApi.nameMissing);
    if (!Object.values(draft.grants).some((g) => g.read || g.write))
      return setDraftError(tLocalApi.rightsMissing);
    const { token } = await createToken({
      name: draft.name,
      grants: draft.grants,
      expiresInDays: draft.expiry === 'never' ? null : Number(draft.expiry),
      autoCommit: draft.autoCommit,
    });
    setDraft(null);
    setShown(token);
  }

  async function confirmPending() {
    if (!pending) return;
    const { kind, token } = pending;
    setPending(null);
    await revokeToken(token.id);
    if (kind === 'revoke') {
      toast(tLocalApi.revoked);
      return;
    }
    const days =
      token.expiresAt === null
        ? null
        : Math.max(1, Math.round((token.expiresAt - token.createdAt) / 86_400_000));
    const created = await createToken({
      name: token.name,
      grants: token.grants,
      expiresInDays: days,
      autoCommit: token.autoCommit,
    });
    setShown(created.token);
  }

  const setGrant = (moduleId: string, key: keyof Grant, value: boolean) =>
    setDraft((d) =>
      d
        ? {
            ...d,
            grants: {
              ...d.grants,
              [moduleId]: { read: false, write: false, ...d.grants[moduleId], [key]: value },
            },
          }
        : d,
    );

  return (
    <Card>
      <div className={styles.form}>
        <p>{tLocalApi.intro}</p>
        <Switch
          label={tLocalApi.enable}
          hint={tLocalApi.enableHint}
          checked={config.enabled}
          onChange={(enabled) => void updateConfig({ enabled })}
        />
        <p>
          {tLocalApi.statusLabel}:{' '}
          <span role="status" className={status.state === 'error' ? styles.error : undefined}>
            {statusText()}
          </span>
        </p>
        <div className={styles.row}>
          <TextField
            label={tLocalApi.port}
            hint={tLocalApi.portHint}
            inputMode="numeric"
            value={port ?? String(config.port)}
            placeholder={String(DEFAULT_PORT)}
            onChange={(e) => setPort(e.target.value)}
          />
          {port !== undefined ? (
            <Button onClick={() => void applyPort()}>{tLocalApi.applyPort}</Button>
          ) : null}
        </div>
        {portError ? (
          <p className={styles.error} role="alert">
            {portError}
          </p>
        ) : null}

        <div className={styles.row}>
          <Button
            onClick={() =>
              void getPlatform()
                .clipboard.writeText(buildApiPrompt(config.port))
                .then(
                  () => toast(tLocalApi.promptCopied),
                  () => toast(t.dataApi.copyFailed),
                )
            }
          >
            {tLocalApi.copyPrompt}
          </Button>
          <span className={styles.muted}>{tLocalApi.copyPromptHint}</span>
        </div>

        <h3>{tLocalApi.tokens}</h3>
        {config.tokens.length === 0 ? <p className={styles.muted}>{tLocalApi.noTokens}</p> : null}
        <ul className={styles.providerList} aria-label={tLocalApi.tokens}>
          {config.tokens.map((token) => {
            const expired = isExpired(token);
            const last = used.get(token.id);
            return (
              <li key={token.id} className={styles.provider}>
                <div className={styles.providerHead}>
                  <span className={styles.providerTitle}>
                    {token.name}
                    {expired ? <Badge>{tLocalApi.expired}</Badge> : null}
                    {token.autoCommit ? <Badge tone="accent">{tLocalApi.autoCommit}</Badge> : null}
                  </span>
                  <span className={styles.row}>
                    <Button onClick={() => setPending({ kind: 'renew', token })}>
                      {tLocalApi.renew}
                    </Button>
                    <Button variant="danger" onClick={() => setPending({ kind: 'revoke', token })}>
                      {tLocalApi.revoke}
                    </Button>
                  </span>
                </div>
                <span className={styles.muted}>
                  {Object.entries(token.grants)
                    .map(
                      ([id, g]) =>
                        `${getManifest(id)?.name ?? id}: ${tLocalApi.rightsSummary(g.read, g.write)}`,
                    )
                    .join(' · ')}
                </span>
                <span className={styles.muted}>
                  {[
                    tLocalApi.created(date.format(token.createdAt)),
                    token.expiresAt === null
                      ? tLocalApi.never
                      : tLocalApi.expires(date.format(token.expiresAt)),
                    last === undefined
                      ? tLocalApi.unused
                      : tLocalApi.lastUsed(dateTime.format(last)),
                  ].join(' · ')}
                </span>
              </li>
            );
          })}
        </ul>
        <div className={styles.row}>
          <Button
            onClick={() => {
              setDraftError('');
              setDraft(emptyDraft());
            }}
          >
            {tLocalApi.newToken}
          </Button>
        </div>

        <h3>{tLocalApi.imports}</h3>
        {(batches ?? []).length === 0 ? (
          <p className={styles.muted}>{tLocalApi.noImports}</p>
        ) : (
          <ul className={styles.providerList} aria-label={tLocalApi.imports}>
            {(batches ?? []).slice(0, 10).map((b) => {
              const state = batchStatus(b);
              const manifest = getManifest(b.moduleId);
              return (
                <li key={b.id} className={styles.row}>
                  <span className={styles.muted}>
                    {dateTime.format(b.createdAt)} · {manifest?.name ?? b.moduleId} · {b.tokenName}{' '}
                    ·{' '}
                    {state === 'committed'
                      ? tLocalApi.importState.committed(countRecords(b))
                      : tLocalApi.importState[state]}
                  </span>
                  {state === 'committed' && manifest ? (
                    <Button
                      onClick={() =>
                        void undoImport(manifest, b.id).then(({ removed, kept }) =>
                          toast(tOnboarding.undone(removed, kept)),
                        )
                      }
                    >
                      {tOnboarding.undo}
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        <h3>{tLocalApi.log}</h3>
        {(log ?? []).length === 0 ? (
          <p className={styles.muted}>{tLocalApi.noLog}</p>
        ) : (
          <>
            <ul className={styles.providerList} aria-label={tLocalApi.log}>
              {(log ?? []).slice(0, 10).map((e, i) => (
                <li key={`${e.at}-${i}`} className={styles.muted}>
                  {dateTime.format(e.at)} · {e.token} · {e.method} {e.route}
                  {e.module ? ` (${getManifest(e.module)?.name ?? e.module})` : ''} · {e.status}
                  {e.count !== undefined ? ` · ${e.count}` : ''}
                </li>
              ))}
            </ul>
            <div className={styles.row}>
              <Button onClick={() => void clearLog()}>{tLocalApi.clearLog}</Button>
            </div>
          </>
        )}
      </div>

      <Dialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={tLocalApi.newToken}
        footer={
          <>
            <Button onClick={() => setDraft(null)}>{t.actions.cancel}</Button>
            <Button variant="primary" onClick={() => void submitDraft()}>
              {tLocalApi.create}
            </Button>
          </>
        }
      >
        {draft ? (
          <div className={styles.form}>
            <TextField
              label={tLocalApi.tokenName}
              hint={tLocalApi.tokenNameHint}
              value={draft.name}
              data-autofocus
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            <SelectField
              label={tLocalApi.expiry}
              value={draft.expiry}
              onChange={(e) => setDraft({ ...draft, expiry: e.target.value })}
            >
              {EXPIRY_CHOICES.map((c) => (
                <option key={c} value={c}>
                  {c === 'never' ? tLocalApi.expiryNever : tLocalApi.expiryDays(Number(c))}
                </option>
              ))}
            </SelectField>
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>{tLocalApi.rights}</legend>
              <p className={styles.muted}>{tLocalApi.rightsHint}</p>
              {modules.length === 0 ? <p className={styles.muted}>{tLocalApi.noModules}</p> : null}
              {modules.map((m) => (
                <div key={m.id} className={styles.row}>
                  <span style={{ minWidth: '10rem' }}>{m.name}</span>
                  <Checkbox
                    label={tLocalApi.read}
                    aria-label={`${m.name}: ${tLocalApi.read}`}
                    checked={draft.grants[m.id]?.read ?? false}
                    onChange={(e) => setGrant(m.id, 'read', e.target.checked)}
                  />
                  <Checkbox
                    label={tLocalApi.write}
                    aria-label={`${m.name}: ${tLocalApi.write}`}
                    checked={draft.grants[m.id]?.write ?? false}
                    onChange={(e) => setGrant(m.id, 'write', e.target.checked)}
                  />
                </div>
              ))}
            </fieldset>
            <Checkbox
              label={tLocalApi.autoCommit}
              checked={draft.autoCommit}
              onChange={(e) => setDraft({ ...draft, autoCommit: e.target.checked })}
            />
            {draft.autoCommit ? (
              <p className={styles.error}>{tLocalApi.autoCommitWarning}</p>
            ) : null}
            {draftError ? (
              <p className={styles.error} role="alert">
                {draftError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={shown !== null}
        onClose={() => setShown(null)}
        title={tLocalApi.newToken}
        footer={
          <Button variant="primary" onClick={() => setShown(null)}>
            {tLocalApi.done}
          </Button>
        }
      >
        <div className={styles.form}>
          <p>{tLocalApi.shownOnce}</p>
          <code data-testid="new-token" style={{ wordBreak: 'break-all', userSelect: 'all' }}>
            {shown}
          </code>
          <p className={styles.muted}>{tLocalApi.shownOnceHint}</p>
          <div className={styles.row}>
            <Button
              onClick={() => {
                if (!shown) return;
                void getPlatform()
                  .clipboard.writeSensitive(shown, 60_000)
                  .then(() => toast(tLocalApi.copied));
              }}
            >
              {tLocalApi.copy}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.kind === 'renew' ? tLocalApi.renew : tLocalApi.revoke}
        footer={
          <>
            <Button onClick={() => setPending(null)}>{t.actions.cancel}</Button>
            <Button variant="danger" onClick={() => void confirmPending()}>
              {pending?.kind === 'renew' ? tLocalApi.renew : tLocalApi.revoke}
            </Button>
          </>
        }
      >
        <p>
          {pending
            ? pending.kind === 'renew'
              ? tLocalApi.renewConfirm(pending.token.name)
              : tLocalApi.revokeConfirm(pending.token.name)
            : null}
        </p>
      </Dialog>
    </Card>
  );
}
