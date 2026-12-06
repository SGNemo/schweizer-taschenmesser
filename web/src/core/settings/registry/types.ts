/**
 * Settings registry contract. Core, modules, tools and connectors contribute *sections*; every section
 * belongs to exactly one *category*. The settings page, the search and the command palette are all
 * generated from this list, so nothing can be appended "somewhere at the bottom" of the page.
 */
import type { ReactNode } from 'react';
import type { Maturity } from '@/core/modules/types';
import type { PlatformKind } from '@/core/platform/types';
import type { ResetPlan } from '../reset';

/** Route slug of a category: `/settings/<id>`. Order here is the order in the navigation. */
export const SETTINGS_CATEGORY_IDS = [
  'einrichtung',
  'allgemein',
  'darstellung',
  'barrierefreiheit',
  'module',
  'werkzeuge',
  'benachrichtigungen',
  'sicherheit',
  'sync',
  'ki',
  'verbindungen',
  'schnellerfassung',
  'updates',
  'entwickler',
  'ueber',
] as const;
export type SettingsCategoryId = (typeof SETTINGS_CATEGORY_IDS)[number];

export function isCategoryId(id: string | undefined): id is SettingsCategoryId {
  return (SETTINGS_CATEGORY_IDS as readonly string[]).includes(id ?? '');
}

/** Where a value lives: this device only, synchronised (`_settings`), or both inside one section. */
export const SETTINGS_SCOPES = ['local', 'synced', 'mixed'] as const;
export type SettingsScope = (typeof SETTINGS_SCOPES)[number];

/** Basis is shown by default, Erweitert sits behind a fold. */
export const SETTINGS_LEVELS = ['basic', 'advanced'] as const;
export type SettingsLevel = (typeof SETTINGS_LEVELS)[number];

/** The fixed blocks of every module's settings page, in this order. */
export const MODULE_FIELD_GROUPS = [
  'general',
  'display',
  'notifications',
  'data',
  'advanced',
] as const;
export type ModuleFieldGroup = (typeof MODULE_FIELD_GROUPS)[number];

/** What `visibleWhen` can look at. */
export interface SettingsContext {
  platform: PlatformKind;
  /** Dev-Preview build (`isDevBuild()`). */
  isDev: boolean;
  isModuleEnabled(moduleId: string): boolean;
  /** AI is allowed (master switch Settings → KI); sections about AI hide when this is `false`. */
  aiOn?: boolean;
  /** "In Arbeit anzeigen" (device-local, `stores/ui.ts`): `preview` sections show only while true. */
  showPreview: boolean;
  /**
   * Section id → true while what that section controls is switched on (local API running, reading
   * aid on, voice key on, a share pair, network lock). A preview section in use stays reachable
   * with "In Arbeit anzeigen" off; filled by `useSettingsSections`.
   */
  inUse?: Readonly<Record<string, boolean>>;
}

/** A single setting inside a section, listed so the search can find it and jump to its row. */
export interface SettingsFieldRef {
  key: string;
  label: string;
  description?: string;
  /** Block of a module's settings page this setting sits in (module settings only; shown in the search path). */
  block?: ModuleFieldGroup;
}

export interface SettingsSectionDef {
  /** Anchor id (`/settings/<category>#<id>`); unique across all sections. */
  id: string;
  category: SettingsCategoryId;
  /** Sort order inside the category (then title). */
  order: number;
  title: string;
  description?: string;
  /** Extra search terms (German). */
  keywords?: readonly string[];
  /** Text of the `HelpHint` next to the title. */
  hint?: string;
  /**
   * Sub-group inside the category (second navigation level). Optional: core sections are placed by
   * `registry/groups.ts`; a section without a group stands alone.
   */
  group?: string;
  /** `advanced` sections sit behind the category's "Erweitert" fold (default `basic`). */
  level?: SettingsLevel;
  /**
   * Far down its tab (below the first screen) and with heavy code (legal texts, licence lists): the tab does not wait
   * for it (`TabBody`), it appears in place when its code is there. "Über Nemo" waited for all twelve sections and
   * opened after about 2 s at 4× CPU (fix 2026-12).
   */
  deferred?: boolean;
  /** Where the values of the section live; shown as a small label. Default: not shown. */
  scope?: SettingsScope;
  fields?: readonly SettingsFieldRef[];
  /** Hidden when this returns false (dev build only, desktop only, module enabled, …). */
  visibleWhen?: (ctx: SettingsContext) => boolean;
  /**
   * Required. `preview` hides the section until "In Arbeit anzeigen" is on (`visibleSections`),
   * shown then with an "In Arbeit" badge. Module sections inherit the module's maturity.
   */
  maturity: Maturity;
  /**
   * Preview sections only: true while what the section controls is switched on, so the section
   * stays reachable with "In Arbeit anzeigen" off (nothing the user turned on may vanish).
   */
  previewInUse?: (ctx: SettingsContext) => boolean;
  /**
   * Offers "Auf Standard zurücksetzen" under the section. Opt-in and never for anything security
   * related (tested in `reset.test.ts`).
   */
  reset?: ResetPlan;
  render: () => ReactNode;
}

export interface SettingsCategoryDef {
  id: SettingsCategoryId;
  title: string;
  /** One line, shown in the phone list and used by the search. */
  description: string;
  icon: string;
  keywords?: readonly string[];
}
