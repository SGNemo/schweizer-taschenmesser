import { formatTimestamp, DATE_TIME_NUMERIC } from '@/core/i18n/format';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { settingsPath } from '@/core/settings/registry/paths';
import {
  aboutInfoNow,
  knownAboutInfo,
  versionLabel,
  warmAboutInfo,
  type AboutInfo,
} from '@/core/about/info';
import { diagnosticsText, saveDiagnostics } from '@/core/diagnostics/export';
import { hasReportMail } from '@/core/diagnostics/config';
import { reportBug, reportByMail } from '@/core/diagnostics/report';
import { NoReadAid } from '@/core/text/ReadableText';
import { tDiag } from '@/strings.diagnostics';
import { getPlatform } from '@/core/platform';
import { resetDevice } from '@/core/reset/device';
import { checkForUpdate, useUpdateStore } from '@/core/update/controller';
import { parseReleaseNotes } from '@/core/changelog/notes';
import { useLang } from '@/core/i18n/lang';
import { ReleaseNotes } from '@/layout/ReleaseNotes';
import { ChangelogList } from './ChangelogList';
import { getLastCheckAt } from '@/core/update/prefs';
import { t } from '@/strings';
import { tAbout } from '@/strings.about';
import { useUiStore } from '@/stores/ui';
import {
  Button,
  DangerZone,
  Dialog,
  Logo,
  SettingRow,
  SettingsGroup,
  DoubleConfirmDialog,
  Checkbox,
} from '@/ui';
import { SupporterBadge } from '@/layout/SupporterBadge';
import styles from './settings.module.css';

/**
 * The facts of this installation, read once per session (version, build, platform and data folder do not change while
 * the app runs). The section never waits for them (fix "Über Nemo lädt lange", 2026-12): what the build knows (version,
 * build, channel, platform) shows at once, the rest ("Installation", the data folder) fills rows that are already
 * there, so nothing moves. The read starts when the settings open (`warmAboutInfo`), so it is mostly done by the
 * time "Über Nemo" is.
 */
function useAboutInfo(): AboutInfo | undefined {
  const [info, setInfo] = useState(knownAboutInfo);
  useEffect(() => {
    if (info) return;
    let live = true;
    void warmAboutInfo().then((read) => live && read && setInfo(read));
    return () => {
      live = false;
    };
  }, [info]);
  return info;
}

function Value({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <strong data-testid={testId} className={styles.value}>
      {children}
    </strong>
  );
}

/** Logo, name and the facts of this installation (version, build, platform, data folder, licence). */
export function AboutSection() {
  const info = useAboutInfo();
  const now = aboutInfoNow();
  const navigate = useNavigate();
  const toast = useUiStore((s) => s.toast);
  return (
    <SettingsGroup id="about" title={tAbout.title}>
      <div className={styles.about}>
        <Logo size={64} title={t.appName} />
        <div>
          <p className={styles.aboutName}>{t.appName}</p>
          <p>{tAbout.tagline}</p>
          <SupporterBadge placement="about" />
        </div>
      </div>
      <SettingRow
        id="about--support"
        label={t.supporter.aboutRow.label}
        description={t.supporter.aboutRow.description}
      >
        <Button onClick={() => void navigate(settingsPath('ueber', 'supporter'))}>
          {t.supporter.aboutRow.open}
        </Button>
      </SettingRow>
      <SettingRow id="about--version" label={tAbout.version}>
        <Value testId="about-version">{versionLabel(info ?? now)}</Value>
      </SettingRow>
      {now.commit || now.buildDate ? (
        <SettingRow id="about--build" label={tAbout.build}>
          <Value>
            {[now.buildDate, now.commit && `${tAbout.commit} ${now.commit}`]
              .filter(Boolean)
              .join(' · ')}
          </Value>
        </SettingRow>
      ) : null}
      <SettingRow id="about--channel" label={tAbout.channel}>
        <Value>{now.channel === 'dev' ? tAbout.channelDev : tAbout.channelStable}</Value>
      </SettingRow>
      <SettingRow id="about--platform" label={tAbout.platform}>
        <Value>{tAbout.platforms[now.platform]}</Value>
      </SettingRow>
      <SettingRow id="about--install" label={tAbout.install}>
        <Value testId="about-install">{info ? tAbout.installKinds[info.installKind] : '…'}</Value>
      </SettingRow>
      {/* The row stands on the desktop from the start (its path comes a moment later); elsewhere there is none. */}
      {now.platform === 'desktop' && (!info || info.dataDir) ? (
        <SettingRow id="about--dataDir" label={tAbout.dataDir} description={info?.dataDir ?? '…'}>
          <Button
            disabled={!info?.dataDir}
            onClick={() =>
              void getPlatform()
                .desktop.openDataDir()
                .catch(() => toast(tAbout.openDataDirFailed))
            }
          >
            {tAbout.openDataDir}
          </Button>
        </SettingRow>
      ) : null}
      <SettingRow id="about--license" label={tAbout.license}>
        <Value>{tAbout.licenseValue}</Value>
      </SettingRow>
    </SettingsGroup>
  );
}

function Notes({ markdown }: { markdown: string }) {
  const lang = useLang();
  const { blocks } = parseReleaseNotes(markdown, lang);
  if (blocks.length === 0) return <p className={styles.muted}>{tAbout.updates.none}</p>;
  return <ReleaseNotes blocks={blocks} />;
}

/** Last update check, "check now" and the changes of this and the available version (collapsed). */
export function AboutUpdatesSection() {
  const platform = getPlatform();
  const state = useUpdateStore((s) => s.state);
  const [last, setLast] = useState<number | undefined>();
  useEffect(() => {
    void getLastCheckAt().then(setLast);
  }, [state]);
  const info = useAboutInfo();
  return (
    <SettingsGroup id="about-updates" title={tAbout.updates.title}>
      {platform.updater.supported ? (
        <SettingRow
          id="about-updates--check"
          label={tAbout.updates.lastCheck}
          description={last ? formatTimestamp(last, DATE_TIME_NUMERIC) : tAbout.updates.never}
        >
          <Button
            onClick={() => void checkForUpdate({ manual: true })}
            disabled={state.phase === 'checking' || state.phase === 'installing'}
          >
            {t.update.settings.checkNow}
          </Button>
        </SettingRow>
      ) : (
        <SettingRow label={t.update.title} description={tAbout.updates.browser} />
      )}
      {state.phase === 'available' ? (
        <details className={styles.details}>
          <summary>{tAbout.updates.available(state.info.version)}</summary>
          <Notes markdown={state.info.notes} />
        </details>
      ) : null}
      <ChangelogList version={info?.version ?? aboutInfoNow().version} />
    </SettingsGroup>
  );
}

const REPO = 'https://github.com/SGNemo/schweizer-taschenmesser';
const LINKS = [
  { key: 'repo', url: REPO },
  { key: 'releases', url: `${REPO}/releases` },
  { key: 'changelog', url: `${REPO}/blob/main/CHANGELOG.md` },
  { key: 'docs', url: `${REPO}/tree/main/docs/user` },
  { key: 'bugs', url: `${REPO}/issues/new/choose` },
] as const;

export function LinksSection() {
  return (
    <SettingsGroup id="links" title={tAbout.links.title} plain>
      {LINKS.map((l) => (
        <SettingRow key={l.key} id={`links--${l.key}`} label={tAbout.links[l.key]}>
          <Button onClick={() => void getPlatform().app.openUrl(l.url)}>{tAbout.links.open}</Button>
        </SettingRow>
      ))}
    </SettingsGroup>
  );
}

export function DiagnosticsSection() {
  const toast = useUiStore((s) => s.toast);
  const d = tDiag.use();
  const [text, setText] = useState<string | undefined>();
  const [open, setOpen] = useState(false);
  return (
    <SettingsGroup id="diagnostics" title={d.title} plain>
      <SettingRow
        id="diagnostics--export"
        label={d.export.label}
        description={d.export.description}
      >
        <Button
          onClick={() => {
            setText(undefined);
            setOpen(true);
            void diagnosticsText().then(setText);
          }}
        >
          {d.export.label}
        </Button>
      </SettingRow>
      <SettingRow
        id="diagnostics--report"
        label={d.report.label}
        description={d.report.description}
      >
        <Button onClick={() => void reportBug()}>{d.report.label}</Button>
        {hasReportMail() && <Button onClick={() => void reportByMail()}>{d.report.mail}</Button>}
      </SettingRow>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={d.export.previewTitle}
        size="wide"
        footer={
          <>
            <Button onClick={() => setOpen(false)}>{d.export.cancel}</Button>
            <Button
              variant="primary"
              disabled={text === undefined}
              onClick={() =>
                void saveDiagnostics(text ?? '').then((r) => {
                  if (r === 'saved') {
                    toast(d.export.saved);
                    setOpen(false);
                  }
                })
              }
            >
              {d.export.save}
            </Button>
          </>
        }
      >
        <p>{d.export.previewHint}</p>
        <p>{d.export.fileLanguageNote}</p>
        <NoReadAid>
          <pre className={styles.diagPreview} data-testid="diagnostics-preview" tabIndex={0}>
            {text ?? d.export.loading}
          </pre>
        </NoReadAid>
      </Dialog>
    </SettingsGroup>
  );
}

/** Irreversible: removes all local data. Typed confirmation, nothing happens before it. */
export function DeviceResetSection() {
  const [open, setOpen] = useState(false);
  const [models, setModels] = useState(false);
  const [wiping, setWiping] = useState(false);
  const { kind, localModel } = getPlatform();
  return (
    <SettingsGroup id="device-reset" title={tAbout.reset.title}>
      <DangerZone on="page">
        <SettingRow
          id="device-reset--all"
          label={tAbout.reset.label}
          description={tAbout.reset.description}
        >
          <Button variant="danger" onClick={() => setOpen(true)}>
            {tAbout.reset.label}
          </Button>
        </SettingRow>
      </DangerZone>
      <DoubleConfirmDialog
        open={open}
        onClose={() => {
          setOpen(false);
          setModels(false);
        }}
        title={tAbout.reset.dialogTitle}
        confirmLabel={tAbout.reset.confirm}
        onConfirm={async () => {
          setWiping(true);
          // The page reloads at the end; on an error the dialog stays usable.
          try {
            await resetDevice(undefined, { models });
          } finally {
            setWiping(false);
          }
        }}
      >
        <p>{tAbout.reset.warning}</p>
        <p>{tAbout.reset.alsoAll}</p>
        {kind === 'desktop' && (
          <>
            <p>{tAbout.reset.alsoDesktop}</p>
            <ul>
              {tAbout.reset.alsoDesktopItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p>{tAbout.reset.pcCare}</p>
          </>
        )}
        {kind === 'android' && <p>{tAbout.reset.alsoAndroid}</p>}
        {kind === 'desktop' && localModel.supported && (
          <Checkbox
            label={tAbout.reset.models}
            description={tAbout.reset.modelsHint}
            checked={models}
            onChange={(e) => setModels(e.target.checked)}
          />
        )}
        <p role="status">{wiping ? tAbout.reset.busy : ''}</p>
      </DoubleConfirmDialog>
    </SettingsGroup>
  );
}
