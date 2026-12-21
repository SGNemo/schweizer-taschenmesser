/**
 * The core part of the settings registry: every section the app itself provides, each in exactly one
 * category. Modules contribute theirs through `manifest.settings` (see `useSections.ts`).
 */
import { tCockpit } from '@/strings.cockpit';
import { tIdentity } from '@/strings.identity';
import { Link } from 'react-router';
import type { SettingsSectionDef } from '@/core/settings/registry/types';
import {
  appearanceReset,
  focusReset,
  FOCUS_RESET_KEYS,
  readingReset,
  REMINDER_RESET_KEYS,
} from '@/core/settings/reset';
import { t } from '@/strings';
import { tAbout } from '@/strings.about';
import { tNotifications } from '@/strings.notifications';
import { tConnectors } from '@/strings.connectors';
import { tLocalApi } from '@/strings.localApi';
import { tSync } from '@/strings.sync';
import { tFocus } from '@/strings.focus';
import { tAi } from '@/strings.ai';
import { tHelp } from '@/strings.help';
import { tClock } from '@/strings.clock';
import { tDiag } from '@/strings.diagnostics';
import { tLegal } from '@/strings.legal';
import {
  AccessSection,
  ProtectSection,
  AutomationLogSection,
  AutomationSection,
  AboutSection,
  AboutUpdatesSection,
  AccessibilitySection,
  AdvancedSection,
  AiSection,
  AiStatsSection,
  AiSwitchSection,
  AiWriteSection,
  AppearanceSection,
  AppLockSection,
  CalmRemindersSection,
  ConnectorsSection,
  DeviceResetSection,
  DiagnosticsSection,
  FavouritesSection,
  FocusSection,
  GeneralSection,
  HistorySection,
  LegalImprintSection,
  LegalLicensesSection,
  LegalPrivacySection,
  LinksSection,
  LocalApiSection,
  LocalModelSection,
  ModelLicensesSection,
  NetworkSection,
  NotificationSourcesSection,
  NotificationsSection,
  PersonaSection,
  ProfilesSection,
  QuickCaptureSection,
  ReadingSection,
  RecentlyDeletedSection,
  RemoteHostSection,
  SetupSection,
  ShareSection,
  ShortcutsSection,
  StorageSection,
  SupporterSection,
  ModuleList,
  ToolsSection,
  TransferSection,
  UpdateSection,
  VoiceSection,
  WeatherSection,
} from './sectionChunks';
import { tBackup } from '@/strings.backup';
// Sync and Backup are the sections a person opens offline on purpose (e.g. to see why a change is
// queued): they stay in the start bundle, every other section loads when it is opened.
import { BackupSection } from './BackupSection';
import { SyncSection } from './SyncSection';
import { SettingRow, SettingsGroup } from '@/ui';
import { DeveloperSection } from '@/layout/devTools';
import { Suspense } from 'react';
import { tShare } from '@/strings.share';
import { tAuto } from '@/strings.automation';
import { tNet } from '@/strings.netlog';
import { tRemoteHost } from '@/strings.remoteHost';
import { tTrash } from '@/strings.trash';
import { tAdvanced } from '@/strings.advanced';
import { tKeys } from '@/strings.keys';
import { tAppLock } from '@/strings.applock';
import { readPrefs as readAppLockPrefs } from '@/core/applock/prefs';
import { tSettings4 } from '@/strings.settings4';
import { tSettings3 } from '@/strings.settings3';
import { tWeather } from '@/strings.weather';
import { tSecurity } from '@/strings.security';
import { tHomeWidgets } from '@/strings.homeWidgets';
import { getPlatform } from '@/core/platform';
import { actionLabel, shortcutActions, shortcutRowKey } from '@/core/keyboard/labels';

const s = t.settings;

export const CORE_SECTIONS: readonly SettingsSectionDef[] = [
  {
    id: 'general',
    category: 'allgemein',
    maturity: 'stable',
    order: 10,
    get title() {
      return s.general.title;
    },
    get keywords() {
      return s.searchWords.general;
    },
    fields: [
      {
        key: 'displayName',
        get label() {
          return s.general.name;
        },
        get description() {
          return s.general.nameHint;
        },
      },
      {
        key: 'weekStart',
        get label() {
          return s.general.weekStart;
        },
        get description() {
          return s.general.weekStartHint;
        },
      },
      {
        key: 'language',
        get label() {
          return s.general.language;
        },
        get description() {
          return s.general.languageHint;
        },
      },
      {
        key: 'currency',
        get label() {
          return s.general.currency;
        },
      },
      {
        key: 'timeZone',
        get label() {
          return s.general.timeZone;
        },
      },
      {
        key: 'formats',
        get label() {
          return s.general.formats;
        },
      },
    ],
    render: () => <GeneralSection />,
  },
  {
    id: 'appearance',
    category: 'darstellung',
    maturity: 'stable',
    order: 10,
    get title() {
      return s.appearance;
    },
    get keywords() {
      return s.searchWords.appearance;
    },
    fields: [
      {
        key: 'pictures',
        get label() {
          return s.pictures.title;
        },
        get description() {
          return s.pictures.hint;
        },
      },
      {
        key: 'theme',
        get label() {
          return s.theme;
        },
        get description() {
          return s.rows.themeHint;
        },
      },
      {
        key: 'accent',
        get label() {
          return s.accent;
        },
        get description() {
          return s.rows.accentHint;
        },
      },
      {
        key: 'palette',
        get label() {
          return t.supporter.palette.label;
        },
        get description() {
          return t.supporter.palette.hintLocked;
        },
      },
      {
        key: 'logo',
        get label() {
          return t.supporter.logo.label;
        },
        get description() {
          return t.supporter.logo.hint;
        },
      },
      {
        key: 'textSize',
        get label() {
          return s.textSize;
        },
        get description() {
          return s.rows.textSizeHint;
        },
      },
      {
        key: 'density',
        get label() {
          return s.density;
        },
        get description() {
          return s.rows.densityHint;
        },
      },
      {
        key: 'sidebar',
        get label() {
          return s.sidebar;
        },
        get description() {
          return s.rows.sidebarHint;
        },
      },
      {
        key: 'motion',
        get label() {
          return s.rows.motion;
        },
        get description() {
          return s.rows.motionHint;
        },
      },
      {
        key: 'leading',
        get label() {
          return s.leading;
        },
        get description() {
          return s.rows.leadingHint;
        },
      },
      {
        key: 'color',
        get label() {
          return s.color;
        },
        get description() {
          return s.colorHint;
        },
      },
      {
        key: 'moduleColors',
        get label() {
          return tIdentity.get().moduleColors;
        },
        get description() {
          return tIdentity.get().moduleColorsHint;
        },
      },
      {
        key: 'clock',
        get label() {
          return tClock.get().setting;
        },
        get description() {
          return tClock.get().settingHint;
        },
      },
      {
        key: 'homeView',
        get label() {
          return s.homeView;
        },
        get description() {
          return s.rows.homeViewHint;
        },
      },
      {
        key: 'cockpitStart',
        get label() {
          return tCockpit.get().startTitle;
        },
        get description() {
          return tCockpit.get().startHint;
        },
      },
      {
        key: 'cockpitAwake',
        get label() {
          return tCockpit.get().awakeTitle;
        },
        get description() {
          return tCockpit.get().awakeHint;
        },
      },
    ],
    reset: appearanceReset,
    render: () => <AppearanceSection />,
  },
  {
    id: 'reading',
    category: 'barrierefreiheit',
    maturity: 'preview',
    order: 20,
    get title() {
      return s.reading.title;
    },
    get description() {
      return s.reading.description;
    },
    get keywords() {
      return s.reading.keywords;
    },
    fields: [
      {
        key: 'aid',
        get label() {
          return s.reading.aid;
        },
        get description() {
          return s.reading.aidHint;
        },
      },
      {
        key: 'share',
        get label() {
          return s.reading.share;
        },
      },
      {
        key: 'style',
        get label() {
          return s.reading.style;
        },
        get description() {
          return s.reading.styleHint;
        },
      },
      {
        key: 'cover',
        get label() {
          return s.reading.cover;
        },
        get description() {
          return s.reading.coverHint;
        },
      },
    ],
    reset: readingReset,
    render: () => <ReadingSection />,
  },
  {
    id: 'focus',
    category: 'barrierefreiheit',
    maturity: 'stable',
    order: 30,
    get title() {
      return tFocus.settings.title;
    },
    get description() {
      return tFocus.settings.description;
    },
    get keywords() {
      return tFocus.settings.keywords;
    },
    fields: [
      {
        key: 'nextOne',
        get label() {
          return tFocus.settings.nextOne;
        },
        get description() {
          return tFocus.settings.nextOneHint;
        },
      },
      {
        key: 'dayPlan',
        get label() {
          return tFocus.settings.dayPlan;
        },
        get description() {
          return tFocus.settings.dayPlanHint;
        },
      },
      {
        key: 'planLimit',
        get label() {
          return tFocus.settings.planLimit;
        },
      },
      {
        key: 'calmAttention',
        get label() {
          return tFocus.settings.calmAttention;
        },
      },
      {
        key: 'moduleNow',
        get label() {
          return tFocus.settings.moduleNow;
        },
      },
      {
        key: 'timeToNext',
        get label() {
          return tFocus.settings.timeToNext;
        },
      },
      {
        key: 'focusMinutes',
        get label() {
          return tFocus.settings.focusMinutes;
        },
      },
      {
        key: 'focusSound',
        get label() {
          return tFocus.settings.focusSound;
        },
      },
      {
        key: 'focusIndicator',
        get label() {
          return tFocus.settings.focusIndicator;
        },
      },
      {
        key: 'resumeCard',
        get label() {
          return tFocus.settings.resumeCard;
        },
      },
      {
        key: 'streaks',
        get label() {
          return tFocus.settings.streaks;
        },
      },
      {
        key: 'weekReview',
        get label() {
          return tFocus.settings.weekReview;
        },
      },
      {
        key: 'eveningWrapUp',
        get label() {
          return tFocus.settings.eveningWrapUp;
        },
      },
      {
        key: 'searchHistory',
        get label() {
          return tFocus.settings.searchHistory;
        },
      },
      {
        key: 'clearHistory',
        get label() {
          return tFocus.settings.clearHistory;
        },
      },
      {
        key: 'colors',
        get label() {
          return tFocus.settings.colors;
        },
        get description() {
          return tFocus.settings.colorsHint;
        },
      },
      {
        key: 'pictures',
        get label() {
          return tFocus.settings.picturesLink;
        },
        get description() {
          return t.settings.pictures.hint;
        },
      },
    ],
    reset: focusReset(FOCUS_RESET_KEYS),
    render: () => <FocusSection />,
  },
  {
    id: 'advanced',
    category: 'darstellung',
    maturity: 'stable',
    order: 16,
    get title() {
      return tAdvanced.get().settings.title;
    },
    get description() {
      return tAdvanced.get().settings.description;
    },
    get keywords() {
      return tAdvanced.get().settings.keywords;
    },
    fields: [
      {
        key: 'advancedAll',
        get label() {
          return tAdvanced.get().settings.all;
        },
        get description() {
          return tAdvanced.get().settings.allHint;
        },
      },
      {
        key: 'showPreview',
        get label() {
          return s.maturity.show;
        },
        get description() {
          return s.maturity.showHint;
        },
      },
    ],
    render: () => <AdvancedSection />,
  },
  {
    id: 'favourites',
    category: 'darstellung',
    maturity: 'stable',
    order: 20,
    get title() {
      return s.favourites;
    },
    get description() {
      return s.favouritesHint;
    },
    render: () => <FavouritesSection />,
  },
  {
    id: 'modules',
    category: 'module',
    maturity: 'stable',
    order: 0,
    get title() {
      return s.modulesOverview.title;
    },
    get description() {
      return s.modulesOverview.description;
    },
    get keywords() {
      return s.searchWords.modules;
    },
    render: () => (
      <SettingsGroup
        id="modules"
        title={s.modulesOverview.title}
        description={s.modulesOverview.description}
      >
        <ModuleList />
      </SettingsGroup>
    ),
  },
  {
    id: 'tools',
    category: 'werkzeuge',
    maturity: 'stable',
    order: 10,
    get title() {
      return s.tools.title;
    },
    get description() {
      return s.tools.description;
    },
    get keywords() {
      return s.searchWords.tools;
    },
    render: () => <ToolsSection />,
  },
  {
    id: 'tools-persona',
    category: 'werkzeuge',
    maturity: 'stable',
    order: 20,
    get title() {
      return t.tools.persona.name;
    },
    get description() {
      return t.tools.persona.mailHint;
    },
    get keywords() {
      return s.searchWords.persona;
    },
    render: () => <PersonaSection />,
  },
  {
    id: 'notifications',
    category: 'benachrichtigungen',
    maturity: 'stable',
    order: 10,
    get title() {
      return tNotifications.title;
    },
    get keywords() {
      return s.searchWords.notifications;
    },
    render: () => <NotificationsSection />,
  },
  {
    id: 'calm-reminders',
    category: 'benachrichtigungen',
    maturity: 'stable',
    order: 20,
    get title() {
      return tFocus.reminders.title;
    },
    get description() {
      return tFocus.reminders.description;
    },
    get keywords() {
      return tFocus.reminders.keywords;
    },
    fields: [
      {
        key: 'inAppPrompt',
        get label() {
          return tFocus.reminders.inAppPrompt;
        },
      },
      {
        key: 'inAppPosition',
        get label() {
          return tFocus.reminders.inAppPosition;
        },
      },
      {
        key: 'inAppSeconds',
        get label() {
          return tFocus.reminders.inAppSeconds;
        },
      },
      {
        key: 'quietHours',
        get label() {
          return tFocus.reminders.quietHours;
        },
      },
      {
        key: 'maxPerHour',
        get label() {
          return tFocus.reminders.maxPerHour;
        },
      },
      {
        key: 'staggered',
        get label() {
          return tFocus.reminders.staggered;
        },
      },
      {
        key: 'leadHint',
        get label() {
          return tFocus.reminders.leadHintTitle;
        },
      },
      {
        key: 'backupHint',
        get label() {
          return tFocus.reminders.backupHint;
        },
      },
      {
        key: 'followUp',
        get label() {
          return tFocus.reminders.followUp;
        },
      },
      {
        key: 'todoDigest',
        get label() {
          return tFocus.reminders.todoDigest;
        },
      },
      {
        key: 'restReminder',
        get label() {
          return tFocus.reminders.restReminder;
        },
      },
    ],
    reset: focusReset(REMINDER_RESET_KEYS),
    render: () => <CalmRemindersSection />,
  },
  {
    id: 'browser-extension',
    category: 'verbindungen',
    maturity: 'preview',
    order: 30,
    get title() {
      return s.linkRow.browserExtension;
    },
    get description() {
      return s.linkRow.browserExtensionHint;
    },
    get keywords() {
      return s.searchWords['browser-extension'];
    },
    visibleWhen: (ctx) => ctx.isModuleEnabled('accounts'),
    render: () => (
      <SettingsGroup id="browser-extension" title={s.linkRow.browserExtension}>
        <SettingRow label={s.linkRow.browserExtension} description={s.linkRow.browserExtensionHint}>
          <Link to="/settings/security#module-accounts">{s.linkRow.open}</Link>
        </SettingRow>
      </SettingsGroup>
    ),
  },
  {
    id: 'sync',
    category: 'sync',
    maturity: 'stable',
    order: 10,
    get title() {
      return tSync.title;
    },
    get hint() {
      return tHelp.sync;
    },
    get keywords() {
      return s.searchWords.sync;
    },
    render: () => (
      <SettingsGroup id="sync" title={tSync.title} hint={tHelp.sync} bare>
        <SyncSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'backup',
    category: 'sync',
    maturity: 'stable',
    order: 20,
    get title() {
      return tBackup.title;
    },
    get keywords() {
      return s.searchWords.backup;
    },
    render: () => (
      <SettingsGroup id="backup" title={tBackup.title} bare>
        <BackupSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'ai-switch',
    category: 'ki',
    maturity: 'stable',
    order: 5,
    get title() {
      return tAi.off.title;
    },
    get description() {
      return tAi.off.description;
    },
    get keywords() {
      return s.searchWords['ai-switch'];
    },
    fields: [
      {
        key: 'off',
        get label() {
          return tAi.off.switchLabel;
        },
        get description() {
          return tAi.off.hint;
        },
      },
    ],
    render: () => <AiSwitchSection />,
  },
  {
    id: 'ai-write',
    category: 'ki',
    maturity: 'stable',
    order: 15,
    get title() {
      return tAi.writeSettings.title;
    },
    get description() {
      return tAi.writeSettings.description;
    },
    get hint() {
      return tHelp.aiWrite;
    },
    get keywords() {
      return s.searchWords['ai-write'];
    },
    fields: [
      {
        key: 'enabled',
        get label() {
          return tAi.writeSettings.enabled;
        },
      },
      {
        key: 'cloud',
        get label() {
          return tAi.writeSettings.cloud;
        },
      },
      {
        key: 'askMissing',
        get label() {
          return tAi.writeSettings.askMissing;
        },
      },
      {
        key: 'modules',
        get label() {
          return tAi.writeSettings.modules;
        },
      },
    ],
    visibleWhen: (ctx) => ctx.aiOn !== false,
    render: () => <AiWriteSection />,
  },
  {
    id: 'ai-local',
    category: 'ki',
    maturity: 'stable',
    order: 16,
    get title() {
      return tAi.local.title;
    },
    get hint() {
      return tHelp.aiLocal;
    },
    get keywords() {
      return s.searchWords['ai-local'];
    },
    render: () => <LocalModelSection />,
  },
  {
    id: 'ai-stats',
    category: 'ki',
    maturity: 'stable',
    order: 17,
    get title() {
      return tAi.stats.title;
    },
    get description() {
      return tAi.stats.description;
    },
    get keywords() {
      return s.searchWords['ai-stats'];
    },
    visibleWhen: (ctx) => ctx.aiOn !== false,
    render: () => <AiStatsSection />,
  },
  {
    id: 'ai',
    category: 'ki',
    maturity: 'stable',
    order: 10,
    get title() {
      return tAi.title;
    },
    get hint() {
      return tHelp.aiRouter;
    },
    get keywords() {
      return s.searchWords.ai;
    },
    visibleWhen: (ctx) => ctx.aiOn !== false,
    render: () => (
      <SettingsGroup id="ai" title={tAi.title} hint={tHelp.aiRouter} bare>
        <AiSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'connectors',
    category: 'verbindungen',
    maturity: 'stable',
    order: 10,
    get title() {
      return tConnectors.title;
    },
    get hint() {
      return tHelp.connectors;
    },
    get keywords() {
      return s.searchWords.connectors;
    },
    render: () => (
      <SettingsGroup id="connectors" title={tConnectors.title} hint={tHelp.connectors} bare>
        <ConnectorsSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'share',
    category: 'verbindungen',
    maturity: 'preview',
    order: 15,
    get title() {
      return tShare.get().title;
    },
    get description() {
      return tShare.get().description;
    },
    get keywords() {
      return tShare.get().keywords;
    },
    render: () => (
      <SettingsGroup id="share" title={tShare.get().title} bare>
        <ShareSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'network',
    category: 'verbindungen',
    maturity: 'stable',
    order: 20,
    get title() {
      return tNet.get().title;
    },
    get description() {
      return tNet.get().description;
    },
    get keywords() {
      return tNet.get().keywords;
    },
    render: () => (
      <SettingsGroup id="network" title={tNet.get().title} bare>
        <NetworkSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'remote',
    category: 'verbindungen',
    maturity: 'preview',
    order: 25,
    get title() {
      return tRemoteHost.get().title;
    },
    get hint() {
      return tRemoteHost.get().help;
    },
    get keywords() {
      return tRemoteHost.get().keywords;
    },
    // Only where this device can be the controlled PC (the desktop app); a phone never shows it.
    visibleWhen: (ctx) => ctx.platform === 'desktop',
    render: () => (
      <SettingsGroup id="remote" title={tRemoteHost.get().title} hint={tRemoteHost.get().help} bare>
        <RemoteHostSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'accessibility',
    category: 'barrierefreiheit',
    maturity: 'stable',
    order: 10,
    get title() {
      return tSettings4.get().accessibility.title;
    },
    get description() {
      return tSettings4.get().accessibility.description;
    },
    get keywords() {
      return tSettings4.get().accessibility.keywords;
    },
    get fields() {
      const a = tSettings4.get().accessibility;
      return [
        { key: 'textSize', label: a.textSize },
        { key: 'motion', label: a.motion },
        { key: 'readAid', label: a.readAid },
        { key: 'colors', label: a.colors, description: a.colorsHint },
        { key: 'spacing', label: a.spacing, description: a.spacingHint },
      ];
    },
    render: () => <AccessibilitySection />,
  },
  {
    id: 'automation',
    category: 'benachrichtigungen',
    // Unfinished and off by default: hidden until "In Arbeit anzeigen" or while switched on.
    maturity: 'preview',
    previewInUse: (ctx) => ctx.inUse?.automation === true,
    order: 30,
    get title() {
      return tAuto.get().settings.title;
    },
    get description() {
      return tAuto.get().settings.description;
    },
    get keywords() {
      return tAuto.get().settings.keywords;
    },
    render: () => <AutomationSection />,
  },
  {
    id: 'automation-log',
    category: 'benachrichtigungen',
    maturity: 'preview',
    previewInUse: (ctx) => ctx.inUse?.automation === true,
    order: 31,
    get title() {
      return tAuto.get().log.title;
    },
    get description() {
      return tAuto.get().log.description;
    },
    get keywords() {
      return tAuto.get().log.keywords;
    },
    render: () => <AutomationLogSection />,
  },
  {
    id: 'notification-sources',
    category: 'benachrichtigungen',
    maturity: 'stable',
    order: 25,
    get title() {
      return tSettings4.get().notifySources.title;
    },
    get description() {
      return tSettings4.get().notifySources.description;
    },
    get keywords() {
      return tSettings4.get().notifySources.keywords;
    },
    render: () => <NotificationSourcesSection />,
  },
  {
    id: 'storage',
    category: 'allgemein',
    maturity: 'stable',
    order: 45,
    get title() {
      return tSettings4.get().storage.title;
    },
    get description() {
      return tSettings4.get().storage.description;
    },
    get keywords() {
      return tSettings4.get().storage.keywords;
    },
    render: () => <StorageSection />,
  },
  {
    id: 'profiles',
    category: 'allgemein',
    maturity: 'stable',
    order: 20,
    get title() {
      return tSettings3.get().profiles.title;
    },
    get description() {
      return tSettings3.get().profiles.description;
    },
    get keywords() {
      return tSettings3.get().keywords.profiles;
    },
    get fields() {
      const p = tSettings3.get().profiles;
      return [
        { key: 'save', label: p.saveTitle },
        { key: 'schedules', label: p.scheduleTitle, description: p.scheduleHint },
      ];
    },
    render: () => <ProfilesSection />,
  },
  {
    id: 'settings-transfer',
    category: 'allgemein',
    maturity: 'stable',
    order: 21,
    get title() {
      return tSettings3.get().transfer.title;
    },
    get description() {
      return tSettings3.get().transfer.description;
    },
    get keywords() {
      return tSettings3.get().keywords.transfer;
    },
    get fields() {
      const x = tSettings3.get().transfer;
      return [
        { key: 'export', label: x.export, description: x.excluded },
        { key: 'import', label: x.import },
      ];
    },
    render: () => <TransferSection />,
  },
  {
    id: 'settings-history',
    category: 'allgemein',
    maturity: 'stable',
    order: 22,
    get title() {
      return tSettings3.get().history.title;
    },
    get description() {
      return tSettings3.get().history.description;
    },
    get keywords() {
      return tSettings3.get().keywords.history;
    },
    get fields() {
      return [{ key: 'on', label: tSettings3.get().history.on }];
    },
    render: () => <HistorySection />,
  },
  {
    id: 'app-lock',
    category: 'sicherheit',
    maturity: 'stable',
    order: 5,
    scope: 'local',
    get title() {
      return tAppLock.get().title;
    },
    get description() {
      return tAppLock.get().description;
    },
    get keywords() {
      return tAppLock.de.keywords;
    },
    // Only rows that exist: the others show while the lock is on; biometrics depend on the device (async),
    // so the search leads to the section instead of a row that may be missing.
    get fields() {
      const a = tAppLock.get();
      const on = readAppLockPrefs().enabled;
      return [
        { key: 'enabled', label: a.enabled, description: a.enabledHint },
        ...(on
          ? [
              { key: 'pin', label: a.changePin, description: a.changePinHint },
              { key: 'idle', label: a.idle, description: a.idleHint },
              { key: 'background', label: a.background, description: a.backgroundHint },
              { key: 'lock-now', label: a.lockNow, description: a.lockNowHint },
            ]
          : []),
      ];
    },
    render: () => <AppLockSection />,
  },
  {
    id: 'shortcuts',
    category: 'allgemein',
    maturity: 'stable',
    order: 30,
    get title() {
      return tKeys.get().title;
    },
    get description() {
      return tKeys.get().description;
    },
    get keywords() {
      return tKeys.de.keywords;
    },
    get fields() {
      return [
        ...shortcutActions().map((a) => ({
          key: shortcutRowKey(a),
          get label() {
            return `${tKeys.get().colKey}: ${actionLabel(a)}`;
          },
        })),
        {
          key: 'chords',
          get label() {
            return tKeys.get().groupChords;
          },
        },
        {
          key: 'voice',
          get label() {
            return tKeys.get().voice;
          },
        },
      ];
    },
    render: () => (
      <SettingsGroup id="shortcuts" title={tKeys.get().title} bare>
        <ShortcutsSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'security-protect',
    category: 'sicherheit',
    maturity: 'stable',
    order: 10,
    scope: 'local',
    get title() {
      return tSecurity.get().protect.title;
    },
    get keywords() {
      const p = tSecurity.get().protect;
      return getPlatform().kind === 'android' ? [...p.keywords, ...p.screenKeywords] : p.keywords;
    },
    // A getter: the screen-guard row exists on Android only, so the search must not find it elsewhere.
    get fields() {
      const p = tSecurity.get().protect;
      return [
        ...(getPlatform().kind === 'android'
          ? [{ key: 'screen', label: p.screen, description: p.screenHint }]
          : []),
        { key: 'encryptedOnly', label: p.encryptedOnly, description: p.encryptedOnlyHint },
        { key: 'report', label: p.report, description: p.reportHint },
      ];
    },
    render: () => <ProtectSection />,
  },
  {
    id: 'security-access',
    category: 'sicherheit',
    maturity: 'stable',
    order: 30,
    scope: 'local',
    get title() {
      return tSecurity.get().access.title;
    },
    get description() {
      return tSecurity.get().access.description;
    },
    get keywords() {
      return tSecurity.get().access.keywords;
    },
    render: () => <AccessSection />,
  },
  {
    id: 'recently-deleted',
    category: 'allgemein',
    maturity: 'stable',
    order: 40,
    get title() {
      return tTrash.get().title;
    },
    get description() {
      return tTrash.get().description;
    },
    get keywords() {
      return tTrash.get().keywords;
    },
    fields: [
      {
        key: 'keep',
        get label() {
          return tTrash.get().keep;
        },
      },
      {
        key: 'days',
        get label() {
          return tTrash.get().days;
        },
        get description() {
          return tTrash.get().daysHint;
        },
      },
    ],
    render: () => <RecentlyDeletedSection />,
  },
  {
    id: 'weather',
    category: 'verbindungen',
    maturity: 'stable',
    order: 20,
    get title() {
      return tWeather.get().title;
    },
    get description() {
      return tWeather.get().description;
    },
    get keywords() {
      return tWeather.de.keywords;
    },
    fields: [
      {
        key: 'enabled',
        get label() {
          return tWeather.get().enable;
        },
      },
      {
        key: 'place',
        get label() {
          return tWeather.get().placeLabel;
        },
      },
    ],
    render: () => (
      <SettingsGroup id="weather" title={tWeather.get().title}>
        <WeatherSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'localapi',
    category: 'verbindungen',
    maturity: 'preview',
    order: 20,
    get title() {
      return tLocalApi.title;
    },
    get hint() {
      return tHelp.localApi;
    },
    get keywords() {
      return s.searchWords.localapi;
    },
    fields: [
      {
        key: 'enable',
        get label() {
          return tLocalApi.enable;
        },
      },
      {
        key: 'port',
        get label() {
          return tLocalApi.port;
        },
      },
    ],
    visibleWhen: (ctx) => ctx.aiOn !== false,
    render: () => (
      <SettingsGroup id="localapi" title={tLocalApi.title} hint={tHelp.localApi} bare>
        <LocalApiSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'quickcapture',
    category: 'schnellerfassung',
    maturity: 'stable',
    order: 10,
    get title() {
      return t.quickCapture.settings.title;
    },
    get keywords() {
      return s.searchWords.quickcapture;
    },
    fields: [
      {
        key: 'defaultType',
        get label() {
          return t.quickCapture.settings.defaultType;
        },
      },
      {
        key: 'noQuestion',
        get label() {
          return t.quickCapture.settings.noQuestion;
        },
      },
      {
        key: 'hotkey',
        get label() {
          return t.quickCapture.settings.hotkey;
        },
        get description() {
          return t.quickCapture.settings.hotkeyHint;
        },
      },
      {
        key: 'vaultHotkey',
        get label() {
          return t.quickCapture.settings.vaultHotkey;
        },
      },
      {
        key: 'closeToTray',
        get label() {
          return t.quickCapture.settings.closeToTray;
        },
      },
      {
        key: 'trayToday',
        get label() {
          return t.quickCapture.settings.trayToday;
        },
      },
      {
        key: 'widgetTitles',
        get label() {
          return tHomeWidgets.get().settings.titles;
        },
      },
      {
        key: 'autostart',
        get label() {
          return t.quickCapture.settings.autostart;
        },
      },
      {
        key: 'clipboard',
        get label() {
          return t.quickCapture.settings.clipboard;
        },
      },
    ],
    // The section brings its own groups (Ziel, Tastenkürzel, Im Hintergrund); `quickcapture` is the first one's anchor.
    render: () => <QuickCaptureSection />,
  },
  {
    id: 'voice',
    category: 'schnellerfassung',
    maturity: 'preview',
    order: 20,
    get title() {
      return t.voice.title;
    },
    get keywords() {
      return t.voice.searchWords;
    },
    fields: [
      {
        key: 'enabled',
        get label() {
          return t.voice.enable;
        },
      },
      {
        key: 'key',
        get label() {
          return t.voice.key;
        },
        get description() {
          return t.voice.keyHint;
        },
      },
      {
        key: 'globalHotkey',
        get label() {
          return t.voice.globalKey;
        },
        get description() {
          return t.voice.globalHint;
        },
      },
    ],
    render: () => (
      <SettingsGroup id="voice" title={t.voice.title} bare>
        <VoiceSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'updates',
    category: 'updates',
    maturity: 'stable',
    order: 10,
    get title() {
      return t.update.title;
    },
    get hint() {
      return tHelp.updateChannel;
    },
    get keywords() {
      return s.searchWords.updates;
    },
    fields: [
      {
        key: 'channel',
        get label() {
          return t.update.settings.channel;
        },
      },
      {
        key: 'auto',
        get label() {
          return t.update.settings.auto;
        },
      },
      {
        key: 'checkNow',
        get label() {
          return t.update.settings.checkNow;
        },
      },
    ],
    render: () => (
      <SettingsGroup id="updates" title={t.update.title} hint={tHelp.updateChannel} bare>
        <UpdateSection />
      </SettingsGroup>
    ),
  },
  {
    id: 'developer',
    category: 'entwickler',
    maturity: 'stable',
    order: 10,
    get title() {
      return t.settings.cat.entwickler.title;
    },
    get keywords() {
      return s.searchWords.developer;
    },
    visibleWhen: (ctx) => ctx.isDev && DeveloperSection !== undefined,
    render: () =>
      DeveloperSection ? (
        <SettingsGroup id="developer" title={t.settings.cat.entwickler.title} bare>
          <Suspense fallback={null}>
            <DeveloperSection />
          </Suspense>
        </SettingsGroup>
      ) : null,
  },
  {
    id: 'model-licenses',
    category: 'ueber',
    deferred: true,
    maturity: 'stable',
    order: 55,
    get title() {
      return tAi.local.licensesTitle;
    },
    get keywords() {
      return s.searchWords['model-licenses'];
    },
    render: () => <ModelLicensesSection />,
  },
  {
    // Own tab since settings identity v3.1 (was a card in "Über Nemo"); old `/settings/ueber#setup` links follow it.
    id: 'setup',
    category: 'einrichtung',
    maturity: 'stable',
    order: 10,
    get title() {
      return t.setup.title;
    },
    get keywords() {
      return s.searchWords.setup;
    },
    fields: [
      {
        key: 'checklist',
        get label() {
          return t.setup.showChecklist;
        },
      },
    ],
    render: () => <SetupSection />,
  },
  {
    id: 'about',
    category: 'ueber',
    maturity: 'stable',
    order: 10,
    get title() {
      return tAbout.title;
    },
    get keywords() {
      return s.searchWords.about;
    },
    fields: [
      {
        key: 'version',
        get label() {
          return tAbout.version;
        },
      },
      {
        key: 'build',
        get label() {
          return tAbout.build;
        },
      },
      {
        key: 'channel',
        get label() {
          return tAbout.channel;
        },
      },
      {
        key: 'platform',
        get label() {
          return tAbout.platform;
        },
      },
      {
        key: 'install',
        get label() {
          return tAbout.install;
        },
      },
      {
        key: 'dataDir',
        get label() {
          return tAbout.dataDir;
        },
      },
      {
        key: 'license',
        get label() {
          return tAbout.license;
        },
      },
    ],
    render: () => <AboutSection />,
  },
  {
    id: 'supporter',
    category: 'ueber',
    maturity: 'stable',
    order: 35,
    get title() {
      return t.supporter.section.title;
    },
    get keywords() {
      return t.supporter.section.keywords;
    },
    fields: [
      {
        key: 'code',
        get label() {
          return t.supporter.section.codeLabel;
        },
        get description() {
          return t.supporter.section.codeHint;
        },
      },
      {
        key: 'badge',
        get label() {
          return t.supporter.section.sidebarBadge;
        },
      },
    ],
    render: () => <SupporterSection />,
  },
  {
    id: 'about-updates',
    category: 'ueber',
    maturity: 'stable',
    order: 20,
    get title() {
      return tAbout.updates.title;
    },
    get keywords() {
      return s.searchWords['about-updates'];
    },
    fields: [
      {
        key: 'check',
        get label() {
          return tAbout.updates.lastCheck;
        },
      },
    ],
    render: () => <AboutUpdatesSection />,
  },
  {
    id: 'links',
    category: 'ueber',
    maturity: 'stable',
    order: 40,
    get title() {
      return tAbout.links.title;
    },
    get keywords() {
      return s.searchWords.links;
    },
    render: () => <LinksSection />,
  },
  {
    id: 'legal-imprint',
    category: 'ueber',
    deferred: true,
    maturity: 'stable',
    order: 42,
    get title() {
      return tLegal.get().imprint.title;
    },
    get keywords() {
      return tLegal.get().keywords.imprint;
    },
    render: () => <LegalImprintSection />,
  },
  {
    id: 'legal-privacy',
    category: 'ueber',
    deferred: true,
    maturity: 'stable',
    order: 44,
    get title() {
      return tLegal.get().privacy.title;
    },
    get keywords() {
      return tLegal.get().keywords.privacy;
    },
    render: () => <LegalPrivacySection />,
  },
  {
    id: 'licenses',
    category: 'ueber',
    deferred: true,
    maturity: 'stable',
    order: 50,
    get title() {
      return tLegal.get().licenses.title;
    },
    get keywords() {
      return s.searchWords.licenses;
    },
    render: () => <LegalLicensesSection />,
  },
  {
    id: 'diagnostics',
    category: 'ueber',
    deferred: true,
    maturity: 'stable',
    order: 60,
    get title() {
      return tDiag.get().title;
    },
    get description() {
      return tDiag.get().export.description;
    },
    get keywords() {
      // The report words also in English: people often search for "bug" whatever their language.
      return [
        ...s.searchWords.diagnostics,
        ...tDiag.get().report.keywords,
        ...tDiag.en.report.keywords,
      ];
    },
    render: () => <DiagnosticsSection />,
  },
  {
    id: 'device-reset',
    category: 'ueber',
    deferred: true,
    maturity: 'stable',
    order: 70,
    get title() {
      return tAbout.reset.title;
    },
    get description() {
      return tAbout.reset.description;
    },
    get keywords() {
      return s.searchWords['device-reset'];
    },
    render: () => <DeviceResetSection />,
  },
];
