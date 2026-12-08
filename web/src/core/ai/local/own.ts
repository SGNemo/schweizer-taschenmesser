/**
 * Own model files ("Eigene GGUF-Datei hinzufügen", desktop only): GGUF files the user copied in from
 * their own disk. The shell names them `own-….gguf` and keeps their SHA-256 as the sidecar; this device
 * keeps the label and the chat template the user chose (`LocalPrefs.own`).
 *
 * They serve the chat only. The entry stage and the planner resolve their model through the catalogue
 * (`findModelByFile`), which never knows an own file, and an own file is never the device default
 * (`prefs.file`). "Deutsch" stays an estimate of catalogue models: an own file has none.
 */
import type { LocalModelStatus } from '@/core/platform/localModel';
import { findModel, type CatalogueModel, type TemplateId } from './catalogue';
import { getLocalPrefs, writeLocalPrefs, type LocalPrefs, type OwnMeta } from './prefs';

export const OWN_PREFIX = 'own-';

/** An own model file: the file name is its id (a chat stores it in `localModel`). */
export const isOwnFile = (file: string): boolean =>
  file.startsWith(OWN_PREFIX) && file.endsWith('.gguf');

/** What the chat, the compare view and the trial question need of a built-in model. */
export interface LocalChatModel {
  id: string;
  label: string;
  file: string;
  template: TemplateId;
  bytes: number;
}

export interface OwnModel {
  id: string;
  file: string;
  label: string;
  bytes: number;
  template?: TemplateId;
  sha256?: string;
}

/** The label of a file nobody named: its own name without `own-` and `.gguf`. */
export const defaultOwnLabel = (file: string): string =>
  file.slice(OWN_PREFIX.length).replace(/\.gguf$/, '');

/** The own model files on this device, as the shell lists them, with what this device knows of them. */
export function ownModels(
  status: Pick<LocalModelStatus, 'models'> | undefined,
  prefs: Pick<LocalPrefs, 'own'> = getLocalPrefs(),
): OwnModel[] {
  return (status?.models ?? [])
    .filter((m) => isOwnFile(m.file))
    .map((m) => {
      const meta = prefs.own?.[m.file];
      return {
        id: m.file,
        file: m.file,
        label: meta?.label.trim() || defaultOwnLabel(m.file),
        bytes: m.bytes,
        ...(meta?.template ? { template: meta.template } : {}),
        ...(meta?.sha256 ? { sha256: meta.sha256 } : {}),
      };
    });
}

/** An own model can answer once it has a template. */
export const isReady = (m: OwnModel): m is OwnModel & { template: TemplateId } =>
  m.template !== undefined;

export function writeOwnMeta(file: string, patch: Partial<OwnMeta>): void {
  if (!isOwnFile(file)) return;
  const prefs = getLocalPrefs();
  const before = prefs.own?.[file] ?? { label: defaultOwnLabel(file) };
  writeLocalPrefs({ own: { ...prefs.own, [file]: { ...before, ...patch } } });
}

export function forgetOwnMeta(file: string): void {
  const prefs = getLocalPrefs();
  if (!prefs.own?.[file]) return;
  const { [file]: _gone, ...rest } = prefs.own;
  writeLocalPrefs({ own: rest });
}

/**
 * A first guess at the template from the file name (the user confirms or changes it). Families
 * with a reasoning switch (Qwen3, SmolLM3) get the template that switches it off.
 */
export function suggestTemplate(name: string): TemplateId | undefined {
  const n = name.toLowerCase();
  if (/qwen3|smollm3/.test(n)) return 'chatml-nothink';
  if (/qwen|eurollm|chatml|hermes|openchat|dolphin/.test(n)) return 'chatml';
  if (/llama-?3|sauerkraut|discolm/.test(n)) return 'llama3';
  if (/gemma/.test(n)) return 'gemma';
  if (/granite/.test(n)) return 'granite';
  if (/phi-?[34]/.test(n)) return 'phi';
  if (/mistral|ministral/.test(n)) return 'mistral';
  return undefined;
}

/**
 * The model a chat stored in `localModel`: a catalogue model by id, or an own file that is listed by
 * the shell and has a template. For the chat only.
 */
export function chatModelOf(
  id: string,
  status: Pick<LocalModelStatus, 'models'> | undefined,
  prefs: Pick<LocalPrefs, 'own'> = getLocalPrefs(),
): LocalChatModel | CatalogueModel | undefined {
  if (!isOwnFile(id)) return findModel(id);
  const own = ownModels(status, prefs).find((m) => m.id === id);
  return own && isReady(own) ? own : undefined;
}
