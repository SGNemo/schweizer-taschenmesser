import { aiSchemaOf } from '@/core/ai/scope';
import type { ModuleAiSchema, ModuleManifest } from '@/core/modules/types';
import { tAi } from '@/strings.ai';
import { collectionLabel, fieldLabel, formatFieldValue } from './format';
import type { ResultRow } from './types';

/** Fields shown per result row besides the title. */
const ROW_FIELDS = 4;

/** Longest title taken from a text field (a note's first line, a booking text). */
const FALLBACK_TITLE = 80;

/**
 * A row without a title is named by its first line of text (QA 8 N6): a note by its body, an imported
 * booking by its booking text; only when there is no text at all does it stay „(ohne Titel)“.
 */
function fallbackTitle(
  schema: ModuleAiSchema['collections'][string],
  row: Record<string, unknown>,
): string | undefined {
  // Only the fields the search reads: what was found is what names the row.
  for (const name of schema.searchable ?? []) {
    if (name === schema.titleField) continue;
    const value = row[name];
    if (typeof value !== 'string') continue;
    const line = value
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find(Boolean);
    if (line)
      return line.length > FALLBACK_TITLE
        ? `${line.slice(0, FALLBACK_TITLE - 1).trimEnd()}…`
        : line;
  }
  return undefined;
}

export function toResultRow(
  manifest: ModuleManifest,
  collection: string,
  row: Record<string, unknown> & { id: string },
  opts: { withSubtitle?: boolean } = {},
): ResultRow {
  const schema = aiSchemaOf(manifest)!.collections[collection]!;
  const fields: ResultRow['fields'] = [];
  const ordered = Object.entries(schema.fields).sort(([a], [b]) =>
    a === schema.dateField ? -1 : b === schema.dateField ? 1 : 0,
  );
  for (const [name, type] of ordered) {
    if (name === schema.titleField || fields.length >= ROW_FIELDS) continue;
    const text = formatFieldValue(type, row[name]);
    if (text !== undefined) fields.push({ label: fieldLabel(name), value: text });
  }
  const meta = Object.entries(schema.fields)
    .filter(([name, type]) => name === schema.dateField || type === 'money')
    .flatMap(([name, type]) => formatFieldValue(type, row[name]) ?? [])
    .slice(0, 2)
    .join(' · ');
  return {
    id: row.id,
    title:
      String(row[schema.titleField] ?? '').trim() || fallbackTitle(schema, row) || tAi.untitled,
    subtitle: opts.withSubtitle
      ? `${manifest.name} · ${collectionLabel(manifest.id, collection, schema.label)}`
      : undefined,
    fields,
    meta: meta || undefined,
    // `?open=<id>`: the module page opens the record itself (`useOpenParam`), not just the list.
    to: manifest.routes[0]
      ? `${manifest.routes[0].path}?open=${encodeURIComponent(row.id)}`
      : undefined,
  };
}
