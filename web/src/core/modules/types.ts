import type { SignId } from '@/ui/scene/signs/types';
import type { SpotId } from '@/ui/scene/spots/types';
import type { ModuleAutomation } from '@/core/automation/module';
import type { ComponentType } from 'react';
import type { z } from 'zod';
import type { ExternalEvent } from '@/core/connectors/types';
import type { EntityLink, LegacyLink } from '@/core/entitylinks/types';
import type { PlatformKind } from '@/core/platform/types';
import type { OnboardingDef } from '@/core/importer/types';
import type { SeedMeta } from '@/core/seed/types';
import type {
  ModuleFieldGroup,
  SettingsCategoryId,
  SettingsLevel,
} from '@/core/settings/registry/types';
import type { SetupStepDef } from '@/core/setup/types';
import type { IconName } from '@/ui/icons';

type LazyComponent = () => Promise<{ default: ComponentType }>;

/**
 * Preferred page width of a route (see `layout/PageContainer`): `narrow` ≈ 720 px (forms),
 * `content` ≈ 1120 px (default, single-column lists), `wide` ≈ 1600 px (calendar, dashboards,
 * card grids), `full` uses the whole area. Identity 4.0 adds two layouts that say what the page is, not only how
 * wide: `reading` = one column at a reading measure (56–64 rem: lists you read from top to bottom) and `split` =
 * master–detail (the list at the page width, the detail in the panel of `SplitView`, DESIGN-SPEC § 2).
 */
export type PageLayout = 'narrow' | 'content' | 'reading' | 'split' | 'wide' | 'full';
export const PAGE_LAYOUTS: readonly PageLayout[] = [
  'narrow',
  'content',
  'reading',
  'split',
  'wide',
  'full',
];

/**
 * Navigation area of a module (sidebar groups, bottom navigation, area page tabs). Areas are
 * navigation only: modules never import each other because they share an area.
 */
export const AREAS = ['plan', 'money', 'household', 'knowledge', 'vault', 'system'] as const;
export type AreaId = (typeof AREAS)[number];

export interface ModuleRoute {
  /** Absolute path; must start with `/<module id>`. A trailing `/*` lets the module own sub-routes. */
  path: string;
  label: string;
  /** Show in the sidebar / bottom navigation. */
  nav?: boolean;
  /** Overrides the module's `layout` for this route. */
  layout?: PageLayout;
  component: LazyComponent;
}

export interface CollectionDef {
  /** Zod schema of the user data (without the sync envelope). */
  schema: z.ZodObject;
  /** Extra Dexie indexes (besides id, updatedAt). */
  indexes: string[];
  /**
   * Device-local data (caches such as fetched news articles): stored with the same envelope, but
   * never queued for sync and not part of the JSON backup. Repos must be created with
   * `{ local: true }` (see `createCollectionRepo`).
   */
  local?: boolean;
  /**
   * `false` keeps the collection out of the data API and the JSON import (collections owned by a
   * connector, e.g. `calendar.external`). Device-local collections are always left out.
   */
  dataApi?: false;
  /**
   * `true`: what the collection holds is about him and stays his own (the planner's measured durations, package 8).
   * Synced between his own devices and kept in his own backup, but never in a share file for someone else and not
   * counted in a diagnosis, and never offered to the data API (`apiCollections`) or counted on a home widget.
   */
  personal?: true;
  /**
   * Optional hand-written example in the import format (see `core/dataapi`): plain field names,
   * money as a number in euro, references by title. Made-up data only. Without it the example is
   * generated from the schema.
   */
  example?: Record<string, unknown>;
}

export interface ModuleContext {
  /** Dexie-free hook for data migrations; implemented in core/modules/migrate.ts. */
  moduleId: string;
  forEachRecord(
    collection: string,
    fn: (record: Record<string, unknown>) => Record<string, unknown> | void,
  ): Promise<void>;
}

/**
 * Fixed module palette v3 (tokens.css `--mod-<hue>`, light + dark, contrast-checked; `tokens.test.ts`
 * keeps every hue ≥ 3:1 on the surfaces, ≥ 25° of hue away from the status colours and ≥ 25° from every
 * other hue). Ten hues in steps of 26° of HSL hue plus `slate`, the grey. The "Ruhig" colour mode and the
 * "Modulfarben" switch turn all of them into the quiet text colour.
 */
export const MODULE_HUES = [
  'lime',
  'moss',
  'fern',
  'teal',
  'ocean',
  'sky',
  'cobalt',
  'indigo',
  'violet',
  'orchid',
  'slate',
] as const;
export type ModuleHue = (typeof MODULE_HUES)[number];

/**
 * Head variants of the module frame (Identity 4.0, `docs/design/MODULE-IDENTITY.md` "4.0"): two, where identity v3 had
 * nine silhouettes.
 * - `standard` one title row (plate, eyebrow, h1, one figure with its context line, the module's one filled action on
 *   the desktop) and the page's tabs at its lower edge; no tint, no pattern, no signature slot.
 * - `stage` the same title row above a stage that may be taller: the module's backdrop and its signature block
 *   (weather: the sky; music: the cover). It stays above the fold.
 */
export const HEAD_VARIANTS = ['standard', 'stage'] as const;
export type HeadVariant = (typeof HEAD_VARIANTS)[number];
/**
 * Size of the signature slot in the head (`layout/AreaFrame`), set by the head variant: the standard head has none
 * (the module's mark lives on its widget, its empty state and its library card; a block the page still brings lies in
 * the page, under the head), the stage has the whole stage (`L`). `S` and `M` remain the sizes of a mark and a block
 * for the heads outside the module frame (settings, tools).
 */
export const SLOT_SIZES = ['S', 'M', 'L'] as const;
export type SlotSize = (typeof SLOT_SIZES)[number];
export const SIGNATURE_SLOTS: Readonly<Record<HeadVariant, SlotSize | 'none'>> = {
  standard: 'none',
  stage: 'L',
};
/**
 * Shape of a module's widget on the overview (identity v3 § 5), bound to the head variant: `kennzahl` figure + sparkline,
 * `zeitleiste` time rail, `fortschritt` rings or bars, `cover` cover + player, `himmel` sky band, `kacheln` 2 × 2 tiles,
 * `status` lock plate + one action, `notiz` first lines in serif, `fokus` one task large, `faellig` rows with state
 * badges, `checkliste` rows with checkboxes. The bodies live in `@/ui/widgets` (`KennzahlBody`, `KachelnBody`, …).
 */
export const WIDGET_VARIANTS = [
  'kennzahl',
  'zeitleiste',
  'fortschritt',
  'cover',
  'himmel',
  'kacheln',
  'status',
  'notiz',
  'fokus',
  'faellig',
  'checkliste',
] as const;
export type WidgetVariant = (typeof WIDGET_VARIANTS)[number];
/**
 * The one thing a module or a tool is recognised by (identity v3.1): one library for both in `@/ui/identity`
 * (`Signature`, `SIGNATURE_MARKS`). Every id here has a drawing: a mark at size `S` and, for the ones with a
 * block, a decoration at `M`/`L`. The frame renders it in the head's signature slot unless the module fills
 * the slot itself (`HeroSlot area="signature"`). Decoration only: no user data, works without colour.
 * `identity.test.tsx` renders every id; `none` is for a module whose head has nothing to say (checked by
 * `check:modules`: `none` plus a `HeroSlot` in the page is a warning).
 */
export const SIGNATURES = [
  // modules
  'sky',
  'coverTone',
  'bankCard',
  'ring',
  'calendarLeaf',
  'stopwatch',
  'todayCard',
  'receipt',
  'bill',
  'cycle',
  'envelope',
  'shelf',
  'avatarRing',
  'pin',
  'pinboard',
  'notePaper',
  'bubble',
  'addressBar',
  'stamp',
  'masthead',
  'folderTab',
  'vaultDoor',
  'gauges',
  'arrowProgress',
  'weekBars',
  'dumbbell',
  'dial',
  'handoff',
  // tools
  'display',
  'flow',
  'globe',
  'dice',
  'qrFrame',
  'idCard',
  'photoFrame',
  'pageStack',
  'viewfinder',
  'terminal',
  'splitPage',
  'pattern',
  'none',
] as const;
export type SignatureId = (typeof SIGNATURES)[number];
export const TYPE_ACCENTS = ['sans', 'thin', 'mono', 'serif'] as const;
export type TypeAccent = (typeof TYPE_ACCENTS)[number];
export const CARD_SHAPES = ['soft', 'round', 'sharp'] as const;
export type CardShape = (typeof CARD_SHAPES)[number];

/**
 * How a module is recognised at a glance (DECISIONS → ui-shell "Module identity", v3.1): its hue from the
 * palette (icon plate, head tint, active navigation, chart series), the shape of its main widget, the variant
 * of its head and the signature in the head's slot. The area's pattern comes from `ModuleManifest.area`; the
 * icon is `ModuleManifest.icon`. Required fields: `validateManifest` and `npm run check:modules` enforce them,
 * and app-wide no two modules share hue + head + widget (`scripts/lib/checkIdentity.ts`). The "Ruhig" colour
 * mode and "Modulfarben: Aus" turn every hue grey and the patterns off; head variant and signature stay.
 */
export interface ModuleIdentity {
  hue: ModuleHue;
  /** Second hue of the head gradient and of the second chart series; default: derived from `hue`. Never equal to `hue`. */
  hue2?: ModuleHue;
  /** Shape of the overview widget (`WIDGET_VARIANTS`); a `WidgetDef.variant` overrides it for one widget. */
  widget: WidgetVariant;
  head: HeadVariant;
  signature: SignatureId;
  /** Typography accent for the head's figures and title only (`thin` numerals, `mono` times, `serif` titles). */
  type?: TypeAccent;
  /** Corner radius of the module's cards: `soft` 16 px (default), `round` 20 px, `sharp` 10 px. */
  shape?: CardShape;
  /**
   * The module's entry page has views (`PageHeader views`): the head keeps the row of the tabs from the first paint,
   * before the page's code has arrived, so nothing under the head moves (U01). Guard: `e2e/seed/head-height.seed.spec.ts`
   * compares it with the page.
   */
  tabs?: boolean;
  /**
   * The module's entry page paints parts that come from reads after the first paint (0b-8): the weather's
   * severe-weather hint in the stage (a pill under the temperature) and its scene need the forecast; the music stage and the page
   * below it need the connection, what plays, the player and the start view. The frame lays the notice, the head and
   * the page out unpainted until the page says those reads are back (`useHeadReady`), at most `FIRST_READ_HOLD_MS`
   * (0.6 s; after that the page is `late` and keeps its form), so nothing that arrives with them pushes down what is
   * already on the screen. Hook: `layout/firstReadHold.ts`. Guards: `e2e/seed/open-shift.seed.spec.ts`,
   * `open-shift-music.seed.spec.ts`, `open-hold.seed.spec.ts` (slow network too). Was `notice` for the weather until
   * 2026-11.
   */
  firstRead?: boolean;
}

export type WidgetSize = 's' | 'm' | 'l';
export const ALL_WIDGET_SIZES: readonly WidgetSize[] = ['s', 'm', 'l'];

/**
 * A preview of a module on the home screen. Every module offers at least one (enforced by
 * `registry.test.ts` and `npm run check:modules`). The component loads lazily, reads its own data
 * with `useLiveQuery`, and shows an empty state with a primary action when there is no data.
 */
/**
 * How finished a module, tool, widget or settings section is. `preview` = built and usable, but
 * hidden from the library, toolbox, palette, home catalogue and settings until "In Arbeit anzeigen"
 * (Settings → Darstellung → Mehr Felder anzeigen) is on; then it shows with an "In Arbeit" badge.
 * Only catalogues and default lists hide it: data, routes and anything the user switched on stay.
 */
export type Maturity = 'stable' | 'preview';

export interface WidgetDef {
  /** Unique within the module; the stored key is `<moduleId>:<id>`. */
  id: string;
  title: string;
  /** Sizes the user can pick in the edit mode (`defaultSize` must be one of them). */
  sizes: readonly WidgetSize[];
  defaultSize: WidgetSize;
  /** Shape of this widget when it differs from the module's `identity.widget` (a module with two widgets of two shapes). */
  variant?: WidgetVariant;
  component: LazyComponent;
  /** Where the title links to (a small arrow in the widget header), usually the module page. */
  to?: string;
  /**
   * A widget inherits the module's `maturity`; `'preview'` here tightens it for this widget only
   * (hidden from the home catalogue until "In Arbeit anzeigen" is on, see `home/maturity.ts`).
   */
  maturity?: 'preview';
  /**
   * An optional control at the end of the widget head, drawn by `home/Home.tsx` outside edit mode (finance's
   * "Werte ausblenden" eye on `finance:free` and `finance:balance`). One small button; never a second primary.
   */
  headAction?: LazyComponent;
  /** The widget's picture (living scenes, CONCEPT-KIT §4); absent = no picture, the card stays as it is. */
  picture?: WidgetPicture;
  /**
   * The lazy hook that says whether the widget is not set up yet (weather without a place, music without a connection,
   * no vault yet). Not set up: the overview's "Ausführlich" lists it in the one row „Noch einzurichten“ (name + this
   * step) instead of a card (QA round 7 H1). Never reads entries; a flag and a step only.
   */
  setup?: WidgetSetupLoader;
}

/** The next step of a widget that is not set up yet: the button's words and where it leads. */
export interface WidgetSetupStep {
  action: string;
  to: string;
  /** The setup assistant's step for the same thing: while the overview's setup line names it, the row leaves it out. */
  stepId?: string;
}
/** `WidgetDef.setup`'s hook: the step while not set up, `null` once set up, `undefined` while it still reads. */
export type WidgetSetupLoader = () => Promise<{
  default: () => WidgetSetupStep | null | undefined;
}>;

/** The lazy hook of a picture's vars (a widget's `picture.vars`, a module's `scene.vars`): one type for both. */
export type PictureVarsLoader = () => Promise<{ default: () => unknown }>;

/**
 * How a widget shows a picture. Modules never hold drawing code: they give variables, the kit (`ui/scene`) owns
 * every drawing and decides where it shows. `accounts` never sets it (`exclusion.test.ts`).
 */
export interface WidgetPicture {
  /** 2 = a scene (counts toward the overview's cap), 1 = a sign or sky tiles. */
  step: 1 | 2;
  /** Step 2: the crop of the landscape with the module's things (`ui/scene/spots`). */
  spot?: SpotId;
  /** Step 1: the card's sign; step 2: the fallback sign. Absent: the card keeps its grey mark. */
  sign?: SignId;
  /**
   * The lazy hook that reads the module's own data and returns the spot's vars (and the sign's value), `null` for
   * nothing to show, `undefined` while it still loads. Loaded only when a picture is shown (`usePictureVars`).
   */
  vars?: PictureVarsLoader;
  /** The weather card only: it draws its own scene (as built) and is untouched by "Bilder". */
  own?: true;
  /**
   * Step 2: the picture's place on a card in the overview's "wide place" (size m or l, page ≥ 44rem, viewport ≥ 900 px;
   * pictures round 2): `corner` (default, as built: the right 44 %), `upright` (a band of 184 px at the right edge over
   * the card's whole height) or `none` (no picture there). Every other card has the strip at its foot, whatever this says.
   */
  wide?: 'corner' | 'upright' | 'none';
}

/**
 * A module's panorama-only picture (living scenes, package 3b; the planner's way): its things at `spot` in the
 * overview's panorama „Mein Tag“ – never a card, never a sign, so it takes no place among the scene cards. Keyed
 * `<moduleId>:scene` (`ui/scene/usePictureVars.tsx`; the widget id `scene` is reserved, `check:modules`); obeys
 * „Bilder“ (only „Verspielt“ shows the panorama) and the module's „Bild zeigen“. `accounts` never has one
 * (`core/modules/sceneExclusion.test.ts`).
 */
export interface ModuleScene {
  spot: SpotId;
  /** The lazy hook that returns the spot's vars (`null`: nothing to show, `undefined`: still loading), as `WidgetPicture.vars`. */
  vars: PictureVarsLoader;
}

/* ---- Money contributions (finance & saving, docs/design/finance-saving/handoff/00-common.md) ---- */

/** Goal money a module keeps aside; it lowers "Noch frei" only when `accountId` names an account that counts. */
export interface Reserve {
  goalId: string;
  accountId?: string;
  amountMinor: number;
  currency: string;
}
export interface ReservesSource {
  list(ctx: { today: string }): Promise<Reserve[]>;
}

/** A module's own line on the card "Geld" (Budgets: proposal, rest) with at most three actions. */
export interface MoneyNotice {
  id: string;
  /**
   * The sentence. An amount in it stands as a slot `\u2063<i>\u2063` (index into `amounts`), so the card can mask it
   * with "Werte ausblenden" and read "Betrag ausgeblendet".
   */
  text: string;
  amounts?: string[];
  /** The sentence while values are hidden, when the masked one would read wrong (COPY "askHidden"). */
  hiddenText?: string;
  /**
   * A confirmation that took the question's place ("150,00 € für Urlaub zurückgelegt." + "Rückgängig"): the card
   * speaks it once in its live region and moves the focus to its first action.
   */
  done?: boolean;
  actions: {
    label: string;
    variant: 'primary' | 'secondary' | 'ghost';
    run(): Promise<void>;
    /** After `run`, open this route (an action that continues on the module's page). */
    to?: string;
  }[];
}
export type MoneyRow =
  | {
      kind: 'budget';
      key: string;
      title: string;
      to: string;
      categoryId: string;
      currency: string;
      limitMinor: number;
      spentMinor: number;
      remainingMinor: number;
      pct: number;
      tone: 'ok' | 'warn' | 'over';
    }
  | {
      kind: 'goal';
      key: string;
      title: string;
      to: string;
      currency: string;
      savedMinor: number;
      targetMinor: number;
    };
/** Sorted as CONCEPT §2: budgets by least left in per cent, then name; goals by nearest to target. */
export interface MoneyRowsSource {
  list(ctx: { today: string }): Promise<{ rows: MoneyRow[]; notices: MoneyNotice[] }>;
}

/* ---- AI schema (compact, sent to the LLM in stage 2; never contains user data) ---- */
export type AiFieldType =
  | 'text'
  | 'num'
  | 'money'
  | 'date'
  | 'ts'
  | 'bool'
  | 'tags'
  /** Recurrence rule object (`core/recurrence`); can be set when creating, not filtered on. */
  | 'recurrence'
  | `enum:${string}`;

export interface AiCollectionSchema {
  /** Short German label, e.g. "Rechnung". */
  label: string;
  fields: Record<string, AiFieldType>;
  /** Field that places an entry on the calendar / timeline. */
  dateField?: string;
  /** Field shown as headline in results. */
  titleField: string;
  /** Fields covered by full text search. */
  searchable?: string[];
  /** The value a field means when an entry has none (older entries); queries filter with it. */
  defaults?: Record<string, string | number | boolean>;
}

/** What an assistant action does to the collection it targets. */
export type AiActionKind = 'create' | 'update' | 'delete' | 'transition';

export interface AiActionExample {
  /** An invented German sentence a user could type. */
  input: string;
  /** Field values (aiSchema field names, money in cents, dates YYYY-MM-DD) the action should produce. */
  output: Record<string, unknown>;
  /** update / transition / delete: the title of the entry the sentence talks about (the entry the
   *  collection's `create` example produces). */
  target?: string;
}

/**
 * One thing the assistant may do in a module (`create`, `update`, `delete`, or a `transition` such as
 * "mark paid"). Nothing runs without the user's confirmation in the preview; the module only
 * describes the shape. Modules without `actions` stay read-only for the assistant.
 */
export interface AiActionDef {
  kind: AiActionKind;
  /** Key of `aiSchema.collections` (and `dataSchema.collections`). */
  collection: string;
  /** Short German label, e.g. "Rechnung anlegen". */
  label: string;
  /** One short German sentence (sent to the model, keep it tiny). */
  description: string;
  /** Fields the action may set (subset of the aiSchema collection's fields); `create`/`update` only. */
  fields?: string[];
  /** Fields that must be present before the preview can be confirmed (subset of `fields`). */
  required?: string[];
  /** `update` only: text fields whose new value is added after the stored text instead of replacing it (subset of `fields`). */
  append?: string[];
  /** `transition`: the patch applied to the target, e.g. `{ status: 'paid' }`. */
  set?: Record<string, unknown>;
  /** At least one; they are run through validation → preview → undo by the registry test. */
  examples: AiActionExample[];
  /** Hints for the free rule parser (stage 0, no tokens). Plain data; the parser lives in core. */
  parse?: AiActionParseHints;
  /** `create` only: at most this many live rows; the preview then shows `error: 'full'` and writes nothing. */
  maxActive?: number;
}

/** Which part of a sentence fills which field. Each role maps to a field of `AiActionDef.fields`; `estimate` = an effort in minutes („2 Std“). */
export type AiRole =
  | 'title'
  | 'amount'
  | 'date'
  | 'startDate'
  | 'recurrence'
  | 'time'
  | 'note'
  | 'url'
  | 'quantity'
  | 'estimate';

export interface AiActionParseHints {
  /**
   * Lowercase German words (or stems) that point at this action: for `create` the module's noun
   * ("rechnung"), for a `transition` the state ("bezahlt"). Matched on word starts after folding
   * umlauts, so "rechnungen" also matches "rechnung".
   */
  keywords: string[];
  /** Field per role; defaults are derived from the field types when omitted. */
  roles?: Partial<Record<AiRole, string>>;
  /**
   * Values applied when the sentence says nothing (aiSchema field names, e.g. `{ kind: 'expense' }`);
   * the string `'@today'` means the current date.
   */
  defaults?: Record<string, unknown>;
  /** Enum fields chosen by words in the sentence: field → value → words (e.g. `kind → income → ['gehalt']`). */
  values?: Record<string, Record<string, string[]>>;
  /** "Milch, Eier und Brot" becomes three entries. */
  splitItems?: boolean;
  /**
   * This action is the default for a sentence without any module word that carries the signal:
   * a clock time with a date (`dateTime`), an amount (`amount`), a link (`url`) or just a date (`date`).
   */
  fallback?: 'url' | 'dateTime' | 'amount' | 'date';
  /** A date without a year means the most recent one ("am 28.9." in October is last month), e.g. bookings. */
  pastDates?: boolean;
}

/** Runs a `transition`/`update` through module logic (e.g. "paid" also tells finance via the bus). */
export interface AiActionHandler {
  apply(id: string, patch: Record<string, unknown>): Promise<void>;
  /** Undo counterpart; without it the previous values are written back directly. */
  revert?(id: string, before: Record<string, unknown>): Promise<void>;
}

export interface ModuleAiSchema {
  description: string;
  collections: Record<string, AiCollectionSchema>;
  /** Write actions, key = short English id (`create`, `markPaid`, …). Optional; see `AiActionDef`. */
  actions?: Record<string, AiActionDef>;
  /**
   * Named read-only calculations the module answers locally (see `contributions.aiComputed`),
   * name → short German description, e.g. `balance: 'Kontostand'`.
   */
  computed?: Record<string, string>;
}

/** Answer of a computed view: labelled, already formatted lines. */
export interface AiComputedResult {
  title: string;
  lines: { label: string; value: string }[];
}

/* ---- Settings ---- */
export interface SettingField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'boolean' | 'select';
  options?: { value: string; label: string }[];
  help?: string;
  /** Block on the module's settings page; default `general`. */
  group?: ModuleFieldGroup;
  /** `advanced` fields sit behind the page's "Erweitert" fold; default `basic`. */
  level?: SettingsLevel;
}

export interface ModuleSettings {
  schema: z.ZodObject;
  defaults: Record<string, unknown>;
  /**
   * The rows of the module's settings page. A module with rows declares the loader
   * `fields: () => import('./settingsFields').then((m) => m.fields)` (out of the start bundle, pinned by
   * `core/settings/fields.test.ts`); `[]` for none. Read them only through `core/settings/fields.ts`.
   */
  fields: SettingField[] | (() => Promise<SettingField[]>);
  /** Settings category of this module's section; default `module` (own sub-section under "Module"). */
  category?: SettingsCategoryId;
  /** Sort order inside the category; default 100. */
  order?: number;
  /** Extra search terms (German). */
  keywords?: string[];
  /**
   * A module's own title for one of the fixed blocks (finance: its `display` block is "Hilfen vor dem Ausgeben",
   * finance & saving package 2). The blocks and their order stay the same for every module.
   */
  blockTitles?: Partial<Record<ModuleFieldGroup, string>>;
  /**
   * One quiet row a module adds right after one of its fields (`after`, a field key) on its settings page: a button with
   * its own confirm and undo (the planner's „Gemessene Zeiten löschen“ beside its switch, package 8). Never a setting of
   * its own – those are `fields`. Several rows, each after its own field: a list (finance: the link rows after "Geht
   * das?" and the bank folder after the forecast range, package 4b).
   */
  extra?: SettingsExtra | readonly SettingsExtra[];
}

/** One module-owned row on its settings page, right after the field `after`. */
export interface SettingsExtra {
  after: string;
  component: LazyComponent;
}

/** `ModuleSettings.extra` as a list. */
export const settingsExtras = (s: Pick<ModuleSettings, 'extra'>): readonly SettingsExtra[] =>
  s.extra === undefined ? [] : 'after' in s.extra ? [s.extra] : s.extra;

/* ---- Contributions (registry-mediated, so modules never import each other) ---- */
export interface QuickAddAction {
  id: string;
  label: string;
  /** Route to open; the page reads `?new=1` to open its create form. */
  to: string;
  /**
   * Not a new entry but a check or tool (finance "Passt das?"): Strg+K lists it under its own
   * name, without the "Neu: …" prefix (QA 8 D4).
   */
  notNewEntry?: boolean;
}

/** Inclusive date range, 'YYYY-MM-DD'. */
export interface DateRange {
  from: string;
  to: string;
}

/** One entry on the calendar / timeline, contributed by any module. */
export interface CalendarItem {
  /** Unique within its source. */
  id: string;
  /** Module id that contributed the item. */
  source: string;
  kind: string;
  title: string;
  date: string;
  /** 'HH:mm'; absent for all-day items. */
  time?: string;
  endTime?: string;
  /** Last day of an entry that spans several days; set on its first day only. */
  endDate?: string;
  /** True on the days after the first of a multi-day entry. */
  continued?: boolean;
  /** On a `continued` day of an entry with a clock time (a trip from 20:00 to Thursday 08:00): the day is taken whole. */
  timedSpan?: true;
  allDay: boolean;
  done?: boolean;
  /** Route to open when the item is activated. */
  to?: string;
  /** Colour of an external calendar ('#rrggbb'). */
  color?: string;
  location?: string;
  /** Travel time to the appointment in minutes („Wegzeit“, own calendar events only): the leave-on-time aid reads it. */
  travelMinutes?: number;
  /** Link that opens the item in the service it came from. */
  url?: string;
  /** The person or client the entry is for (id of a People record), if the source knows one. */
  personId?: string;
  /** True for events copied from an outside service (read-only). */
  external?: boolean;
  /**
   * The thing behind this item when `id` is an occurrence (an event of a series: `<eventId>:<date>`): what links point
   * to (`linkTarget` resolves it). Absent for items that are no link target of their source (external events).
   */
  entityId?: string;
  /** The item is one occurrence of a series (a recurring event): a link for it names its day. */
  series?: true;
}

export type CalendarSource = (range: DateRange) => Promise<CalendarItem[]>;

/**
 * Where connectors put external calendar events. The calendar module implements it, so connectors
 * never touch the database or import a module.
 */
export interface ExternalCalendarSink {
  /**
   * Applies one sync of one source calendar. `replaceAll` = `upsert` is the complete window: stored
   * events of that calendar that are not in it are removed.
   */
  apply(args: {
    source: string;
    calendarId: string;
    color?: string;
    upsert: ExternalEvent[];
    removeExtIds: string[];
    replaceAll: boolean;
  }): Promise<{ added: number; updated: number; removed: number }>;
  /** Removes what a source (or one of its calendars) created; returns the number of events. */
  clear(source: string, calendarId?: string): Promise<number>;
  /** How many events a source has stored (for the settings card). */
  count(source: string): Promise<number>;
  /** Keys (date|time|normalised title) of all stored events – for de-duplicating suggestions. */
  knownKeys(): Promise<Set<string>>;
}

/** A notification that should fire at `at` (epoch ms). `key` must be stable per occurrence. */
export interface DueNotification {
  key: string;
  at: number;
  title: string;
  body?: string;
  url?: string;
  /** The reminder's own title when `title` is reworded (a repeat: "Noch offen: …"); "Später" keeps this one. */
  baseTitle?: string;
  /**
   * An automatic extra (staged lead, follow-up, morning digest): the quiet hours move it to their
   * end. Notifications the user set explicitly (an event's own lead, "Später") are never moved.
   */
  soft?: boolean;
  /** The reminder is answered with "Genommen" (intake) instead of "Erledigt"; the same answer, no statistics. */
  taken?: boolean;
  /** Set on the hourly summary: the reminders folded into it, so the centre can list them by title. */
  members?: DueNotification[];
  /**
   * Set by the calm policy while "Stumm" is on: shown without sound or vibration. Modules never set
   * it themselves.
   */
  quiet?: boolean;
  /**
   * Never leaves this device: not uploaded for Web Push (the sync server would see title and text).
   * For notifications about third-party content such as new mail.
   */
  local?: true;
  /**
   * One of many of a dense series (a habit's reminder window every 30 min): where the OS holds only a
   * few alarms (Android, `nativeSchedule.ts`), single reminders and appointments go first.
   */
  series?: true;
  /**
   * A time the person set to the minute ("Erinnern um 16:30" in the planner): never folded into the hour's summary
   * and shown as a popup on Android (its own channel). Its repeats are ordinary repeats (capped, folded, dropped at
   * night).
   */
  exact?: true;
  /**
   * The source answers "Erledigt" and "Später" itself (event `reminder.answered`): "Später" moves the thing's own
   * time instead of writing a snooze entry, "Erledigt" ticks the thing. The answer is acknowledged as usual.
   */
  ownAnswer?: true;
  /** With `exact`: the person asked this time to vibrate as well (Android: its own channel); a `quiet` notice stays quiet. */
  loud?: true;
}

export type NotificationSource = (range: {
  from: number;
  to: number;
}) => Promise<DueNotification[]>;

/**
 * A block of the overview that lists single things itself: the agenda ("Heute · Morgen · diese Woche"), the "Heute"
 * card, or the head's morning lines of „Kurz“ (QA 8 T2): `dayLines` = the line „Heute“ names today's appointments,
 * `dueLine` = the line „Fällig“ names today's ToDo deadlines (`AttentionItem.dueNames`).
 */
export type AttentionCover = 'agenda' | 'today' | 'dayLines' | 'dueLine';

/** One ToDo deadline of today or earlier, for the head's line „Fällig“ (QA 8 T2). */
export interface DueName {
  /** The thing's id in its module (a ToDo's id). */
  id: string;
  title: string;
  /** The passed deadline (`YYYY-MM-DD`); absent = due today. Shown as a day, never as a growing count of days. */
  dueDate?: string;
  /** The source's own pick for „Jetzt dran“ (`todos/next.ts` `pickNext`). */
  next?: true;
}

/**
 * One entry of the home screen's "Jetzt wichtig" strip. `danger` is only for overdue / exceeded /
 * expired things, `accent` for "act today", `warning` for "running out soon / almost full".
 */
export interface AttentionItem {
  id: string;
  tone: 'danger' | 'accent' | 'warning';
  icon: IconName;
  title: string;
  /** Short context, e.g. "seit 3 Tagen" or "897,89 €". */
  detail?: string;
  to: string;
  /** Lower comes first within a tone. */
  rank?: number;
  /**
   * The thing is due today. Such an entry is never folded into "Kann warten" (and neither is a `danger`
   * one); everything else is. Only a source that reports "due today" sets it: the tone does not say it,
   * `accent` and `warning` are also worn by things of the coming days.
   */
  due?: 'today';
  /**
   * Blocks of the overview that list the same thing by itself. While one of them is on the page the
   * strip leaves the entry out, so nothing stands there twice (`home/attentionFold.ts`, `coveredIds`).
   */
  coveredBy?: readonly AttentionCover[];
  /**
   * One short phrase for the folded line when `n` entries of this kind (same id up to the second colon)
   * wait: "2 Budgets fast aufgebraucht". Without it the line shows the title.
   */
  foldSummary?: (n: number) => string;
  /**
   * The deadlines of this entry by name, oldest first, the pick of „Jetzt dran“ marked (the head's line „Fällig“ of
   * „Kurz“, QA 8 T2). Only the ToDos set it (`todos:today`); never a secret collection.
   */
  dueNames?: readonly DueName[];
}

/** Collects what needs attention now; modules may only read their own data. */
export type AttentionSource = (ctx: { today: string }) => Promise<AttentionItem[]>;

/**
 * One open thing a module offers the planner (`contributions.plannable`, docs/design/plan/CONCEPT.md §4).
 * The source keeps what it has (title, done, priority, due, estimate); the planner stores only its own
 * planning facts. Dates are 'YYYY-MM-DD', durations whole minutes.
 */
export interface PlannableItem {
  /** Unique within its source; the planner's item key is `<moduleId>:<id>`. */
  id: string;
  /**
   * The thing behind the row, where the row is one occurrence of it (subscriptions `<id>:<date>`, Unterlagen
   * `<id>:cancel:<date>`, routines `<id>:<due>`): the subscription's, document's or routine's own id. A link from
   * or to the row stores `<moduleId>:<entityId>` (`entityRefOf`), which the module's `linkTarget` resolves.
   * Missing = the row is the thing itself (`id`).
   */
  entityId?: string;
  /** What kind of thing it is (`task`, `invoice`, …), for the row's icon and wording. */
  kind: string;
  title: string;
  /** Route that opens the thing, usually `/<module>?open=<id>`. */
  to: string;
  durationMin?: number;
  priority?: 0 | 1 | 2 | 3;
  /**
   * `hard` = must be done by then (invoice, cancellation); a ToDo's own date is soft. `time` ('HH:mm', local) is
   * the hour of the deadline („Frist So 18:00“): shown and used for an opt-in reminder by the source; the plan
   * still places by day only.
   */
  due?: { date: string; hard: boolean; time?: string };
  /** Not before this day. */
  earliest?: string;
  /**
   * The day of a dated turn at its source (a training session, a routine's occurrence; planner rethink, CONCEPT-MIGRATION
   * §6): the planner shows the thing on that day without a placement row; moving it there writes one. Only those
   * sources set it.
   */
  day?: string;
  /** The day the source carries (a ToDo's `plannedFor`); the planner reads it as the earliest day. */
  plannedFor?: string;
  /** The planner's ownership mark on the source (a ToDo's `planMark`): `plannedFor` is planner-own only if `planMark.date === plannedFor`. */
  planMark?: { date: string; order: number; prior?: string };
  done?: boolean;
  personId?: string;
  /** @deprecated Read as `links[0]`; kept until every reader renders `links` (planner hub K1b). */
  link?: LegacyLink;
  /**
   * Every link of the thing, stored or computed by the source (CONCEPT-LINKS §1.1). Display only: never part of
   * the planner's input hash. First reader: planner hub K1b (the plan row); the ToDo source fills it since K1a.
   */
  links?: Omit<EntityLink, 'from'>[];
  /**
   * The main action of a row that has no tick (money, deadlines: „Bezahlt …“ → the module's own step, CONCEPT-LINKS
   * §2 L7). `to` is a route of the source module; the planner writes nothing. Display only. First reader: K1b.
   */
  action?: { label: string; to: string };
  /**
   * A fixed time window on the thing's day ('HH:mm' local, a training session at 18:00; missing `to` = `from` +
   * `durationMin`). The thing's day is `plannedFor`, else `earliest`; without one it is no fixed block. The planner
   * (S4) places it there at that time, never moves it, never calls it late; it is part of the input hash.
   */
  fixed?: { from: string; to?: string };
  /** A short line the row shows after the minutes (e.g. „Mahnung · 92,40 € bis 13.10.“); never in the title. */
  detail?: string;
  /** When the thing was created (epoch ms): the engine's tie-break "older first". */
  createdAt?: number;
  /**
   * The thing's own steps in order (planner hub 2, package 5a, CONCEPT-ROWS idea 5): a ToDo's checklist, a list's open
   * entries, a routine's steps of today's run – all of them: core drops the whole list when it holds more than
   * `STEPS_MAX` (a cut list would end the thing with steps still open), the thing is then a plain row. Display and
   * „Los“ only – never part of the planner's input hash; a tick goes back through `PlannableSource.onStepDone`.
   */
  steps?: { id: string; title: string; done: boolean }[];
  /**
   * A shared web address the thing came with (planner hub 2, package 1): the row's chip S7 „Im Browser öffnen · host“,
   * opened only on a tap, never fetched. Display only – never in the input hash, a copy text, the calendar chip, a
   * widget or a run's titles. Checked with `core/net/webAddress` where it is handed over, drawn and opened.
   */
  url?: string;
  /**
   * A turn of something that repeats (a routine, later a habit; planner day room, package 2a, CONCEPT §3): the planner
   * shows it in the day's routines group, never as the next step by itself, and offers it to no automatic placing.
   */
  recurring?: true;
  /**
   * A weekly turn (a habit „3× pro Woche“, planner day room 2b): this week's count against its target. The planner
   * shows such turns under „Diese Woche“ with „{done} von {of}“, formatted when drawn. `until`: the week's last day
   * ('YYYY-MM-DD', by the person's week start), so the planner can say how many days are left.
   */
  week?: { done: number; of: number; until?: string };
}

/** At most this many steps of one thing (CONCEPT-ROWS idea 5); a longer list is dropped by `collectPlannable`. */
export const STEPS_MAX = 40;

/**
 * Is a source's date the planner's own? Only while the mark carries the same day; every other combination
 * (no mark, a mark for another day, a mixed field-level merge) reads as the user's date – the safe direction,
 * because sync merges each field on its own. The one rule, used by the planner and by every source.
 */
export const isPlannerOwned = (x: Pick<PlannableItem, 'plannedFor' | 'planMark'>): boolean =>
  x.plannedFor !== undefined && x.planMark?.date === x.plannedFor;

/**
 * Time a module keeps free on a day without offering a thing to plan or tick (a habit with „Zeit im Plan
 * freihalten“, docs/design/plan/concepts/habits.md). Never a time window: the source does not say when.
 */
export interface PlanBlock {
  /** 'YYYY-MM-DD' */
  date: string;
  /** Unique within its source. */
  id: string;
  label: string;
  /** Whole minutes. */
  min: number;
}

/** The planner's view of a module's open things plus the write-back of the same contract (typed, no module import). */
export interface PlannableSource {
  /**
   * Open, plannable things only (no done, no „Irgendwann“, no subtasks) – except a `recurring` turn done today, listed
   * with `done: true` and `day` today so the routines group can say „{m} erledigt“ (planner day room 2a; never planned). `requested`: the ids of this module the
   * person asked into the plan („In den Plan“ on a thing without a date, CONCEPT-SOURCES §3.3); the flag stays the
   * planner's item row. No collector passes it yet: first writer and reader planner hub K2 / S3 (lists).
   */
  list(ctx: { today: string; until: string; requested?: string[] }): Promise<PlannableItem[]>;
  /**
   * Blocks of time on days inside the horizon (habits, package H1 / planner hub S4): the planner takes them off the
   * day's time like an appointment (`core/modules/contributions.ts` `collectPlanBlocks`, part of the input hash).
   */
  blocks?(ctx: { today: string; until: string }): Promise<PlanBlock[]>;
  /**
   * The planner assigned the thing to `date` (first session) at `order` inside that day, or took it out
   * (`date` undefined). A ToDo writes `plannedFor` + `planMark`; no `order` clears the mark.
   */
  onAssign?(id: string, date: string | undefined, order?: number): Promise<void>;
  /**
   * The planner lets go of the thing for good (the module is switched off): the source hands the user's
   * own date back (`planMark.prior`, also one in the past) or clears it, and drops the mark.
   */
  onRelease?(id: string): Promise<void>;
  /** Ticked off from the plan. */
  onDone?(id: string): Promise<void>;
  /**
   * One of the thing's `steps` ticked or unticked from the plan (its panel, „Los“; package 5a). The source writes the
   * step only – read fresh, so a sync's change to another step stays; the planner wraps each call in its own undo.
   */
  onStepDone?(id: string, stepId: string, done: boolean): Promise<void>;
  /**
   * „Schritt dazu“ in the thing's open row (QA 7 W4, P7): the source appends one open step of `title` to its own list of
   * steps (ToDos: the checklist), read fresh like `onStepDone`. `false` when nothing was written: the thing is gone or
   * done, the title is empty, or it holds `STEPS_MAX` steps already. Only a source with this method shows the field;
   * the planner wraps the call in its own undo and stores nothing of the step (never part of the input hash).
   */
  onStepAdd?(id: string, title: string): Promise<boolean>;
  /** The estimate was edited in the plan. */
  onEstimate?(id: string, minutes: number): Promise<void>;
  /**
   * „Nächste Wochen“ (use case „Tag kippt“): the person keeps the thing for later – open, not crossed out, out of
   * `list` until `later` is false again (ToDos: „Irgendwann“). Called inside the planner's undoable action only.
   * Comes with `listLater` (the planner uses neither without the other).
   */
  onLater?(id: string, later: boolean): Promise<void>;
  /**
   * The open things kept for later by `onLater` (same shape as `list`): the planner names them and recognises them.
   * Read by the planner's own surfaces only – never an export, data-API or AI path.
   */
  listLater?(): Promise<PlannableItem[]>;
  /**
   * „Kleiner machen …“ (use case „Tag kippt“, P1): the thing becomes its first step (`todayTitle`, same id, same day
   * and lock in the plan) and the rest becomes a new thing of the old title, without a day. Returns the new thing's id,
   * or `undefined` when there was nothing to split (gone or done meanwhile). Called inside the planner's undoable
   * action only; the planner never edits a source's title itself.
   */
  onSplitOff?(id: string, todayTitle: string): Promise<string | undefined>;
  /**
   * The planner turned the thing into something that is no task any more („Als Pause …“: a blocker of its day):
   * the source removes it (soft delete, never a purge) and returns the function that brings it back as it was (and
   * takes back what the removal created itself, e.g. the next instance of a series), or
   * `undefined` when there was nothing to remove (gone or done meanwhile). The planner records the function into its
   * own undoable action, next to the source's recorded writes, so it must be idempotent; one undo restores the
   * thing, its row and the plan.
   */
  onRemove?(id: string): Promise<(() => Promise<void>) | undefined>;
  /**
   * „Nicht im Plan zeigen“ / „Im Plan zeigen …“ (planner day room, package 2a): the module writes its own switch for
   * the thing behind a turn (`entityId`). Called inside the planner's undoable action only; one truth, the module's.
   */
  onShowInPlan?(entityId: string, show: boolean): Promise<void>;
  /**
   * What a tick from the plan (`onDone`) did beyond „done“, for the planner's toast (planner day room 3, COPY P18b/c):
   * `one` for a single tick („als heute bezahlt“), `many` for a batch („Rechnungen als heute bezahlt“). Invoices only.
   */
  doneNote?(): { one: string; many: string };
  /**
   * „Geschafft“ (planner day room 5, CONCEPT-LINKS L2): the things finished on `day`, read from the module's own done /
   * paid / log date – nothing is stored for it. `key` is the module's own id part (`<module>:` is added by the planner);
   * `title` follows the plan row's rule. `reopen: false` marks one `onReopen` must not take back (an invoice with part
   * payments). Read by the planner's own surfaces only – never an export, data-API or AI path; never for `accounts`.
   */
  listDone?(day: string): Promise<PlanDone[]>;
  /**
   * „Wieder öffnen“ from „Geschafft“: the module's own undo of done, only where it is the exact inverse of the done
   * flag and destroys nothing the person entered (ToDos, bookmarks, invoices without part payments). Called inside the
   * planner's undoable action only; a thing open meanwhile stays as it is. An invoice reopens as on its own page
   * (`markOpen`): finance takes back the booking it made for it – the plan's one undo brings it back.
   */
  onReopen?(key: string): Promise<void>;
  /**
   * The chooser „Im Plan zeigen …“ (package 2a): every thing of the module with its switch, `daily` when it comes round
   * every day. Read by the planner's own surfaces only – never an export, data-API or AI path.
   */
  planSwitches?(): Promise<{ entityId: string; title: string; shown: boolean; daily: boolean }[]>;
  /**
   * The overview's card „Heute“ (QA round 7 H3): this module's rows of `day` for one of the card's groups – „Heute dran“
   * (routines, ticked in place) or „Gewohnheiten“ (chips „+1“ / „Erledigt“). Every row of the day, not only those shown
   * in the plan; the card shows at most three per group. Read by the card alone – never an export, data-API or AI path;
   * never `accounts`. Comes with `onTodayTap`.
   */
  todayRows?(day: string): Promise<TodayRow[]>;
  /**
   * A row's one tap on the card „Heute“ (`TodayRow.tap`) on `day`: the module writes through its own repo, read fresh (a
   * row done elsewhere meanwhile writes nothing). The card wraps the call in its undoable action („Rückgängig“).
   */
  onTodayTap?(id: string, day: string): Promise<void>;
}

/** One row of the card „Heute“ (`PlannableSource.todayRows`, QA round 7 H3). Words only: no count, no percent. */
export interface TodayRow {
  /** Unique within the module; passed back to `onTodayTap`. */
  id: string;
  /** `due`: the group „Heute dran“ (a checkbox); `habits`: the group „Gewohnheiten“ (a chip). */
  group: 'due' | 'habits';
  title: string;
  /** What the tap does: `tick` a checkbox, `plus` the chip „+1“, `mark` the chip „Erledigt“. */
  tap: 'tick' | 'plus' | 'mark';
  /** Already reached today: the chip stays, calm, without a tap. */
  done?: boolean;
  /** Route that opens the thing. */
  to: string;
}

/**
 * What a link's target says about itself (CONCEPT-LINKS §1.1). `alive`: it exists here, `to` is its route and
 * `done` its own „Erledigt“ (paid, ticked) – a link only reads that, never writes it. `gone`: soft-deleted, never
 * synced to this device, or the id is not one of the module's. `elsewhere`: it cannot be told on this device (a mail
 * thread outside this device's cache); `url` is an external address that opens only on a tap.
 */
export type LinkState =
  | { state: 'alive'; title: string; to: string; done?: boolean }
  | { state: 'gone' }
  | { state: 'elsewhere'; url?: string };

/**
 * A module as a link target (`contributions.linkTarget`). Rules: reads only the module's own data, no network,
 * `id` is untrusted input (a foreign or malformed id resolves to `gone`, never to a request), a soft-deleted
 * entity is `gone`. Asked only through `resolveLink` (`core/modules/contributions.ts`). First reader: K1a (ToDo editor).
 */
export interface LinkTarget {
  resolve(id: string): Promise<LinkState>;
}

/**
 * One file that arrived through a module's own channel (`contributions.arrivals`). Never a path, never the bytes:
 * the source keeps its handle (`key`) and does the actions itself, so its own rules (a shell-checked „Öffnen“, tokens
 * only) stay where they are.
 */
export interface Arrival {
  /** Opaque, unique within the source. */
  key: string;
  /** Already cleaned by the source. */
  name: string;
  mime: string;
  /** Bytes; `done` of `size` while it comes in. */
  size: number;
  done: number;
  /** Unix ms of its arrival (orders the Eingang). */
  at: number;
  /** Who sent it, in words (a device name); `null` when unknown. */
  from: string | null;
  state: 'run' | 'wait' | 'done' | 'problem';
  /** It waits for the user's yes, which is given on the source's own page (`page`). */
  asks: boolean;
  /** „Öffnen“ is offered (the source still checks at the click). */
  canOpen: boolean;
  /**
   * „Zu Unterlagen …“ (L1b) is offered: done, a harmless type and at most 10 MB (`core/io/documentFile.ts`). The
   * source checks again when it reads.
   */
  canFile: boolean;
}

/**
 * A module's arrivals (`contributions.arrivals`): read on open and on its own change signal, nothing stored. One source
 * today (the exchange: „Vom Handy“); a second one needs its own label and icon in Downloads' Eingang.
 */
export interface ArrivalsSource {
  list(): Promise<Arrival[]>;
  /** Calls back when the list may have changed. Returns the unsubscribe. */
  subscribe(onChange: () => void): () => void;
  open(key: string): Promise<void>;
  reveal(key: string): Promise<void>;
  /**
   * „Zu Unterlagen …“ (L1b): the bytes of a done arrival, only when `canFile` allows it; checked again by the source.
   * Rejects with a short code: `gone`, `too-large`, `not-readable`, `busy-controlled`. A source without it offers no such entry.
   */
  read?(key: string): Promise<Blob>;
  /** The module's own page, where whatever the Eingang does not do happens (accepting a large file). */
  page: string;
}

/** `resolveLink`'s answer: the target's state, or `unavailable` from core itself (module off or not on this platform). */
export type ResolvedState = LinkState | { state: 'unavailable'; url?: string };

/**
 * Finished minutes per ref (`<module>:<id>`), breaks removed (time tracking, docs/design/plan/concepts/time-tracking.md).
 * Types only for now: first reader package TT2 (a hint in the plan, never a comparison).
 */
export type ActualsSource = (refs: string[]) => Promise<Record<string, number>>;

/**
 * One large figure for the cockpit's "Großanzeige" (`home/CockpitStats`): a formatted value with a
 * label and a context line, e.g. the balance. Always formatted by the module; never raw numbers.
 */
export interface HeadlineFigure {
  label: string;
  value: string;
  /** Context line under the number ("2 Konten"); no amount in it when the figure is `sensitive`. */
  detail?: string;
  /** A money figure: hidden behind a placeholder while "Werte ausblenden" is on (the head, like the widgets). */
  sensitive?: boolean;
  /** Route to open when the figure is activated (default: the module page). */
  to?: string;
}
export type HeadlineSource = (ctx: { today: string }) => Promise<HeadlineFigure | undefined>;

/** The two areas a collective row stands for (planner hub 2, package 2, CONCEPT-ROWS idea 2). */
export type PileArea = 'money' | 'mail';

/**
 * One part of a collective row („Finanzen checken“, „E-Mails durchgehen“; planner hub 2, package 2, CONCEPT-ROWS idea 2):
 * what of one module waits in an area. Content never travels: words, a count, a fixed route and item keys.
 */
export interface Pile {
  area: PileArea;
  /** Unique within the module (`invoices`, `over`, `queue` …). */
  id: string;
  /**
   * What waits besides the members (budgets over their frame, queue threads without a ToDo). Members are counted by
   * core, once each, after its checks; a part with members passes 0 here.
   */
  count: number;
  /** The part in the row's meta (COPY P3): „1 Rechnung“ / „{n} Rechnungen“. */
  label: (n: number) => string;
  /** The part's head in the panel (COPY P7): „Rechnungen offen“; none for a pile's only part (the mail queue). */
  head?: string;
  /** The jump into the filtered view (COPY P8), a fixed route of the module (`/invoices?view=open`). */
  to: string;
  /** The earliest hard deadline among the part's things ('YYYY-MM-DD'): the row's „Frist …“ meta. */
  due?: string;
  /**
   * Item keys (`<module>:<id>`) of plannable rows the module owns or made (mail names the ToDos it created); they fold
   * into the pile while they have no day and no lock. Core keeps a key only if it belongs to this module or – for
   * mail – is a `todos:` key whose `origin` link points to a mail thread; never `accounts`; at most 40 per pile.
   */
  members?: string[];
  /** Read-only lines (budgets over their frame): shown while the pile exists, never what keeps it, never „done“. */
  readOnly?: boolean;
  /** The module's own `compact` panel for the part (budgets' lines, mail's queue line): its `planPanel` with this id. */
  panel?: string;
}

/**
 * Today's plan for the overview's „Heute“ card (planner day room 4, CONCEPT-LINKS L7): the room's next step, the open
 * rows and the open routines of today. Provided by the planner alone and read only by the „Heute“ card (the way picture
 * may read the numbers, never the title) – nothing of it reaches the agenda, the tray or the assistant, which read
 * `calendarItems`. `undefined` = no plan to show (the card stays as without a planner).
 */
export interface PlanToday {
  /** The room's next step: its item key (`<module>:<id>`) and the plan row's title. */
  next?: { key: string; title: string };
  /** Open things on today (the room's rows; routines not counted). */
  rows: number;
  /** Open members of today's routines group. */
  routinesOpen: number;
  /** Things finished today („Geschafft“, package 5): this day only, never a sum over days; absent = none. */
  done?: number;
}

/** One thing finished on a day (`PlannableSource.listDone`, planner day room 5). */
export interface PlanDone {
  key: string;
  title: string;
  /** The thing behind a turn (`<id>:<date>` keys), as `PlannableItem.entityId`. */
  entityId?: string;
  /** `false`: listed without „Wieder öffnen“ even though the source has `onReopen`. */
  reopen?: false;
  /**
   * The moment it was done (epoch ms; a ToDo's `completedAt`), or as a stand-in the row's last write on that day
   * (`doneAtOn(updatedAt, day)`, `core/plan/doneAt.ts`), which a later edit the same day moves forward; absent only when
   * that write is on another day. Read by the way picture (living scenes, package 3) to place the cairn; never text.
   */
  doneAt?: number;
  /** How long the thing was, whole minutes (its estimate at the source), where cheap to know: the cairn's height. */
  minutes?: number;
  // `doneAt` and `minutes` are planner-internal: never into an `aiSchema`, an export, the data API or a notification.
}
export type PlanTodaySource = () => Promise<PlanToday | undefined>;

/** A module's parts of the collective rows: its own data only, never network. */
export type PileSource = (ctx: { today: string; until: string }) => Promise<Pile[]>;

/**
 * What the planner hands a module's plan panel (`contributions.planPanel`, planner hub 2, CONCEPT-ROWS idea 4).
 * `id` is the plan row's source id (`PlannableItem.id`): untrusted – an unknown or foreign id shows the panel's own
 * „Gibt es nicht mehr“ (`PanelGone` in `core/modules/PlanPanelHost`), never a request. `compact` = the one-line form for
 * a member inside a pile or a bundle (title, the source's `detail`, at most one end action that needs no further choice).
 * `onDone` tells the host the thing is finished at its source (the row leaves with the board's next reading).
 */
export interface PlanPanelProps {
  /**
   * The thing's id in this module. For a carried panel (a ToDo whose origin is a mail thread) it is the target's id –
   * the thread – and the row it sits in comes from `usePlanRow()` (`core/modules/PlanPanelHost`).
   */
  id: string;
  compact: boolean;
  onDone?: () => void;
}

/** A per-chat switch of a `chatContext` source: a part that stays on the device unless switched on. */
export interface ChatContextOption {
  id: string;
  /** Read at render time (the language may change). */
  label: () => string;
  hint: () => string;
}

/** What a module's chat proposal dialog gets: the answer text; `onClose(applied)` when it is done. */
export interface ChatProposalProps {
  text: string;
  onClose: (applied: boolean) => void;
}

/**
 * A module's data as chat context (`contributions.chatContext`), for modules that keep no `aiSchema` but may be
 * attached to a chat on the person's explicit opt-in per chat (planner). The text is always shown before it is sent;
 * nothing is written without the module's own preview dialog and its confirm button. **A module holding secrets
 * (the vault `accounts`) never contributes one**; the chat also refuses it by id.
 */
export interface ChatContextSource {
  /** Per-thread switches, all off by default (parts that stay local unless switched on). */
  options?: readonly ChatContextOption[];
  /**
   * Compact text for the chat. Must fit `budget` characters itself (condense first, then drop the least important
   * and name what was dropped in `dropped`). `undefined` = nothing to say.
   */
  build(input: {
    today: string;
    options: readonly string[];
    budget: number;
    /**
     * The chat's visible modules. When given, a source that collects from other modules reads only from these ids
     * (its own data stays); absent = today's behaviour.
     */
    visible?: readonly string[];
  }): Promise<{ text: string; dropped?: string } | undefined>;
  /** Answer-format instructions appended to the chat system prompt while this module is attached (no user data). */
  instructions?: () => string;
  /** Does an answer contain something this module can take over? Plus the lazy preview dialog that applies it. */
  proposal?: {
    detect(text: string): boolean;
    /** The card's words under a chat answer (read at render time); missing = the chat's generic ones. */
    labels?: { title: () => string; done: () => string };
    dialog: () => Promise<{ default: ComponentType<ChatProposalProps> }>;
  };
}

/** One key of a module page, as the `?` sheet shows it. `keys` = key caps, read at render time like `text`. */
export interface ModuleShortcut {
  /** Stable within the module (the handler's own name, e.g. mail's `MailKey`), so a test can match both. */
  id: string;
  keys: readonly string[];
  text: string;
}

/**
 * The keys a module's own pages answer to, listed as one group in the global `?` sheet
 * (`layout/ShortcutSheet.tsx`). Static and synchronous: texts only, no data, no handler. Shown while the
 * module is active and, with `setting`, while that boolean of the module's own settings is not `false`.
 */
export interface ModuleShortcuts {
  /** Group heading (a getter, so it follows the language). */
  readonly title: string;
  /**
   * Key of a boolean in the module's settings that switches the keys off (mail: `shortcuts`). Not type-checked:
   * the module's own test must pin it (mail: `mail.keys.test.tsx`).
   */
  setting?: string;
  items: () => readonly ModuleShortcut[];
}

export interface ModuleContributions {
  /**
   * Start-data importers of the module ("Startdaten einrichten"). **Required** so new modules think
   * about it; use `noOnboarding` when there is nothing to import.
   */
  onboarding?: OnboardingDef;
  quickAdd?: QuickAddAction[];
  /** Keys of the module's own pages for the `?` sheet (texts only). */
  shortcuts?: ModuleShortcuts;
  /** Lazy so manifests stay free of database imports. */
  calendarItems?: () => Promise<{ default: CalendarSource }>;
  notifications?: () => Promise<{ default: NotificationSource }>;
  /** Items for "Jetzt wichtig" on the home screen (overdue, due today, exceeded, expiring). */
  attention?: () => Promise<{ default: AttentionSource }>;
  /** Open things the planner may distribute over the days, with the write-back callbacks (lazy like `calendarItems`). */
  plannable?: () => Promise<{ default: PlannableSource }>;
  /**
   * The module's entities as link targets: alive, gone or not on this device (lazy; rules on `LinkTarget`). The
   * vault (`accounts`) never has one. First reader: planner hub K1a (`resolveLink`, the ToDo editor's link list).
   */
  linkTarget?: () => Promise<{ default: LinkTarget }>;
  /**
   * The thing's panel under its plan row (planner hub 2, package 4a: „aufklappen statt hinspringen“). Mounted only by
   * `core/modules/PlanPanelHost` (lazy, error boundary, never for `accounts`). Rules: reads and writes only the module's
   * own data, each write the module's own action with its own undo toast; no network unless the person taps something
   * that says so; every action sits in the panel's foot (`PlanPanelFoot`, at most three, „Ganz öffnen“ last). A module
   * without one gets the core default panel (the source's `detail`, its links, „Ganz öffnen“).
   */
  planPanel?: () => Promise<{ default: ComponentType<PlanPanelProps> }>;
  /**
   * The module's data as context of a chat, opt-in per chat (lazy like `pile`; rules on `ChatContextSource`). Never
   * for a module holding secrets (`accounts`).
   */
  chatContext?: () => Promise<{ default: ChatContextSource }>;
  /**
   * One quiet strip a module keeps at the foot of the planner page, mounted once by the page through core (mail's
   * „Wird gesendet … · Zurückziehen“, package 4c), so closing a row never hides it. Same rules as `planPanel`.
   */
  planPageFoot?: LazyComponent;
  /** Parts of the planner's collective rows (planner hub 2, package 2): counts, routes, member keys – never content. */
  pile?: () => Promise<{ default: PileSource }>;
  /** The areas of its `pile` parts, known without loading them: the planner lists a pile row from these alone. */
  pileAreas?: readonly PileArea[];
  /** Today's plan for the „Heute“ card (L7): the planner only; read by the card alone (`usePlanToday`). */
  planToday?: () => Promise<{ default: PlanTodaySource }>;
  /**
   * Goal money kept aside (budgets). Read by finance's `useFree()`; a provider never reads anything that calls back
   * into the free number (`finance/public.ts` `freeToSpend()`), see `budgets/__tests__/noCircle.test.ts`.
   */
  reserves?: () => Promise<{ default: ReservesSource }>;
  /** Budget and goal rows plus notices for the card "Geld" and the finance page (budgets). Same rule as `reserves`. */
  moneyRows?: () => Promise<{ default: MoneyRowsSource }>;
  /** Tracked minutes per thing (time tracking only). Types only for now: first reader package TT2. */
  actuals?: () => Promise<{ default: ActualsSource }>;
  /** One large figure for the cockpit's "Großanzeige" (balance, …); the module formats it. */
  headline?: () => Promise<{ default: HeadlineSource }>;
  /** The calendar module only: receives events synced by connectors. */
  externalCalendar?: () => Promise<{ default: ExternalCalendarSink }>;
  /**
   * Files that arrived on this device through the module's own channel, shown in Downloads' „Eingang“
   * (`core/modules/arrivals.ts`, CONCEPT ui-ideas-2026-12 Q3). Never from `accounts`.
   */
  arrivals?: () => Promise<{ default: ArrivalsSource }>;
  /**
   * Background service that runs while the module is enabled (e.g. reacting to bus events).
   * The default export starts it and returns a function that stops it.
   */
  services?: () => Promise<{ default: () => (() => void) | void }>;
  /**
   * Runs once while the module is off – at start, or after it was on in between – so a module that
   * was switched off while the app was closed (sync) can still tell a native side (E3). Must check
   * the stored state itself: in safe mode every module looks off here.
   */
  servicesOff?: () => Promise<{ default: () => void | Promise<void> }>;
  /** Values the assistant cannot know when creating an entry (e.g. the default list or account). */
  aiCreateDefaults?: () => Promise<{
    /** `data` = the values already known; defaults may depend on them (a reminder needs a notification). */
    default: (
      collection: string,
      data?: Record<string, unknown>,
    ) => Promise<Record<string, unknown>>;
  }>;
  /** Module logic for actions with side effects, key = action id of `aiSchema.actions`. */
  aiActionHandlers?: () => Promise<{ default: Record<string, AiActionHandler> }>;
  /** Implements the views declared in `aiSchema.computed`. */
  aiComputed?: () => Promise<{
    default: (name: string, ctx: AiComputedContext) => Promise<AiComputedResult | undefined>;
  }>;
}

/** What a view of `contributions.aiComputed` gets. */
export interface AiComputedContext {
  today: string;
  /**
   * The chat's visible modules. When given, a view that reads other modules reads only from these ids (its own data
   * stays); absent = today's behaviour (the palette assistant).
   */
  visible?: readonly string[];
}

export interface ModuleManifest {
  /** Lowercase alphanumeric, used as route prefix and Dexie table prefix. */
  id: string;
  name: string;
  icon: IconName;
  /** Hue from the module palette, head variant, widget shape and signature (required). */
  identity: ModuleIdentity;
  /** Integer; bump when `migrations` gains an entry. */
  version: number;
  description: string;
  routes: ModuleRoute[];
  dataSchema: { collections: Record<string, CollectionDef> };
  /**
   * Key = target version; runs once when the stored version is lower. A record a step cannot patch is skipped and
   * keeps its old shape for good (`core/modules/migrate.ts`): readers must tolerate pre-migration rows. A storage
   * failure stops the run and it starts again later, so steps must be idempotent.
   */
  migrations: Record<number, (ctx: ModuleContext) => Promise<void>>;
  widgets: WidgetDef[];
  /** A panorama-only picture (`ModuleScene`): the module's things in „Mein Tag“, without a card. */
  scene?: ModuleScene;
  /**
   * Compact description for the assistant. **Optional on purpose:** a module without one does not
   * exist for the AI – not in the prompt, the full-text search, the parser or the executor
   * (`core/ai/scope.ts`). Modules holding secrets (`accounts`) must leave it out.
   * Modules declare a loader, so the schema stays out of the start bundle:
   * `aiSchema: () => import('./ai').then((m) => m.aiSchema)` (pinned by `core/ai/aiSchemaLoad.test.ts`); the
   * object form is the loaded schema (`AiModule`, tests). Read it only through `core/ai/scope.ts`
   * (`aiModules`, `aiSchemaOf`), after `loadAiSchemas`.
   */
  aiSchema?: ModuleAiSchema | (() => Promise<ModuleAiSchema>);
  settings: ModuleSettings;
  /** Preferred page width of the module's routes; default `content`. */
  layout?: PageLayout;
  /**
   * `false` = the module does not exist for the data API / JSON import. Required for modules that
   * hold secrets (`accounts`, which is also blocked by id in `core/dataapi/scope.ts`).
   */
  dataApi?: false;
  /**
   * Platforms the module exists on (library, navigation, dashboard, services). Omitted = all.
   * Filtered by `availableManifests()` in the registry.
   */
  platforms?: PlatformKind[];
  /** Enabled without user action on a fresh install. */
  defaultEnabled: boolean;
  /** Sort key for navigation and library (lower first, default 100). */
  order?: number;
  /**
   * Navigation area the module belongs to (`AREAS`); an area without an enabled module is hidden.
   * Required, except for `retired` modules, which must not have one.
   */
  area?: AreaId;
  /**
   * Retired module: no routes, navigation, widgets, quick capture, `aiSchema`, contributions or
   * import-API access, and not in the library, but its collections stay in the schema so sync,
   * backup and older devices keep working (tables go in a later package). Needs `seed.none: 'retired'`.
   */
  retired?: true;
  /**
   * Ids of modules this one builds on (e.g. budgets read finance). Only informs the setup
   * assistant and the library; it never blocks enabling or disabling.
   */
  requires?: string[];
  /** Only listed in the library in dev builds / when VITE_INCLUDE_EXAMPLE=true. */
  devOnly?: boolean;
  /**
   * Required. `preview` hides the module from the library, palette and setup catalogues until
   * "In Arbeit anzeigen" is on (`core/modules/available.ts` `isVisible`); a module the user has
   * already switched on stays on and reachable. `npm run check:modules` fails without it.
   */
  maturity: Maturity;
  /**
   * Test data contract (required): version and dependencies of `seed.ts`, which generates the
   * module's demo data for the Dev-Preview build, E2E tests and screenshots. See `core/seed/`.
   */
  seed: SeedMeta;
  contributions?: ModuleContributions;
  /**
   * Events, state checks and allowed actions for rules ("Wenn X, dann Y", `core/automation`). Lazy;
   * optional. Needs `aiSchema` for `actions`. The vault never has one.
   */
  automation?: () => Promise<{ default: ModuleAutomation }>;
  /** Optional steps for the setup assistant; ids must start with `<module id>.`. */
  setupSteps?: SetupStepDef[];
}
