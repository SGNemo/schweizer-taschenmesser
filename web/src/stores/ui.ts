import { create } from 'zustand';
import type { CaptureType } from '@/quickCapture/parser';
import type { IconName } from '@/ui/icons';

export type ThemeChoice = 'system' | 'light' | 'dark';
const THEME_KEY = 'tm-theme';

/** Accent colour of the app (tokens.css `data-accent`); orange is the default and sets no attribute. */
export const ACCENTS = ['orange', 'teal', 'coral', 'lagoon'] as const;
export type AccentChoice = (typeof ACCENTS)[number];
const ACCENT_KEY = 'tm-accent';

function readAccent(): AccentChoice {
  try {
    const v = localStorage.getItem(ACCENT_KEY);
    return ACCENTS.find((a) => a === v) ?? 'orange';
  } catch {
    return 'orange';
  }
}

export function applyAccent(accent: AccentChoice): void {
  const el = document.documentElement;
  if (accent === 'orange') delete el.dataset.accent;
  else el.dataset.accent = accent;
}

/** Device-local reading comfort (tokens.css `data-text-size`, `data-density`); defaults set no attribute. */
export const TEXT_SIZES = ['normal', 'small', 'large', 'xlarge'] as const;
export type TextSizeChoice = (typeof TEXT_SIZES)[number];
/** Line spacing and in-app motion (tokens.css `data-leading`, `data-motion`); defaults set no attribute. */
export const LEADINGS = ['normal', 'compact', 'airy'] as const;
export type LeadingChoice = (typeof LEADINGS)[number];
export const MOTIONS = ['system', 'reduce'] as const;
export type MotionChoice = (typeof MOTIONS)[number];
/** The calm home view with only what starts the day (default) or "Alle Widgets" (device-local). */
export const HOME_VIEWS = ['calm', 'all'] as const;
export type HomeViewChoice = (typeof HOME_VIEWS)[number];
export const DENSITIES = ['normal', 'compact'] as const;
export type DensityChoice = (typeof DENSITIES)[number];
export const SIDEBARS = ['wide', 'narrow'] as const;
export type SidebarChoice = (typeof SIDEBARS)[number];
/** Reading aid (ui/ReadableText): off by default; share of each word that is emphasised, style, scope. */
export const READ_SHARES = ['40', '30', '50'] as const;
export type ReadShare = (typeof READ_SHARES)[number];
/** `soft` = a little more weight + contrast, `color` = contrast only (no weight change), `bold` = clearly heavier. */
export const READ_STYLES = ['soft', 'color', 'bold'] as const;
export type ReadStyle = (typeof READ_STYLES)[number];
/**
 * How much text gets the reading aid: 25 = running text only (paragraphs, answers, help), 50 = also headings and list
 * titles, 75 = also labels, table cells and other text, 100 = every text including buttons, links and navigation.
 */
export const READ_COVERS = ['25', '50', '75', '100'] as const;
export type ReadCover = (typeof READ_COVERS)[number];
/** `calm` keeps colour only for overdue and today (tokens.css `data-color`). */
export const COLOR_MODES = ['full', 'calm'] as const;
export type ColorMode = (typeof COLOR_MODES)[number];
/** Module colours (tokens.css `data-module-colors`): `off` keeps chip, edge and icon but in grey. */
export const MODULE_COLOR_MODES = ['on', 'off'] as const;
export type ModuleColorMode = (typeof MODULE_COLOR_MODES)[number];
const MODULE_COLORS_KEY = 'tm-module-colors';
/**
 * "Bilder" (living scenes, package 0): `tidy` draws no picture from data, `subtle` and `playful` look the same until
 * the kit lands. Device-local, like the colour mode; applied as `<html data-pictures>`; default `playful`.
 */
export const PICTURES = ['playful', 'subtle', 'tidy'] as const;
export type PicturesChoice = (typeof PICTURES)[number];
const PICTURES_KEY = 'tm-pictures';
/** Module ids whose picture is switched off ("Bild zeigen", device-local JSON list). */
const PICTURES_OFF_KEY = 'tm-pictures-off';
const READ_AID_KEY = 'tm-read-aid';
/** Toasts stay until closed by hand (focus aid, setup step "Fokus-Hilfen"). */
const TOAST_STAY_KEY = 'tm-toast-stay';
const READ_SHARE_KEY = 'tm-read-share';
const READ_STYLE_KEY = 'tm-read-style';
const READ_COVER_KEY = 'tm-read-cover';
const READ_HINT_KEY = 'tm-read-hint';
const COLOR_MODE_KEY = 'tm-color';
const SIDEBAR_KEY = 'tm-sidebar';
const AREAS_CLOSED_KEY = 'tm-nav-closed';
const AREAS_OPEN_KEY = 'tm-nav-open';
const GROUPS_CLOSED_KEY = 'tm-groups-closed';
const TEXT_SIZE_KEY = 'tm-text-size';
const DENSITY_KEY = 'tm-density';
const LEADING_KEY = 'tm-leading';
const MOTION_KEY = 'tm-motion';
const HOME_VIEW_KEY = 'tm-home-view';
/** "In Arbeit anzeigen": `'1'` while preview modules, tools, widgets and sections are listed (off by default). */
const SHOW_PREVIEW_KEY = 'tm-show-preview';
/** Cockpit mode (overview alone on the screen): remembered state, "start in cockpit", keep the screen on (Android). */
const COCKPIT_KEY = 'tm-cockpit';
const COCKPIT_START_KEY = 'tm-cockpit-start';
const COCKPIT_AWAKE_KEY = 'tm-cockpit-awake';

function readChoice<T extends string>(key: string, values: readonly T[]): T {
  try {
    const v = localStorage.getItem(key);
    return values.find((x) => x === v) ?? values[0]!;
  } catch {
    return values[0]!;
  }
}

/** `tm-read-cover`; the former scope "auch Listen" (`tm-read-scope`) maps to 50 %. */
function readCover(): ReadCover {
  const stored = readChoice(READ_COVER_KEY, READ_COVERS);
  if (stored !== READ_COVERS[0]) return stored;
  try {
    return localStorage.getItem('tm-read-scope') === 'lists' ? '50' : stored;
  } catch {
    return stored;
  }
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function storeChoice(key: string, value: string, isDefault: boolean): void {
  try {
    if (isDefault) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage may be blocked; the choice still applies for this session.
  }
}

function readClosedAreas(key = AREAS_CLOSED_KEY): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function applyTextSize(size: TextSizeChoice): void {
  const el = document.documentElement;
  if (size === 'normal') delete el.dataset.textSize;
  else el.dataset.textSize = size;
}

export function applyLeading(leading: LeadingChoice): void {
  const el = document.documentElement;
  if (leading === 'normal') delete el.dataset.leading;
  else el.dataset.leading = leading;
}

export function applyMotion(motion: MotionChoice): void {
  const el = document.documentElement;
  if (motion === 'system') delete el.dataset.motion;
  else el.dataset.motion = motion;
}

export function applyDensity(density: DensityChoice): void {
  const el = document.documentElement;
  if (density === 'normal') delete el.dataset.density;
  else el.dataset.density = density;
}

export function applyReadStyle(style: ReadStyle): void {
  const el = document.documentElement;
  if (style === 'soft') delete el.dataset.readStyle;
  else el.dataset.readStyle = style;
}

/** `data-read-aid` on <html> = the coverage while the aid is on (tokens.css dims the rest of covered text). */
export function applyReadAid(on: boolean, cover: ReadCover): void {
  const el = document.documentElement;
  if (on) el.dataset.readAid = cover;
  else delete el.dataset.readAid;
}

export function applyModuleColors(mode: ModuleColorMode): void {
  const el = document.documentElement;
  if (mode === 'on') delete el.dataset.moduleColors;
  else el.dataset.moduleColors = mode;
}

export function applyPictures(pictures: PicturesChoice): void {
  document.documentElement.dataset.pictures = pictures;
}

/** True when the user switched off the picture of this module ("Bild zeigen", `tm-pictures-off`). */
export function picturesOff(moduleId: string): boolean {
  return readClosedAreas(PICTURES_OFF_KEY).includes(moduleId);
}

export function applyColorMode(mode: ColorMode): void {
  const el = document.documentElement;
  if (mode === 'full') delete el.dataset.color;
  else el.dataset.color = mode;
}

function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(theme: ThemeChoice): void {
  const el = document.documentElement;
  if (theme === 'system') delete el.dataset.theme;
  else el.dataset.theme = theme;
  syncThemeColor(theme);
}

/**
 * Keeps the browser/PWA title bar in step with the chosen theme. `index.html` ships two
 * `theme-color` metas with `media` queries for the system preference; a forced theme sets both to
 * the page background of that theme, `system` restores the originals.
 */
function syncThemeColor(theme: ThemeChoice): void {
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  if (metas.length === 0) return;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  for (const meta of metas) {
    if (!meta.dataset.default) meta.dataset.default = meta.content;
    meta.content = theme === 'system' || !bg ? meta.dataset.default : bg;
  }
}

export interface Toast {
  id: number;
  message: string;
  /** Optional leading icon (a check for confirmations). */
  icon?: IconName;
  action?: { label: string; run: () => void };
  /** A second action shown before `action` („Ansehen · Rückgängig“). */
  lead?: { label: string; run: () => void };
}

interface UiState {
  theme: ThemeChoice;
  setTheme(theme: ThemeChoice): void;
  accent: AccentChoice;
  setAccent(accent: AccentChoice): void;
  textSize: TextSizeChoice;
  setTextSize(size: TextSizeChoice): void;
  density: DensityChoice;
  setDensity(density: DensityChoice): void;
  leading: LeadingChoice;
  setLeading(leading: LeadingChoice): void;
  readAid: boolean;
  setReadAid(on: boolean): void;
  /** Toasts stay until "Schließen" instead of hiding after a few seconds. */
  toastStay: boolean;
  setToastStay(on: boolean): void;
  readShare: ReadShare;
  setReadShare(share: ReadShare): void;
  readStyle: ReadStyle;
  setReadStyle(style: ReadStyle): void;
  readCover: ReadCover;
  setReadCover(cover: ReadCover): void;
  /** True once the one-time hint about the reading aid was shown or dismissed (device-local). */
  readHintSeen: boolean;
  markReadHintSeen(): void;
  colorMode: ColorMode;
  pictures: PicturesChoice;
  setPictures(pictures: PicturesChoice): void;
  /** The last value other than `tidy` (the palette's toggle returns to it); device-local, session only. */
  lastPictures: Exclude<PicturesChoice, 'tidy'>;
  /** Modules whose picture is switched off ("Bild zeigen", `tm-pictures-off`; device-local). */
  picturesOffList: string[];
  setPictureShown(moduleId: string, shown: boolean): void;
  moduleColors: ModuleColorMode;
  setModuleColors(mode: ModuleColorMode): void;
  setColorMode(mode: ColorMode): void;
  /** In-app switch for "less motion"; "system" follows the operating system. */
  motion: MotionChoice;
  setMotion(motion: MotionChoice): void;
  homeView: HomeViewChoice;
  setHomeView(view: HomeViewChoice): void;
  /**
   * "In Arbeit anzeigen" (Settings → Darstellung → Mehr Felder anzeigen): lists what has
   * `maturity: 'preview'`. Device-local and presentation only: it never writes a module, tool or
   * widget choice, so switching it changes no stored value.
   */
  showPreview: boolean;
  setShowPreview(on: boolean): void;
  /** Cockpit mode is on (device-local, survives a reload). */
  cockpit: boolean;
  setCockpit(on: boolean): void;
  /** Open the overview as the cockpit when the app starts (device-local). */
  cockpitStart: boolean;
  setCockpitStart(on: boolean): void;
  /** Keep the screen on while the cockpit is open (device-local; Android). */
  cockpitAwake: boolean;
  setCockpitAwake(on: boolean): void;
  /** Desktop sidebar: wide (248 px) or rail (76 px); below 1200 px the rail is automatic. */
  sidebar: SidebarChoice;
  setSidebar(sidebar: SidebarChoice): void;
  /**
   * Sidebar areas (F06): folded by default except the one of the open module; what the user opens or folds by hand
   * is remembered (device-local) and wins over the default.
   */
  closedAreas: string[];
  openAreas: string[];
  /** Flip an area; `openNow` = what the user sees right now (default included). */
  toggleAreaOpen(area: string, openNow?: boolean): void;
  /** Folded list groups as `<listId>:<groupId>` (device-local; see ui/GroupedList). */
  closedGroups: string[];
  toggleGroupOpen(key: string): void;
  paletteOpen: boolean;
  setPaletteOpen(open: boolean): void;
  /** The palette was opened with "Mit KI eintragen": the typed text is meant as an entry. */
  paletteWrite: boolean;
  openWritePalette(): void;
  quickAddOpen: boolean;
  /** The type the "Neu" sheet starts with (set by the page it was opened from; cleared on close). */
  quickAddType: CaptureType | undefined;
  setQuickAddOpen(open: boolean, type?: CaptureType): void;
  shortcutsOpen: boolean;
  setShortcutsOpen(open: boolean): void;
  /** The toolbar sheet and the tool shown in it (`null` = the tile grid). */
  toolsOpen: boolean;
  activeTool: string | null;
  openTools(toolId?: string | null): void;
  closeTools(): void;
  homeEditing: boolean;
  setHomeEditing(editing: boolean): void;
  toasts: Toast[];
  /** One notice at a time: a new one replaces the old (stacked notices covered a fifth of a phone). */
  toast(message: string, action?: Toast['action'], icon?: IconName, lead?: Toast['lead']): number;
  dismissToast(id: number): void;
}

let toastId = 0;
export const MAX_TOASTS = 1;

/**
 * The id the latest notice got (0 before any). A notice raised later (a delayed check) compares it to the id seen
 * when it was scheduled, so it never replaces a newer one: with one notice at a time that would take away its
 * „Rückgängig“.
 */
export const latestToastId = (): number => toastId;

/** UI-only state. Persistent data lives in Dexie, never here. */
export const useUiStore = create<UiState>((set) => ({
  theme: readTheme(),
  setTheme(theme) {
    try {
      if (theme === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage may be blocked; theme still applies for this session.
    }
    applyTheme(theme);
    set({ theme });
  },
  accent: readAccent(),
  setAccent(accent) {
    try {
      if (accent === 'orange') localStorage.removeItem(ACCENT_KEY);
      else localStorage.setItem(ACCENT_KEY, accent);
    } catch {
      // Storage may be blocked; the accent still applies for this session.
    }
    applyAccent(accent);
    set({ accent });
  },
  textSize: readChoice(TEXT_SIZE_KEY, TEXT_SIZES),
  setTextSize(textSize) {
    storeChoice(TEXT_SIZE_KEY, textSize, textSize === 'normal');
    applyTextSize(textSize);
    set({ textSize });
  },
  density: readChoice(DENSITY_KEY, DENSITIES),
  setDensity(density) {
    storeChoice(DENSITY_KEY, density, density === 'normal');
    applyDensity(density);
    set({ density });
  },
  leading: readChoice(LEADING_KEY, LEADINGS),
  setLeading(leading) {
    storeChoice(LEADING_KEY, leading, leading === 'normal');
    applyLeading(leading);
    set({ leading });
  },
  toastStay: readFlag(TOAST_STAY_KEY),
  setToastStay(toastStay) {
    storeChoice(TOAST_STAY_KEY, '1', !toastStay);
    set({ toastStay });
  },
  readAid: readFlag(READ_AID_KEY),
  setReadAid(readAid) {
    storeChoice(READ_AID_KEY, '1', !readAid);
    applyReadAid(readAid, useUiStore.getState().readCover);
    set({ readAid });
  },
  readShare: readChoice(READ_SHARE_KEY, READ_SHARES),
  setReadShare(readShare) {
    storeChoice(READ_SHARE_KEY, readShare, readShare === READ_SHARES[0]);
    set({ readShare });
  },
  readStyle: readChoice(READ_STYLE_KEY, READ_STYLES),
  setReadStyle(readStyle) {
    storeChoice(READ_STYLE_KEY, readStyle, readStyle === 'soft');
    applyReadStyle(readStyle);
    set({ readStyle });
  },
  readCover: readCover(),
  setReadCover(readCover) {
    storeChoice(READ_COVER_KEY, readCover, readCover === READ_COVERS[0]);
    applyReadAid(useUiStore.getState().readAid, readCover);
    set({ readCover });
  },
  readHintSeen: readFlag(READ_HINT_KEY),
  markReadHintSeen() {
    storeChoice(READ_HINT_KEY, '1', false);
    set({ readHintSeen: true });
  },
  moduleColors: readChoice(MODULE_COLORS_KEY, MODULE_COLOR_MODES),
  setModuleColors(moduleColors) {
    storeChoice(MODULE_COLORS_KEY, moduleColors, moduleColors === 'on');
    applyModuleColors(moduleColors);
    set({ moduleColors });
  },
  colorMode: readChoice(COLOR_MODE_KEY, COLOR_MODES),
  setColorMode(colorMode) {
    storeChoice(COLOR_MODE_KEY, colorMode, colorMode === 'full');
    applyColorMode(colorMode);
    set({ colorMode });
  },
  pictures: readChoice(PICTURES_KEY, PICTURES),
  lastPictures: (() => {
    const p = readChoice(PICTURES_KEY, PICTURES);
    return p === 'tidy' ? 'playful' : p;
  })(),
  setPictures(pictures) {
    storeChoice(PICTURES_KEY, pictures, pictures === 'playful');
    applyPictures(pictures);
    set(pictures === 'tidy' ? { pictures } : { pictures, lastPictures: pictures });
  },
  picturesOffList: readClosedAreas(PICTURES_OFF_KEY),
  setPictureShown(moduleId, shown) {
    set((s) => {
      const picturesOffList = shown
        ? s.picturesOffList.filter((m) => m !== moduleId)
        : [...s.picturesOffList.filter((m) => m !== moduleId), moduleId];
      storeChoice(PICTURES_OFF_KEY, JSON.stringify(picturesOffList), picturesOffList.length === 0);
      return { picturesOffList };
    });
  },
  motion: readChoice(MOTION_KEY, MOTIONS),
  setMotion(motion) {
    storeChoice(MOTION_KEY, motion, motion === 'system');
    applyMotion(motion);
    set({ motion });
  },
  homeView: readChoice(HOME_VIEW_KEY, HOME_VIEWS),
  setHomeView(homeView) {
    storeChoice(HOME_VIEW_KEY, homeView, homeView === 'calm');
    set({ homeView });
  },
  showPreview: readFlag(SHOW_PREVIEW_KEY),
  setShowPreview(showPreview) {
    storeChoice(SHOW_PREVIEW_KEY, '1', !showPreview);
    set({ showPreview });
  },
  cockpit: readFlag(COCKPIT_KEY) || readFlag(COCKPIT_START_KEY),
  setCockpit(cockpit) {
    storeChoice(COCKPIT_KEY, '1', !cockpit);
    set({ cockpit });
  },
  cockpitStart: readFlag(COCKPIT_START_KEY),
  setCockpitStart(cockpitStart) {
    storeChoice(COCKPIT_START_KEY, '1', !cockpitStart);
    set({ cockpitStart });
  },
  cockpitAwake: readFlag(COCKPIT_AWAKE_KEY),
  setCockpitAwake(cockpitAwake) {
    storeChoice(COCKPIT_AWAKE_KEY, '1', !cockpitAwake);
    set({ cockpitAwake });
  },
  sidebar: readChoice(SIDEBAR_KEY, SIDEBARS),
  setSidebar(sidebar) {
    storeChoice(SIDEBAR_KEY, sidebar, sidebar === 'wide');
    set({ sidebar });
  },
  closedAreas: readClosedAreas(),
  openAreas: readClosedAreas(AREAS_OPEN_KEY),
  toggleAreaOpen(area, openNow) {
    set((s) => {
      const open = openNow ?? !s.closedAreas.includes(area);
      const closedAreas = open
        ? [...s.closedAreas.filter((a) => a !== area), area]
        : s.closedAreas.filter((a) => a !== area);
      const openAreas = open
        ? s.openAreas.filter((a) => a !== area)
        : [...s.openAreas.filter((a) => a !== area), area];
      storeChoice(AREAS_CLOSED_KEY, JSON.stringify(closedAreas), closedAreas.length === 0);
      storeChoice(AREAS_OPEN_KEY, JSON.stringify(openAreas), openAreas.length === 0);
      return { closedAreas, openAreas };
    });
  },
  closedGroups: readClosedAreas(GROUPS_CLOSED_KEY),
  toggleGroupOpen(key) {
    set((s) => {
      const closedGroups = s.closedGroups.includes(key)
        ? s.closedGroups.filter((g) => g !== key)
        : [...s.closedGroups, key];
      storeChoice(GROUPS_CLOSED_KEY, JSON.stringify(closedGroups), closedGroups.length === 0);
      return { closedGroups };
    });
  },
  paletteOpen: false,
  setPaletteOpen: (paletteOpen) => set({ paletteOpen, paletteWrite: false }),
  paletteWrite: false,
  openWritePalette: () => set({ paletteOpen: true, paletteWrite: true }),
  quickAddOpen: false,
  quickAddType: undefined,
  setQuickAddOpen: (quickAddOpen, type) =>
    set({ quickAddOpen, quickAddType: quickAddOpen ? type : undefined }),
  shortcutsOpen: false,
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  toolsOpen: false,
  activeTool: null,
  openTools: (toolId = null) => set({ toolsOpen: true, activeTool: toolId }),
  closeTools: () => set({ toolsOpen: false, activeTool: null }),
  homeEditing: false,
  setHomeEditing: (homeEditing) => set({ homeEditing }),
  toasts: [],
  toast(message, action, icon, lead) {
    const id = ++toastId;
    set((s) => ({
      toasts: [...s.toasts, { id, message, action, icon, lead }].slice(-MAX_TOASTS),
    }));
    return id;
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

/** The "Bilder" choice of this device (`tidy | subtle | playful`). */
export const usePictures = (): PicturesChoice => useUiStore((s) => s.pictures);

/** False while the user switched off this module's picture ("Bild zeigen"). */
export const usePictureShown = (moduleId: string): boolean =>
  useUiStore((s) => !s.picturesOffList.includes(moduleId));
