import {
  clearVaultEntry,
  HANDOFF_PARAM,
  peekVaultEntry,
  vaultEntryVersion,
} from '@/core/handoff/vaultEntry';
import { compareText } from '@/core/i18n/format';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { getPlatform } from '@/core/platform';
import { holdScreenGuard } from '@/core/security/screen';
import { primeClipboardTime } from '../copy';
import { tOnboarding } from '@/strings.onboarding';
import {
  Button,
  EmptyState,
  Icon,
  ItemList,
  ItemRow,
  PageHeader,
  RowMenu,
  Segmented,
  SplitView,
  TextField,
  useSplitView,
} from '@/ui';
import { BridgeDialog, PairingDialog } from '../components/BridgeDialog';
import { AuditDialog } from '../components/AuditDialog';
import { EmergencySheet } from '../components/EmergencySheet';
import { EntryDetail, EntryPanel } from '../components/EntryDetail';
import { MonogramTile } from '../components/MonogramTile';
import { AccountsHead } from '../components/AccountsHead';
import { SignatureMark } from '@/ui/identity';
import { EntryForm, type EntryTarget } from '../components/EntryForm';
import { GeneratorDialog } from '../components/GeneratorDialog';
import { LockScreen } from '../components/LockScreen';
import { ResetVaultDialog } from '../components/ResetVaultDialog';
import { SetupScreen } from '../components/SetupScreen';
import { ToolsDialog } from '../components/ToolsDialog';
import { useEntries, useHeaderState } from '../hooks';
import { useSession } from '../session';
import { preloadStrength } from '../strength';
import { deleteEntry, lockVault, type DecryptedEntry } from '../vault';
import styles from '../accounts.module.css';
import { tAccounts } from '@/strings.accounts';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchEntries(
  entries: readonly DecryptedEntry[],
  query: string,
  group: string = 'all',
): DecryptedEntry[] {
  entries = entries.filter(
    (e) => group === 'all' || (group === '*fav' ? e.data.favorite : e.data.tags.includes(group)),
  );
  const q = fold(query.trim());
  const shown = q
    ? entries.filter((e) => {
        const d = e.data;
        return fold([d.title, d.username, d.url, d.notes, ...d.tags].join('\n')).includes(q);
      })
    : [...entries];
  return shown.sort(
    (a, b) =>
      Number(b.data.favorite) - Number(a.data.favorite) || compareText(a.data.title, b.data.title),
  );
}

export default function AccountsPage() {
  const header = useHeaderState();
  const session = useSession((s) => s.session);

  // No screenshots / app-switcher preview of the vault (Android FLAG_SECURE; a no-op elsewhere). A hold, so
  // leaving the vault keeps the guard on when "Bildschirmschutz: überall" is set.
  useEffect(() => holdScreenGuard(), []);
  // The clipboard time is read here, so a copy never waits for the database (`copy.ts`).
  useEffect(() => void primeClipboardTime().catch(() => undefined), []);

  // The strength dictionaries are not precached: fetch them once in the background (offline later).
  useEffect(() => {
    const timer = setTimeout(preloadStrength, 1500);
    return () => clearTimeout(timer);
  }, []);

  if (!header) return <PageHeader title={tAccounts.title} />;
  return (
    <>
      {/* Locked, the door stands in the lock screen's column, so the head holds only the title. */}
      {header.state === 'ready' && session.status === 'unlocked' ? <AccountsHead /> : null}
      {/* The open vault brings its own head: the one action and the "⋯" menu. */}
      {header.state === 'ready' && session.status === 'unlocked' ? null : (
        <PageHeader title={tAccounts.title} />
      )}
      {header.state === 'none' ? <SetupScreen /> : null}
      {header.state === 'corrupt' ? <CorruptVault /> : null}
      {header.state === 'ready' && session.status === 'locked' ? <LockScreen /> : null}
      {header.state === 'ready' && session.status === 'unlocked' ? <Unlocked /> : null}
    </>
  );
}

/** A vault that cannot be read: nothing opens it, so the one way on is a reset (it deletes, never decrypts). */
function CorruptVault() {
  const [resetting, setResetting] = useState(false);
  return (
    <div className={styles.center}>
      <p role="alert">{tAccounts.lock.corrupt}</p>
      <Button variant="danger" onClick={() => setResetting(true)}>
        {tAccounts.reset.open}
      </Button>
      <ResetVaultDialog open={resetting} onClose={() => setResetting(false)} />
    </div>
  );
}

function Unlocked() {
  const data = useEntries();
  const [query, setQuery] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  // `?handoff=1`: a tool (anonymous persona) handed over a new entry; the form opens with it filled in. It is
  // only read here (and forgotten right below), never stored; saving works like for any entry. Also works when
  // this page is already open: a new offer has a new version.
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<EntryTarget>(null);
  const [takenVersion, setTakenVersion] = useState(-1);
  const handoffFlag = params.get(HANDOFF_PARAM) === '1';
  const handed = handoffFlag ? peekVaultEntry() : undefined;
  if (handed && vaultEntryVersion() !== takenVersion) {
    setTakenVersion(vaultEntryVersion());
    setForm({ draft: true, prefill: handed });
  }
  useEffect(() => {
    if (!handoffFlag) return;
    clearVaultEntry();
    const next = new URLSearchParams(params);
    next.delete(HANDOFF_PARAM);
    setParams(next, { replace: true });
  }, [handoffFlag, params, setParams]);
  // `?tools=1` (setup "Umzug": Bitwarden): open import & export right away.
  const [tools, setTools] = useState(params.get('tools') === '1');
  const [generator, setGenerator] = useState(false);
  const [bridge, setBridge] = useState(false);
  const [audit, setAudit] = useState(false);
  const [emergency, setEmergency] = useState(false);
  const [group, setGroup] = useState('all');
  const searchBox = useRef<HTMLInputElement>(null);
  // `?find=n` (vault search key): focus the search field.
  const find = params.get('find');
  useEffect(() => {
    if (find) searchBox.current?.focus();
  }, [find]);
  // Wide screens: list and detail side by side (same detail content, just not in a dialog).
  const panel = useSplitView();

  const shown = useMemo(
    () => searchEntries(data?.entries ?? [], query, group),
    [data, query, group],
  );
  const tags = useMemo(
    () => [...new Set((data?.entries ?? []).flatMap((e) => e.data.tags))].sort(compareText),
    [data],
  );
  const hasFavorites = (data?.entries ?? []).some((e) => e.data.favorite);
  const detail = data?.entries.find((e) => e.id === detailId) ?? null;

  const [menu, setMenu] = useState(false);
  if (!data) return <PageHeader title={tAccounts.title} />;
  const none = data.entries.length === 0;
  return (
    <>
      <PageHeader title={tAccounts.title}>
        {/* QA 7 (HD3): the head holds only the ⋯ beside the gear – deliberately no main action, no page action, no
            figure: the vault is no target of the plus or the palette (`exclusion.test.ts`). The ⋯ starts with
            „Sperren“; locking also stays one click beside the state in the page (`AccountsHead`). */}
        <RowMenu
          label={tOnboarding.pageMenu}
          open={menu}
          onOpenChange={setMenu}
          items={[
            { id: 'lock', label: tAccounts.lock.lockNow, onSelect: lockVault },
            {
              id: 'generator',
              label: tAccounts.generator.newPassword,
              onSelect: () => setGenerator(true),
            },
            { id: 'audit', label: tAccounts.audit.open, onSelect: () => setAudit(true) },
            { id: 'tools', label: tAccounts.tools.open, onSelect: () => setTools(true) },
            {
              id: 'emergency',
              label: tAccounts.emergency.open,
              onSelect: () => setEmergency(true),
            },
            ...(getPlatform().vaultBridge.supported
              ? [
                  {
                    id: 'bridge',
                    label: tAccounts.bridge.open,
                    onSelect: () => setBridge(true),
                  },
                ]
              : []),
          ]}
        />
      </PageHeader>
      {/* The search stays while the vault is empty: the vault search key leads to it. */}
      <div className={styles.filters}>
        <div className={styles.searchRow}>
          <TextField
            label={tAccounts.search}
            labelHidden
            placeholder={tAccounts.search}
            type="search"
            ref={searchBox}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {/* A plain button in the page, never in the head and never the page action (see above). While the vault is
              empty, the empty state holds the one filled step. */}
          <Button variant={none ? 'secondary' : 'primary'} onClick={() => setForm({ draft: true })}>
            <Icon name="plus" size={18} />
            {tAccounts.add}
          </Button>
        </div>
        {tags.length > 0 || hasFavorites ? (
          <Segmented
            label={tAccounts.groups.label}
            value={group}
            onChange={setGroup}
            options={[
              { value: 'all', label: tAccounts.groups.all },
              ...(hasFavorites ? [{ value: '*fav', label: tAccounts.groups.favorites }] : []),
              ...tags.map((tag) => ({ value: tag, label: tag })),
            ]}
          />
        ) : null}
      </div>
      {data.broken.length > 0 ? (
        <div className={styles.banner} role="status">
          <p className={styles.notice}>{tAccounts.undecryptable(data.broken.length)}</p>
          <Button
            variant="danger"
            onClick={() => void Promise.all(data.broken.map((b) => deleteEntry(b.id)))}
          >
            {tAccounts.removeBroken}
          </Button>
        </div>
      ) : null}
      <SplitView
        enabled={panel && !none}
        asideLabel={tAccounts.detail}
        aside={
          detail ? (
            <EntryPanel
              entry={detail}
              onClose={() => setDetailId(null)}
              onEdit={(entry) => setForm(entry)}
            />
          ) : (
            <EmptyState
              title={tAccounts.pickEntry}
              testId="accounts-empty"
              motif={<SignatureMark id="vaultDoor" size={64} />}
            />
          )
        }
      >
        {shown.length === 0 ? (
          <EmptyState
            title={none ? tAccounts.empty : tAccounts.emptyFiltered}
            testId="accounts-empty"
            motif={<SignatureMark id="vaultDoor" size={64} />}
          >
            {none ? (
              <Button variant="primary" onClick={() => setForm({ draft: true })}>
                {tAccounts.addFirst}
              </Button>
            ) : null}
          </EmptyState>
        ) : (
          <ItemList label={tAccounts.title}>
            {shown.map((e) => (
              <ItemRow
                key={e.id}
                title={e.data.title}
                lead={<MonogramTile title={e.data.title} />}
                meta={e.data.username || undefined}
                current={panel && detailId === e.id}
                onOpen={() => setDetailId(e.id)}
              />
            ))}
          </ItemList>
        )}
      </SplitView>
      <EntryDetail
        entry={panel ? null : detail}
        onClose={() => setDetailId(null)}
        onEdit={(entry) => {
          setDetailId(null);
          setForm(entry);
        }}
      />
      <EntryForm target={form} onClose={() => setForm(null)} onSaved={(id) => setDetailId(id)} />
      <GeneratorDialog
        open={generator}
        onClose={() => setGenerator(false)}
        onSaveAs={(password) => {
          setGenerator(false);
          setForm({ draft: true, password });
        }}
      />
      <AuditDialog
        open={audit}
        onClose={() => setAudit(false)}
        entries={data.entries}
        onOpenEntry={setDetailId}
      />
      <EmergencySheet
        open={emergency}
        onClose={() => setEmergency(false)}
        entryCount={data.entries.length}
        onBackup={() => setTools(true)}
      />
      <BridgeDialog open={bridge} onClose={() => setBridge(false)} />
      <PairingDialog />
      <ToolsDialog open={tools} onClose={() => setTools(false)} entries={data.entries} />
    </>
  );
}
