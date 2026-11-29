import type { ComponentType } from 'react';
import type { MailFinding } from '@/core/connectors/types';
import type { ImportDates } from '@/core/db/repo';
/**
 * Start-data importers. A module declares them in `contributions.onboarding`; the generic wizard
 * (`OnboardingWizard`) shows them, runs the chosen one, previews the result and only after the user's
 * confirmation writes it – as one undoable batch.
 *
 * The description (`ImporterMeta`) is plain data so manifests stay tiny; the code that parses input
 * lives in a lazily loaded runtime (`ImporterRuntime`).
 */

export type ImporterKind =
  /** Pasted text, one line = one entry. */
  | 'text'
  /** Pasted or chosen JSON in the generic import format (`core/dataapi`); offered by the core. */
  | 'json'
  /** A file chosen by the user (CSV, ICS, HTML, JSON …). */
  | 'file'
  /** Ready-made suggestions the user ticks. */
  | 'template'
  /** A small form for a single entry. */
  | 'form'
  /** Suggestions found by a connector scan (Phase 3). */
  | 'connector';

export interface Choice {
  value: string;
  label: string;
}

/** A field of a `form` importer or an option that applies to the whole import. */
export interface ImportField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  required?: boolean;
  placeholder?: string;
  hint?: string;
  /** `text`: typical entries offered while typing (a datalist; the value stays free text). */
  suggestions?: string[];
  /** Fixed choices for `select`. */
  choices?: Choice[];
  /** `select` whose choices depend on stored data; resolved by `ImporterRuntime.optionChoices`. */
  dynamicChoices?: boolean;
  defaultValue?: string;
}

export interface TemplateMeta {
  id: string;
  label: string;
  detail?: string;
  /** Pre-ticked in the wizard. */
  preselected?: boolean;
}

export interface ImporterMeta {
  id: string;
  kind: ImporterKind;
  label: string;
  description?: string;
  /** kind `text`: shown in the empty text box. */
  placeholder?: string;
  /** kind `file`: value for `<input accept>`. */
  accept?: string;
  /** kind `file`: several files may be chosen at once; they arrive as `files` of the input. */
  multiple?: boolean;
  /** kind `file`: read the bytes and fall back to Windows-1252 when they are not valid UTF-8. */
  legacyEncoding?: boolean;
  /** kind `text`: label of the text box instead of the default "one line = one entry". */
  textLabel?: string;
  /** kind `form`: the fields. */
  fields?: ImportField[];
  /** kind `template`: the suggestions. */
  templates?: TemplateMeta[];
  /** Options chosen before parsing (target list, account …). */
  options?: ImportField[];
  /** kind `connector`: id of the connector that provides the suggestions. */
  connectorId?: string;
  /** kind `connector`: the connector feature that must be switched on (`mail`). */
  connectorFeature?: string;
}

export interface OnboardingDef {
  /** May be empty: the module has no start-data path (yet). */
  importers: ImporterMeta[];
  /** Required as soon as `importers` is not empty. */
  load?: () => Promise<{ default: ImporterRuntime }>;
}

export const noOnboarding: OnboardingDef = { importers: [] };

/** What the wizard hands to an importer. */
export type ImportInput =
  | { kind: 'text'; text: string }
  | { kind: 'json'; text: string }
  /**
   * `text`/`fileName` = the first file; `files` = all chosen files (importers with `multiple`);
   * `extras` = the answer of a `slot` panel (the same file is parsed again with it).
   */
  | {
      kind: 'file';
      text: string;
      fileName: string;
      /** `modifiedAt` = file or ZIP entry date (epoch ms), when known. */
      files?: { name: string; text: string; modifiedAt?: number }[];
      /** Files of an unpacked archive that are not text (images, PDFs): not stored, only reported. */
      binary?: number;
      extras?: Record<string, string>;
    }
  | { kind: 'template'; ids: string[] }
  | { kind: 'form'; values: Record<string, string> }
  /** Suggestions a connector scan found (`MailFinding`s); nothing of the source text is included. */
  | { kind: 'connector'; findings: MailFinding[] };

export interface ImportContext {
  /** 'YYYY-MM-DD' (from `core/time/now`). */
  today: string;
  /** Values of `ImporterMeta.options`. */
  options: Record<string, string>;
  /** Known before parsing so a candidate can reference another candidate by id. */
  batchId: string;
  /** Aborted when the user cancels; heavy steps stop and nothing has been written yet. */
  signal?: AbortSignal;
  /** Reports the progress of a long parse (shown in the wizard). */
  progress?: (done: number, total: number) => void;
}

export interface ImportCandidate {
  /** Collection of the owning module. */
  collection: string;
  /** Fixed record id; defaults to `imp-<batchId>-<n>`. */
  id?: string;
  /** Data for the collection's Zod schema (validated in the preview and again on commit). */
  data: Record<string, unknown>;
  /** Headline of the row in the preview. */
  label: string;
  detail?: string;
  /** Stable key for duplicate detection against stored records and within the import. */
  dedupeKey: string;
  /** Dates of the source (a note's `created:`), kept as the record's local envelope times. */
  dates?: ImportDates;
  /** Reminder for the user, shown as a badge (e.g. "Betrag unsicher"). */
  warning?: string;
  /**
   * Id of another candidate of this import that must be written too (a new list for its tasks).
   * The preview ticks and unticks them together and the commit skips a row whose dependency is out.
   */
  dependsOn?: string;
  /** Reference to the origin (mail id …). */
  ref?: string;
  /** Set when the importer already knows the entry cannot be stored; shown instead of the Zod issue. */
  error?: string;
  /**
   * Change of an existing record (`id` = that record) instead of a new one. Never pre-ticked; the
   * preview shows `lines` as a diff. `before`/`after` hold only the changed fields (stored names).
   */
  update?: CandidateUpdate;
  /**
   * Deletion of the existing record `id` (assistant batches only). `before` holds the stored values
   * that were shown in the preview; the delete is skipped when the record changed meanwhile.
   */
  remove?: { before: Record<string, unknown> };
  /**
   * Overrides the preview's tick rule (never for an invalid row): finance's joins with own entries start ticked,
   * a row it asks about starts unticked.
   */
  preselected?: boolean;
  /** Brings the deleted record `id` back with `data` instead of creating one (a re-import after an undo). */
  restore?: boolean;
  /** The importer already knows the entry is stored (finance: the same bank reference); shown as a duplicate. */
  known?: boolean;
  /**
   * Written by the importer's own `afterCommit` (finance: the salary settle), not by the commit itself; the commit
   * only records that it was chosen.
   */
  deferred?: boolean;
  /** A question in the preview with two answers; "no" swaps the row to `other`. */
  ask?: CandidateAsk;
  /** A second tick of the row (finance: "Als bezahlt markieren"), on by default when `on`. */
  tick?: { label: string; on: boolean };
}

export interface CandidateAsk {
  question: string;
  yes: string;
  no: string;
  answer?: 'yes' | 'no';
  /** The row as it reads after "no" (a separate booking). */
  other: ImportCandidate;
}

/** What `commitImport` really wrote. */
export interface WriteCounts {
  created: number;
  updated: number;
  restored: number;
  /** Chosen rows that were not written: an id that existed, a record edited meanwhile, a `deferred` row. */
  skipped: number;
}

export interface CandidateUpdate {
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  /** Id of the module action that runs the change through module logic (`aiActionHandlers`). */
  via?: string;
  /** Display text per changed field ("Titel: alt → neu"), already formatted. */
  lines: { field: string; from: string; to: string }[];
}

/** What the wizard hands to the panel of an `ImportSlot`. */
export interface ImportSlotProps {
  /** A parse is running. */
  busy: boolean;
  /** The rows of the preview (empty for `resolve`). */
  rows: PreviewRow[];
  /** `resolve`: answers the question; the wizard parses the same input again with `extras`. */
  submit(extras: Record<string, string>): void;
  /** `preview`: replaces the rows (a ticked suggestion shows its effect on them at once). */
  onChange(rows: PreviewRow[]): void;
}

/**
 * Optional extra step of one importer (finance: column mapping, rule suggestions). Importers that
 * do not return one are unaffected; the shared preview list itself is never changed.
 */
export interface ImportSlot {
  /** `resolve`: shown instead of the preview while nothing could be read; `preview`: below the list. */
  placement: 'resolve' | 'preview';
  Panel: ComponentType<ImportSlotProps>;
  /** `preview`: called once the batch was written, with the rows of the preview. */
  onCommitted?(rows: PreviewRow[]): Promise<void> | void;
}

export interface ImportParseResult {
  candidates: ImportCandidate[];
  /** German hints about what could not be imported ("2 Zeilen übersprungen …"). */
  notes: string[];
  /** An extra question or panel of the importer; see `ImportSlot`. */
  slot?: ImportSlot;
  /** What the parser left out, by reason (counts only); shown in the report after the import. */
  skipped?: Partial<
    Record<
      'trashed' | 'empty' | 'unreadable' | 'attachment' | 'unsupported' | 'tooMany' | 'done',
      number
    >
  >;
}

export interface ImporterRuntime {
  parse(
    importerId: string,
    input: ImportInput,
    ctx: ImportContext,
  ): Promise<ImportParseResult> | ImportParseResult;
  /** Dedupe keys of the records that already exist in a collection. */
  existingKeys(collection: string): Promise<Set<string>>;
  /** Choices for options with `dynamicChoices`. */
  optionChoices?(key: string): Promise<Choice[]>;
  /**
   * The importer's follow-up once the batch was written (finance: settles and invoices paid); returns how many
   * records it wrote itself. Called by every caller of `commitImport` that has the runtime.
   */
  afterCommit?(batch: ImportBatch, rows: PreviewRow[]): Promise<number>;
  /** Takes `afterCommit` back once the batch was undone. */
  afterUndo?(batch: ImportBatch): Promise<void>;
}

/** A candidate after the checks of the preview step. */
export interface PreviewRow {
  index: number;
  candidate: ImportCandidate;
  /** Already stored, or repeated within this import. */
  duplicate: boolean;
  /** Reason the Zod schema rejected the data; such rows cannot be imported. */
  invalid?: string;
  selected: boolean;
}

export type BatchStatus = 'pending' | 'committed' | 'rejected' | 'undone';

/** A change the batch made to an existing record; `before` restores it on undo. */
export interface BatchUpdate {
  collection: string;
  id: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  /** Module action that applied it; its handler's `revert` runs on undo. */
  via?: string;
}

/** Local record of one import (`_imports`), the basis of "Import rückgängig machen". */
export interface ImportBatch {
  id: string;
  moduleId: string;
  importerId: string;
  /** File name or a short description of the source. */
  source: string;
  createdAt: number;
  /** Per collection the ids written by this batch. */
  records: { collection: string; ids: string[] }[];
  undoneAt?: number;
  /** Created or restored records the undo really deleted (finance: restored again by a re-import). */
  undoneIds?: string[];
  /** Records skipped by the undo because they had been edited since. */
  keptOnUndo?: number;
  /** Absent on rows written before the local API existed: then committed (or undone). */
  status?: BatchStatus;
  /** Where it came from: the wizard (default) or the local AI import API. */
  origin?: 'wizard' | 'api' | 'assistant' | 'automation';
  /** Changes of existing records made by this batch. */
  updates?: BatchUpdate[];
  /** Deleted records the batch brought back (`restore` candidates) with the values it wrote; undo deletes them again. */
  restores?: { collection: string; id: string; after: Record<string, unknown> }[];
  /** What the commit really wrote. */
  written?: WriteCounts;
  /** Records the batch soft-deleted (assistant batches); undo restores them. */
  deletes?: { collection: string; id: string }[];
  /** Assistant batches of one confirmation (one per module) share this id; undo takes all. */
  groupId?: string;
  /** Changes skipped on commit because the record had been edited meanwhile. */
  conflicts?: number;
  /** Counts for the report after the import: no names, no content. */
  report?: ImportReportCounts;
  committedAt?: number;
  /* ---- API batches ---- */
  tokenId?: string;
  tokenName?: string;
  idempotencyKey?: string;
  /** SHA-256 of the request body (same key + other body = conflict). */
  bodyHash?: string;
  /** The checked entries while the batch waits for confirmation. */
  rows?: PreviewRow[];
  /** Per-entry result as reported to the API client (no stored data beyond what it sent). */
  result?: unknown;
}

/** Stored with the batch: what happened to the entries of the source. */
export interface ImportReportCounts {
  /** Entries found in the source. */
  found: number;
  /** Written as records. */
  imported: number;
  /** Already stored (or repeated in the file) and not ticked. */
  duplicates: number;
  /** Rejected by the collection's schema. */
  invalid: number;
  /** Unticked by the user. */
  deselected: number;
  /** Left out by the parser, by reason (`SkipReason`). */
  skipped: Record<string, number>;
}

/** Files that are already chosen and read (the "import from another app" flow): the wizard starts at the preview. */
export interface ImportPreset {
  importerId: string;
  files: { name: string; text: string; modifiedAt?: number }[];
  /** Non-text files of an unpacked archive, only reported. */
  binary?: number;
  /** Shared by the parts of one multi-part import. */
  groupId?: string;
  /** Shown as the source of the batch ("Takeout.zip"). */
  source?: string;
  /** Values for the importer's options that differ from its defaults (one list per project). */
  options?: Record<string, string>;
}
