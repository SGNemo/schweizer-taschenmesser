# Handoff 4a – File import: the line, matching, PayPal, drop

**Scope:** one way from a bank file to "Übernehmen" with nothing written before, matching on values that never books twice, the PayPal preset, drop on the finance page and "Datei einlesen". Concept [CONCEPT-INTAKE §1–§3, §5](../CONCEPT-INTAKE.md), "paid by a booking" [CONCEPT §1.2](../CONCEPT.md); words COPY §7; A11Y §7; mockups `p2-intake` (b), `p3-import-states`. Needs package 1 (it declared `bankRef`, the settle functions and `invoice.settleRequested`). No new right, no version bump.

## Files to touch

| File | Change |
| --- | --- |
| `core/io/bank.ts` | `BankTransaction.bankRef?: string` replaces `fitId` (:25; OFX `FITID` in `ofx.ts:80`); `parseCamt` (:347) reads `Ntry/AcctSvcrRef`, else `TxDtls/Refs/AcctSvcrRef`, else `TxDtls/Refs/EndToEndId` unless `NOTPROVIDED`; before `DOMParser` refuse text containing `<!DOCTYPE` or `<!ENTITY` |
| `core/io/bankPresets.ts` | PayPal preset (`BANK_PRESETS` :24) from the maintainer's anonymised header row; "Bankgutschrift auf PayPal-Konto" → skipped as transfer; the transaction code column → `bankRef` |
| `modules/finance/intake/checkFile.ts` **new** | `checkBankFile({ name, size })`: extension `.csv .xml .ofx .qif`, else `unknown`; > 5 MB → `tooLarge`; nothing read. After reading: > 2 000 rows → `tooMany` – refused with its own sentence (COPY §7), never truncated (today's truncation `importer.ts:85` goes) |
| `modules/finance/intake/match.ts` **new** | pure `matchRows(rows, { txs, deleted, lastUndone, accountId, mainIncome, charges, invoices, today })` → per row `{ case: 1…8, joinId?, restoreId?, sourceRef?, askIncome?, markPaid? }` (table below); reuses 01's `paidByBooking` and subscription predicate |
| `modules/finance/intake/bankRef.ts` **new** | `refOf(tx, n)`: the bank's reference, else `'key:' + sha256hex(bankDedupeKey(tx) + '#' + n).slice(0, 32)`; `n` = the per-file occurrence number of the same `bankDedupeKey` – the counter `keyed()` uses (`importer.ts:92`), not the row index |
| `modules/finance/intake/lineStore.ts` **new** | zustand, in memory: held files `{ id, name, hash, text, signature, accountId?, parsed, rows, batchId }`, oldest first |
| `modules/finance/intake/ImportLine.tsx` **new** | the line (`ListSurface` + `ItemRow` wrap, icon file): head, counts incl. "· ‹n› hattest du gelöscht", "Übernehmen" (primary sm), "Ansehen" (ghost sm); "Auf welches Konto?": up to two accounts as buttons, more as a radio list with one confirming button (`finance.import.next`); after: "‹written› Buchungen übernommen. · Rückgängig" |
| `modules/finance/importer.ts` | `parseBank` (:45) calls `matchRows`; every new or joined row carries `data.bankRef = refOf(...)`; ids stay `imp-<batch>-<n>` (random batch, as today); joins become updates of the existing booking; `existingKeys` (:255) unchanged (case 2 runs for every row) |
| `core/importer/plan.ts`, `types.ts` | `ImportCandidate.preselected?: boolean`; `buildPreview` (:50): `selected = candidate.preselected ?? today's rule`, never when invalid – only finance's join rows set it; deleted rows of case 1 come as unticked candidates with `restore: true` |
| `core/importer/batches.ts` | `commitImport` (:23) returns what it really wrote (`{ created, updated, restored, skipped }`); the line shows `created + updated + restored`, never a skipped row |
| `core/importer/ImportPreview.tsx` | join rows read COPY §7 ("mit Eintrag vom … zusammengeführt"), untickable; the income question of case 3; deleted rows ("hattest du gelöscht") unticked, ticking restores |
| `modules/finance/bankMemory.ts` | `finance.bankAccounts`: key → account id (max 30); key = CSV header signature (`bankHeaderSignature`); OFX/CAMT/QIF: SHA-256 of the file's own account id (OFX `ACCTID`, CAMT IBAN), else the format name; `finance.lastImportUndo` = `{ batchId, ids }` of the last import undone on this device – `ids` = every id that import created, restored or settled |
| `modules/finance/components/Tabs.tsx` | `TransactionsTab`: the lines on top; quiet `Button variant="ghost"` "Datei einlesen" beside the search (`FileField`, `accept=".csv,.xml,.ofx,.qif"`) |
| `modules/finance/routes/FinancePage.tsx` | **HTML5 drop only** (`dragover`/`drop` on the page root) → `checkBankFile` → line; outline only while dragging (`--border-strong` 2 px dashed). Desktop exe: `dragDropEnabled: false` on the main window in `web/src-tauri/tauri.conf.json` (`windows` :13), after checking the in-page drag and drop of todos (`BoardView.tsx`), planner (`dragMove.ts`) and notes still works. **No fs capability in 4a**; if the drop cannot work without one, the desktop drop moves to 4b and the PR says so |
| `modules/finance/attention.ts` | one item per waiting line (`finance:import:<hash>`, tone `accent`, `to: /finance?tab=transactions`) |
| `modules/finance/services.ts` | `invoice.paid` handler (:196): returns when `bookedBy` is set |
| `modules/finance/importer.ts` `onCommitted` / undo | ticked "Als bezahlt markieren" → `invoice.settleRequested { invoiceId, date, bookingId }`; on undo the same with `undo: true` |
| `modules/invoices` services (its `services` contribution) | `invoice.settleRequested`: marks paid on `date` (as `actions.ts:11`), emits `invoice.paid` with `bookedBy`; already paid → nothing; `undo: true` → reopens it without touching any booking |
| `docs/decisions/modules-money.md` | bullet superseding "Dedupe key unchanged" (2026-10-31): never-twice on values (`bankRef` + today's key), random ids |
| `docs/security/` | review of the bank importers (new report) |
| `docs/user/modules.md` + `.de.md` | the file import in a few lines |

## The pipeline (CONCEPT-INTAKE §1)

| Step | State | What shows (COPY §7) |
| --- | --- | --- |
| file arrives | `unknown` | "Diese Datei kenne ich nicht …"; nothing read |
| | `tooLarge` / `tooMany` | its own sentence; nothing written |
| same content hash (SHA-256 of the bytes, `_meta` `finance.importHashes`, last 100) | known | "Diese Datei ist schon eingelesen." |
| read | `readBank` (`bankRead.ts:42`), UTF-8 then Windows-1252 | – |
| needs mapping | unknown layout | the line with "Ansehen" → the existing `ColumnMapping` |
| account | none remembered for the key | "Auf welches Konto?" |
| ready | parsed and matched | head + counts + "Übernehmen" · "Ansehen" |
| foreign currency rows | skipped | named in the line |
| "Übernehmen" | `commitImport` | "‹written› Buchungen übernommen. · Rückgängig" |
| "Rückgängig" | `undoImport` (:199) + finance's undo | removes new rows, restores joined bookings, `invoice.settleRequested { undo: true }` per settled invoice, `unsettleIncome` (01) for a case-3 settle, removes the file's hash; records `finance.lastImportUndo` (every id created, restored or settled). The remembered account stays (harmless: it only preselects) |
| app closed with a held file | dropped | while open but navigated away: "Noch nicht übernommen." |

**Nothing is written before "Übernehmen"** – also the remembered account and the hash are written only then.

## Matching (CONCEPT-INTAKE §2) – first that fits wins

Example data invented; bookings on Girokonto.

| # | Rule | Example bank row → stored | Result |
| --- | --- | --- | --- |
| 1 | same `bankRef` on the same account, live **or deleted** | OFX `FITID 20261112-0042` −12,90; booking with that `bankRef` | live → skipped "kannte ich schon"; deleted by `finance.lastImportUndo` → **restored** by the re-import (one record per `bankRef`), the row going through its case again (case 3 → `settleIncome` restores); deleted otherwise → skipped, counted "hattest du gelöscht", unticked in "Ansehen" |
| 2 | today's key (date, amount, payee, purpose[0..40] + `#n`), **every row** | CSV 2026-11-03 −12,99 "STREAMLY" "Abo 11/26"; old booking from before 4a with the same four | skipped |
| 3 | main income's oldest unsettled occurrence (`pendingOccurrence`, 01), due or not yet due; series payee word in the text; bank date ±5 days of its due date; amount may differ | CAMT +2.398,50 on 11-30 "ARBEITGEBER BEISPIEL GMBH LOHN 11/26"; due 12-01, not settled (early salary, not yet waiting) | `settleIncome` (01): `rep-<root>-2026-12-01`, 2.398,50 on 11-30, `bankRef`; > 10 % off (1.900,00) → the preview asks COPY §7 `isSalary` ("Ist das „Gehalt“ vom 1. Dez.?" · "Ja" · "Nein, eigene Buchung") |
| 4 | planned booking without `bankRef`: `rep-…` (also settled by "Ist da"), `sub-…`, `inv-…` of the same series / subscription / invoice (payee word contained), date ±5 days of its due date; incomes: amount may differ; expenses: equal, or different with the payee word contained → joined but **unticked**, with COPY §7 `amountDiffers` ("Ist das {name} vom {date}? Der Betrag ist anders: {amount}." · "Ja, zusammenführen" · "Nein, eigene Buchung") | (a) +2.398,50 on 11-30 vs `rep-<salary>-2026-12-01` 2.400,00 settled by "Ist da"; (b) −780,00 on 11-02 "HAUSVERWALTUNG BEISPIEL MIETE" vs self-booked `rep-<rent>-2026-11-01` 780,00; (c) −12,99 on 11-16 "STREAMLY EXAMPLE" vs `sub-<Streamly>-2026-11-15`; (d) −795,00 on 11-02 "HAUSVERWALTUNG BEISPIEL MIETE" vs `rep-<rent>-2026-11-01` 780,00 (rent changed) → unticked with the question | joined: takes the bank's amount (a: 2.398,50), date and `bankRef` |
| 5 | own booking: same amount, same account, date ±3 days, own payee (if any) in the text; nearest date; each joins once | own 12,90 "Bäckerei" 11-12; bank 11-13 −12,90 "BÄCKEREI BEISPIEL KARTE 1234" | joined: own id, category, note kept; takes date, payee text, `bankRef` |
| 6 | subscription charge (CONCEPT §1.2) | −29,90 on 11-20 "FITWERK STUDIO"; Fitwerk 29,90 on the 20th, nothing booked | new, `sourceRef subscription:<id>` |
| 7 | open invoice, "paid by a booking" (CONCEPT §1.2) | −86,40 on 11-16 "STADTWERKE MUSTERSTADT" "RE-2026-0815"; rest 86,40, deadline 11-17 | new, `sourceRef invoice:<id>`; "Als bezahlt markieren" ticked → `invoice.settleRequested` |
| 8 | none | −23,40 on 11-14 "TANKSTELLE SÜD" | new; category rule → last → keyword (`importer.ts:111`) |

Cases 4 and 5 take only candidates **without** `bankRef`. Exception: a booking whose `bankRef` starts with `key:` may be joined when the incoming row carries a real bank reference (a CSV first, then an OFX/CAMT of the same period); the real reference then replaces the `key:` one.

**Known limits:** the same file imported on two devices before they sync is booked twice, as today (ids are random; never-twice rests on values) · two payments of the same amount at the same shop within three days, one typed by hand and one not, can join the wrong one – the preview shows every join · deleted rows from before 4a (no `bankRef`) come back as new on a re-import, as today.

## Layout

Line: `ListSurface` (`--radius-lg`, `--space-1 --space-2`), `ItemRow` min 2.75 rem, icon 20 px module hue, title 500, meta `--text-sm` muted; actions right on desktop, under the text on the phone (indented 20 px + `--space-3`); wrapped `sm` buttons with a row gap ≥ `--space-3`. Several lines: a stack with `--space-2`.

## Interactions

Drop on the page (desktop); "Übernehmen" is the line's one primary; after "Übernehmen" focus moves to "Rückgängig"; the result text goes into a live region that exists before (not `role="status"` on the inserted row); "·" separators `aria-hidden`; hidden values mask amounts in the line and its toasts.

## Data

No schema change (`bankRef` from 1); `_meta` `finance.bankAccounts`, `finance.importHashes`, `finance.lastImportUndo`; no index; old rows keep today's key and gain no `bankRef`.

## Edge cases

Two equal coffees (3,20 on 11-10 and 11-12, one own booking on 11-10) → only the 11-10 row joins · a CSV re-imported after a join changed the note → case 1 by `key:` · 2 001 rows → refused · XML with a DTD → refused · a joined booking edited before "Übernehmen" → conflict (existing rule).

## Tests

| Test | Rows |
| --- | --- |
| `intake/__tests__/match.test.ts` | each table row incl. 4a–c; two coffees; salary 1.900,00 → `askIncome`; early salary (11-30 for 12-01, not yet due) → case 3; case 5 tie; rent 795,00 vs 780,00 → case 4 joined unticked with `amountDiffers`; a booking with `bankRef 20261112-0042` is never a case-4/5 candidate; a `key:` booking joined by an OFX row → its `bankRef` becomes the FITID; walk: −3,20 on 11-12 (FITID-A), later −3,20 on 11-13 (FITID-B), same text → two bookings |
| `bankRef.test.ts` | reference wins; without one `key:` is stable for the same row and differs for `#2` |
| `tombstone.test.ts` | undo then re-import → the same records restored (one per `bankRef`, no new id); delete one then re-import → skipped, counted, unticked, ticking restores; a tombstone synced from another device → skipped like a deleted one |
| `undo.test.ts` | undo reopens the settled invoice (`undo: true`, other bookings untouched); undo of a case-3 import → back to waiting (`unsettleIncome`), and a re-import restores the settle through `settleIncome`; `lastImportUndo.ids` lists created, restored and settled ids; the same file can be read again; the remembered account stays |
| `settle.test.ts` | ticked → one `invoice.settleRequested`; `invoice.paid` with `bookedBy` → finance books nothing |
| `plan.test.ts`, `batches.test.ts` | `preselected` join starts ticked, other updates unticked; `commitImport` counts exactly what it wrote |
| `core/io/bank.test.ts`, `ofx.test.ts` | CAMT refs; `NOTPROVIDED` ignored; DTD refused |
| `checkFile.test.ts` | `.pdf` → unknown; 5 MB + 1 byte → tooLarge; 2 001 rows → tooMany |
| e2e `web/e2e/finance-import.spec.ts` | desktop: drop a CSV with 6 rows (2 typed) → "4 neue · 2 … zusammengeführt" → "Übernehmen" → 6 bookings → "Rückgängig" restores; phone: "Datei einlesen" → file → "Übernehmen" |
| `geld-im-blick.spec.ts` path D | `IST` desktop 2 (drop + "Übernehmen"), phone 3 ("Datei einlesen", the file, "Übernehmen"; 2 only with 4b's share – a hand test); the remembered account seeded; `duplicates` 2, `doubled` 0 |

Green: `core/importer/*.test.ts`, `privacy.test.ts` unchanged.

## Not in this package

Android share, PWA share target, watched folder (4b) · notifications (5) · banks beyond PayPal.

## Not specified – ask the designer chat

none
