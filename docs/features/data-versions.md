# Data versions: migrate and check data that arrives later

Plan (phase 1) for data that reaches a device **after** its module migrations already ran: a restore of an
old backup, or a sync pull with records written by a device on an older app. Status: **plan, waits for
"Plan freigegeben"**. Source: backlog sweep 2026-12-12, sections 15 (points 1, 3, 10, 11) and 5 (`repo.ts:327`).

## Findings (measured on `develop`, 2026-12-13)

| #   | Finding                                                                                                                                                                                                                                                                                                                                                  | Where                                                                                      |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| F1  | Module migrations run once per device (`_meta` `moduleVersion.<id>`) over the rows present then. Rows that arrive later (restore, pull) are never migrated: a vault document with `expiresOn` from an old backup or an old device stays in the v1 shape, a plain-text note body stays plain.                                                             | `core/modules/migrate.ts:34-79`                                                            |
| F2  | Only four modules have record steps; all of them are `ctx.forEachRecord(collection, rec => patch)` with a synchronous, shape-guarded patch: vault 2/3/4, notes 2, clock 3, subscriptions 2/5. All other steps are no-ops.                                                                                                                                | `modules/*/migrations.ts`                                                                  |
| F3  | Backups carry no module versions, no app version and no Dexie schema version. `version` is always 1; a file with `version > 1` is refused outright.                                                                                                                                                                                                      | `core/backup/backup.ts:13-14,128-130`                                                      |
| F4  | Restore checks only the envelope (`id`, `deletedAt`, `_f`, id length). Field values are merged unchecked (`mergeOps`); the same holds for every sync pull (`DexieStorageAdapter.applyRemote`). A value that breaks the collection schema makes the record fail the next `repo.update` (`parse` of the whole record): the record can no longer be edited. | `core/backup/apply.ts:66-125`, `core/storage/dexie.ts:148-229`, `core/db/repo.ts:327`      |
| F5  | Tables the app no longer knows (retired modules) are dropped and shown only as a count with a generic example list ("z. B. Einkauf, Packlisten oder Habits"). The app migrations that once copied them forward were removed with the tables in 0.9.0.                                                                                                    | `apply.ts:35-44`, `BackupParts.tsx:76`, `strings.backup.ts:56`, `appMigrationSteps.ts:3-8` |

What is fine and stays: the restore is one transaction; the LWW rule (`mergeOps`, server SQL, `lan-sync`
store) is not touched by this plan (contract fixtures unchanged); the server and the LAN hub store opaque
ops and need no change.

## Design

### Who wrote a field, and on which version (a)

An op's HLC already names its writer device (`hlc.slice(19)`). What is missing is the writer's module
versions **at that time**.

- **Sync:** each device publishes one synced row in `_settings`, id `device.<deviceId>`:
  `{ modules: { <moduleId>: [[version, sinceHlc], …] } }` – written at start when a version changed,
  history capped (last 8 entries per module). `_settings` is already synced and loose, so no `db:bump`,
  no server change, and old apps carry the row along untouched. The writer version of an op = the last
  entry with `sinceHlc <= op.hlc`. A device without a row (app older than this feature) = **unknown**.
- **Backup:** additive header fields `appVersion`, `schemaVersion` (Dexie version) and
  `moduleVersions: { <moduleId>: number }`. `version` stays **1**: the parser of released apps strips
  unknown header keys (`z.object`, same precedent as `checksum`), so backups of the new app stay
  restorable on older apps. `version` is bumped only for a breaking format change.

### Migrate on arrival (b)

- **Pure step runner** `migrateRecord(manifest, collection, row, from)` in `core/modules/migrate.ts`:
  an in-memory `ModuleContext` whose `forEachRecord` applies the step's patch function to the one row
  (no Dexie, synchronous). `runMigrations` keeps its job at start; both share the step list.
- **Stamps:** like the app migrations (`appMigrations.ts` header), not fresh device stamps. A patched
  field gets the successor of the row's newest stamp (same wall time and writer, counter + 1). Two devices
  that migrate the same arriving row write the same value with the same stamp: no ping-pong, and any later
  real edit wins. A removed field (`expiresOn: undefined`) becomes a null op with that stamp.
- **Restore:** rows of a module whose backup version is lower (or unknown) are migrated in memory
  **before** `applyBackup` (merge and replace) and before `planRestore`, so the preview shows the result.
- **Sync pull:** inside `applyRemote`, after `mergeOps` and before `bulkPut`, still in the transaction
  (only synchronous work, the device-version map is loaded before it starts): a record runs the steps above
  the lowest writer version among its incoming ops; unknown = all steps. The patch ops go into the outbox
  like any local edit.
- **Idempotent:** a step already must be idempotent (`ModuleManifest.migrations` contract); a test runs
  every record step twice over its own output and over current-shape seed rows and expects no patch.
- A row a step cannot patch is kept as it came and counted, never blocks the pull or the restore
  (same rule as `runMigrations`).

### Check values per collection (c)

- Order: merge → migrate → check → write.
- **Per field**, against `schema.shape[field]` of the collection (system tables: `_modules` with
  `moduleStateSchema`, `_settings` loose = unchecked). A field the schema does not know is **kept**
  (data of a newer app must survive the round trip). Object-level refinements (`endDate >= startDate`)
  are not checked on arrival: sync can deliver a record's fields across pages.
- **Backup:** an invalid field is dropped from the row (value and stamp), a new row that then fails the
  whole schema is skipped. Both counted per module and shown in the preview and in the result
  ("3 Werte aus der Datei waren ungültig und wurden übersprungen").
- **Sync:** an invalid field op is not applied but parked in a new local table `_inbound`
  (`[collection+id+field]`, op, reason name – never logged with its value) and applied again after any
  module version change; sync status shows the count. Needs `db:bump`. The cursor moves on as today.

### Newer backup (d)

The restore preview warns when the file is from a newer app (`schemaVersion` or any
`moduleVersions[m]` above this device): "Diese Sicherung stammt aus einer neueren App-Version. Felder,
die diese Version nicht kennt, bleiben erhalten; unbekannte Bereiche werden übersprungen." Restore stays
possible; the backup check (`verify.ts`) shows the same line.

### Removed tables by name (e)

A static registry `core/backup/retiredTables.ts` (table prefix → module name, from
`docs/decisions/modules.md`: shopping, packing, launcher, contracts, birthdays, gifts, reminders, …) and
string keys in de/en. Preview and backup check list each dropped table: module name + row count
("Einkauf (12 Einträge)"); an unknown prefix shows as "Unbekannter Bereich `<prefix>`".
`ImportSummary.skippedTables` becomes a list `{ table, module, rows }[]`; the count stays derived.

## Packages (own branch + PR each, council review for 2–5)

| #   | Branch                             | Content                                                                                                       | Size |
| --- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | `feat/restore-retired-table-names` | (e) registry, preview + check list names and counts, strings de/en                                            | S    |
| 2   | `feat/data-versions-metadata`      | (a) backup header fields + `_settings` device rows with version history; (d) newer-backup warning             | M    |
| 3   | `feat/migrate-on-restore`          | (b) pure step runner, deterministic stamps, restore + preview path, idempotency test over all record steps    | M    |
| 4   | `feat/migrate-on-pull`             | (b) sync path in `applyRemote` with writer versions                                                           | M    |
| 5   | `feat/validate-arriving-values`    | (c) per-field check for backup and pull, `_inbound` table (`db:bump`), counters in preview/result/sync status | M/L  |

Every package: unit tests in the touched `*.test.ts`, `check`, `test:changed`, e2e `backup`/`sync` spec
where the flow changes, change note (user view) for 1, 2, 3 and 5.

## Open questions (to Sven)

1. Unknown writer version (backup v1 without versions, device on an app before package 2): run all steps
   (recommended; steps are idempotent and shape-guarded) or none.
2. Newer backup: warn and allow (recommended) or refuse.
3. Invalid synced value: park and retry after an update, with a count in the sync status (recommended),
   or apply it anyway and only report it.
4. Removed tables: name them with counts (recommended) or also offer saving their raw rows as a JSON file.
