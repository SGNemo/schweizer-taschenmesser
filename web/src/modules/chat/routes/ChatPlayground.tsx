import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { findModel, findModelByFile } from '@/core/ai/local/catalogue';
import { getLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import type { Stored } from '@/core/db/types';
import { getPlatform } from '@/core/platform';
import { deleteWithUndo } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { tChat } from '@/strings.chat';
import {
  Button,
  EmptyState,
  Icon,
  ItemList,
  ItemRow,
  PageAction,
  PageHeader,
  RowMenu,
  SkeletonRows,
  SplitView,
  Tabs,
  useFormDraft,
  useSplitView,
} from '@/ui';
import { ChatTabs } from '../components/ChatTabs';
import { ProfileForm, type ProfileFormErrors } from '../components/ProfileForm';
import { ProfileTryOut } from '../components/ProfileTryOut';
import { useTryOut, type TryOut } from '../components/useTryOut';
import {
  baseModelOf,
  blankProfile,
  draftOf,
  incompleteExamples,
  listProfiles,
  newProfileChat,
  ownParamsError,
  profileOfDraft,
  samplingOfDraft,
  type ProfileDraft,
} from '../profile';
import { profileRepo } from '../repo';
import type { Profile } from '../schema';
import styles from './ChatPlayground.module.css';

const LIST = '/chat/playground';
const editorPath = (id: string) => `${LIST}?profile=${encodeURIComponent(id)}`;
/** Split from 1200 px (the concept's width): form left, try-out right; narrower two tabs. */
const WIDE = '(min-width: 1200px)';

/**
 * Chat → Profile (`/chat/playground`, `?profile=<id|new>`): personal profiles of the built-in model – list, create,
 * edit, delete, try (with the base model beside it). PC app only: a browser or phone gets one note, no form.
 */
export default function ChatPlayground() {
  const [params] = useSearchParams();
  const status = useLocalModel((s) => s.status);
  const error = useLocalModel((s) => s.error);
  const supported = getPlatform().localModel.supported;
  useEffect(() => {
    if (supported) void useLocalModel.getState().refresh();
  }, [supported]);
  const p = tChat.playground;
  const id = params.get('profile');
  // Above the editor: an answer stays when a new profile is saved (the editor remounts on its new id).
  const tryOut = useTryOut();
  // Answers belong to the profile they were asked for: another profile starts empty (a new one keeps them on saving).
  const shownId = useRef(id);
  const { reset } = tryOut;
  useEffect(() => {
    if (id !== shownId.current && shownId.current !== 'new') reset();
    shownId.current = id;
  }, [id, reset]);

  // Browser, phone, a build without the runtime: no form (profiles run in the PC app only).
  if (!supported || status?.unavailable || (!status && error)) {
    return (
      <div className={styles.page} data-testid="playground">
        <PageHeader title={tChat.title} views={<ChatTabs value="playground" />} />
        <p className={styles.lead} data-testid="playground-no-runtime">
          {p.noRuntime}
        </p>
      </div>
    );
  }
  if (!id) return <ProfileListPage />;
  return <EditorLoader id={id} tryOut={tryOut} />;
}

function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className={styles.back} data-testid="playground-back">
      <Icon name="chevronLeft" size={18} />
      {label}
    </Link>
  );
}

function ProfileListPage() {
  const p = tChat.playground;
  const navigate = useNavigate();
  const profiles = useLiveQuery(() => listProfiles(), []);
  const create = () => void navigate(editorPath('new'));

  async function remove(profile: Stored<Profile>) {
    await deleteWithUndo(() => profileRepo.remove(profile.id), p.deleted);
  }

  return (
    <div className={styles.page} data-testid="playground">
      <PageHeader title={tChat.title} views={<ChatTabs value="playground" />}>
        {profiles?.length ? (
          <PageAction short={p.newProfile} onClick={create} testId="playground-new">
            {p.newProfile}
          </PageAction>
        ) : null}
      </PageHeader>
      <p className={styles.lead}>{p.lead}</p>
      {!profiles ? (
        <SkeletonRows />
      ) : profiles.length === 0 ? (
        <EmptyState title={p.empty} testId="playground-empty">
          <Button variant="primary" data-testid="playground-new" onClick={create}>
            {p.newProfile}
          </Button>
        </EmptyState>
      ) : (
        <ItemList label={p.list}>
          {profiles.map((profile) => (
            <ItemRow
              key={profile.id}
              rowKey={profile.id}
              title={profile.name}
              meta={p.rowMeta(
                baseModelOf(profile)?.label ?? profile.baseModel,
                profile.examples.length,
                p.presets[profile.preset] ?? profile.preset,
              )}
              link={{ to: editorPath(profile.id), hint: p.open }}
              onDelete={() => void remove(profile)}
              menuLabel={p.more}
              menu={[
                {
                  id: 'delete',
                  label: p.delete,
                  danger: true,
                  onSelect: () => void remove(profile),
                },
              ]}
            />
          ))}
        </ItemList>
      )}
    </div>
  );
}

/** Reads the profile (`new` = a blank one on the device's model), then mounts the editor once with its values. */
function EditorLoader({ id, tryOut }: { id: string; tryOut: TryOut }) {
  const p = tChat.playground;
  const row = useLiveQuery(
    async () => (id === 'new' ? null : ((await profileRepo.get(id)) ?? null)),
    [id],
  );
  if (id !== 'new' && row === undefined) return <SkeletonRows />;
  if (id !== 'new' && !row) {
    return (
      <div className={styles.page} data-testid="playground">
        <BackLink to={LIST} label={p.backToList} />
        <PageHeader title={p.title} />
        <p className={styles.lead} data-testid="playground-not-found">
          {p.notFound}
        </p>
      </div>
    );
  }
  const start: Profile =
    row ??
    blankProfile(
      findModelByFile(getLocalPrefs().file)?.id ?? findModel('qwen3.5-2b')?.id ?? 'qwen3.5-2b',
    );
  return <ProfileEditor key={id} saved={row ?? undefined} start={start} tryOut={tryOut} />;
}

function ProfileEditor({
  saved,
  start,
  tryOut,
}: {
  saved?: Stored<Profile>;
  start: Profile;
  tryOut: TryOut;
}) {
  const p = tChat.playground;
  const navigate = useNavigate();
  const toast = useUiStore((s) => s.toast);
  const wide = useSplitView(WIDE);
  const [tab, setTab] = useState<'setup' | 'try'>('setup');
  const [menuOpen, setMenuOpen] = useState(false);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  // The typed values survive a trip to the models page and back (memory only, `useFormDraft`).
  const initial = draftOf(start);
  const form = useFormDraft<ProfileDraft>(`chat-profile:${saved?.id ?? 'new'}`, initial);
  const draft = form.values;
  const [stored, setStored] = useState<ProfileDraft>(initial);

  // Compared as they would be stored: „0,7“ and „0.7“, a trailing space or an empty pair are no unsaved change; a
  // half filled pair is (saving refuses it until it is complete).
  const dirty =
    !saved ||
    incompleteExamples(draft).length > 0 ||
    JSON.stringify(profileOfDraft(draft)) !== JSON.stringify(profileOfDraft(stored));
  const asProfile = profileOfDraft(draft);
  const param = ownParamsError(samplingOfDraft(draft));
  const title = saved ? saved.name : p.newTitle;

  function set<K extends keyof ProfileDraft>(field: K, value: ProfileDraft[K]) {
    form.set(field, value);
    // A fixed field drops its error at once; the others stay until the next save.
    if (field === 'name' && errors.name) setErrors((e) => ({ ...e, name: undefined }));
  }

  async function save() {
    const incomplete = incompleteExamples(draft);
    const next: ProfileFormErrors = {
      ...(draft.name.trim() ? {} : { name: p.nameMissing }),
      ...(param ? { param } : {}),
      ...(incomplete.length ? { incomplete } : {}),
    };
    setErrors(next);
    if (next.name || next.param || next.incomplete) {
      // On the narrow screen the error may sit on the other tab.
      setTab('setup');
      return;
    }
    const profile = profileOfDraft(draft);
    if (saved) {
      await profileRepo.update(saved.id, {
        ...profile,
        // A number cleared in the form is cleared in the row too.
        sampling: profile.sampling,
        contextOptions: profile.contextOptions,
      });
      setStored(draftOf(profile));
      form.clear();
      toast(p.saved, undefined, 'check');
      return;
    }
    const row = await profileRepo.create(profile);
    form.clear();
    toast(p.saved, undefined, 'check');
    void navigate(editorPath(row.id), { replace: true });
  }

  async function openInChat() {
    if (!saved) return;
    const thread = await newProfileChat(saved, tChat.newChat);
    void navigate(`/chat?t=${encodeURIComponent(thread.id)}`);
  }

  async function remove() {
    if (!saved) return;
    tryOut.cancel();
    await deleteWithUndo(() => profileRepo.remove(saved.id), p.deleted);
    form.clear();
    void navigate(LIST, { replace: true });
  }

  const formPane = (
    <section aria-label={p.tabSetup} className={styles.pane} data-testid="profile-form">
      <ProfileForm
        draft={draft}
        set={set}
        errors={errors}
        dirty={dirty}
        saved={!!saved}
        onSave={save}
        onUseInChat={() => void openInChat()}
      />
    </section>
  );
  const tryPane = (
    <ProfileTryOut
      profile={asProfile}
      base={baseModelOf(asProfile)}
      paramError={param ? (p.params[param] ?? param) : undefined}
      tryOut={tryOut}
    />
  );

  return (
    <div className={styles.page} data-testid="playground-editor">
      <BackLink to={LIST} label={p.backToList} />
      <PageHeader title={title}>
        {saved ? (
          <RowMenu
            label={p.more}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            items={[{ id: 'delete', label: p.delete, danger: true, onSelect: () => void remove() }]}
          />
        ) : null}
      </PageHeader>
      <p className={styles.lead}>{p.lead}</p>
      {wide ? (
        <SplitView enabled aside={tryPane} asideLabel={p.tabTry}>
          {formPane}
        </SplitView>
      ) : (
        <>
          <Tabs
            label={p.tabs}
            value={tab}
            options={[
              { value: 'setup', label: p.tabSetup },
              { value: 'try', label: p.tabTry },
            ]}
            onChange={setTab}
          />
          {tab === 'setup' ? formPane : tryPane}
        </>
      )}
    </div>
  );
}
