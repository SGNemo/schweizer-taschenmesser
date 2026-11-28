# Handoff 4a – File import: the line, matching, PayPal, drop

**Scope:** one way from a bank file to "Übernehmen" with nothing written before, matching that never books twice, a stable bank reference, the PayPal preset, drop on the finance page and "Datei einlesen". Concept [CONCEPT-INTAKE §1–§3, §5](../CONCEPT-INTAKE.md); words COPY §7; A11Y §7; mockups `p2-intake` (b), `p3-import-states`. Needs package 1. No new right.

## Files to touch

| File | Change |
| --- | --- |
| `core/io/bank.ts` | `BankTransaction.bankRef?: string` replaces `fitId` (:25; OFX `FITID` in `ofx.ts:80`); `parseCamt` (:347) reads `Ntry/AcctSvcrRef`, else `TxDtls/Refs/AcctSvcrRef`, else `TxDtls/Refs/EndToEndId` unless `NOTPROVIDED`; before `DOMParser` refuse text containing `<!DOCTYPE` or `<!ENTITY` (`BankFormatError('unknown-format')`) |
| `core/io/bankPresets.ts` | PayPal preset (`BANK_PRESETS` :24) from the maintainer's anonymised header row; balance moves ("Bankgutschrift auf PayPal-Konto") → skipped as transfer; PayPal's transaction code column → `bankRef` |
| `modules/finance/intake/checkFile.ts` **new** | `checkBankFile({ name, size })`: extension `.csv .xml .ofx .qif`, size ≤ 5 MB → `ok` \| `refused` (nothing read) |
| `modules/finance/intake/match.ts` **new** | pure `matchRows(rows, { txs, accountId, incomes, charges, invoices, today })` → per row `{ case: 1…7, joinId?, sourceRef?, askIncome?, markPaid? }` (table below) |
| `modules/finance/intake/bankId.ts` **new** | `importedId(accountId, bankRef, key?)` (below) |
| `modules/finance/intake/lineStore.ts` **new** | zustand, in memory: held files `{ id, name, hash, text, signature, accountId?, parsed, rows, batchId }`, oldest first; nothing persisted but the remembered account and hashes |
| `modules/finance/intake/ImportLine.tsx` **new** | the line (`ListSurface` + `ItemRow` wrap, icon file): head, counts, "Übernehmen" (primary sm), "Ansehen" (ghost sm); "Auf welches Konto?" with the accounts as buttons the first time; after: "N Buchungen übernommen. · Rückgängig" |
| `modules/finance/importer.ts` | `parseBank` (:45) calls `matchRows`; candidates carry `id` (hash), `dedupeKey` (`ref:<accountId>:<bankRef>` when a reference exists, else today's key + `#n` :92), `data.bankRef`; joins become updates of the own booking; `existingKeys` (:255) adds `ref:` keys |
| `core/importer/plan.ts`, `types.ts` | optional per-row default `ImportCandidate.preselected?: boolean`; `buildPreview` (:50) uses it when set (`selected: preselected && !invalid`), else today's rule – only finance's join rows set it, every other importer's updates stay unticked |
| `core/importer/ImportPreview.tsx` | a join row reads COPY §7 ("mit Eintrag vom … zusammengeführt"), untickable; the income question for case 3 |
| `modules/finance/bankMemory.ts` | `finance.bankAccounts`: key → account id (max 30, as the mappings); key = CSV header signature (`bankHeaderSignature`); OFX/CAMT/QIF: SHA-256 of the file's own account id (OFX `ACCTID`, CAMT IBAN), else the format name |
| `modules/finance/settings.ts` | `importIdKey?: string` (base64 of 32 random bytes, created on the first import; a synced, end-to-end-encrypted setting value, not shown in the UI) |
| `modules/finance/schema.ts`, `manifest.ts`, `migrations.ts` | `transaction.bankRef: z.string().max(200).optional().meta({ internal: true })`; version 6; `6: () => Promise.resolve()` |
| `modules/finance/components/Tabs.tsx` | `TransactionsTab`: the lines on top; quiet `Button variant="ghost"` "Datei einlesen" beside the search (`FileField`, `accept=".csv,.xml,.ofx,.qif"`) |
| `modules/finance/routes/FinancePage.tsx` | desktop: `dragover`/`drop` on the page root → `checkBankFile` → line (overlay outline only while dragging, `--border-strong` 2 px dashed) |
| `modules/finance/attention.ts` | one item per waiting line (`finance:import:<hash>`, tone `accent`, `to: /finance?tab=transactions`) |
| `modules/finance/services.ts` | `invoice.paid` handler (:196): returns when `bookedBy` is set |
| `modules/finance/importer.ts` `onCommitted` | for each case-6 row with "Als bezahlt markieren" ticked: `bus.emit('invoice.settleRequested', { invoiceId, date, bookingId })` |
| `modules/invoices/services` (start function of the module's `services` contribution) | handles `invoice.settleRequested`: marks the invoice paid on `date` (as `actions.ts:11`) and emits `invoice.paid` with `bookedBy: bookingId`; already paid → nothing |
| `docs/decisions/modules-money.md` | bullet superseding "Dedupe key unchanged" (2026-10-31) |
| `docs/security/` | review of the bank importers (new report) |
| `docs/user/modules.md` + `.de.md` | the file import in a few lines |

## The pipeline (CONCEPT-INTAKE §1)

| Step | State | What shows (COPY §7) |
| --- | --- | --- |
| file arrives | `checkBankFile` refused | only the sentence "Diese Datei kenne ich nicht …"; nothing read |
| same content hash (SHA-256 of the bytes, `_meta` `finance.importHashes`, last 100) | known | "Diese Datei ist schon eingelesen." |
| read | `readBank` (`bankRead.ts:42`), UTF-8 then Windows-1252 | – |
| needs mapping | unknown layout | the line with "Ansehen" → the existing column dialog (`ColumnMapping`) |
| account | no remembered account for the signature | "Auf welches Konto?" + one button per account |
| ready | parsed and matched | "‹Bank›-Export erkannt · N neue · M kannte ich schon · K … zusammengeführt" + "Übernehmen" · "Ansehen" |
| foreign currency rows | skipped | named in the line |
| "Übernehmen" | `commitImport` (`core/importer/batches.ts:23`) | "N Buchungen übernommen. · Rückgängig" |
| "Rückgängig" | `undoImport` (:199): removes the new rows, restores joined bookings | – |
| app closed with a held file | dropped | next start: nothing (held in memory only); while open but navigated away: "Noch nicht übernommen." |

**Nothing is written before "Übernehmen"** – also the remembered account is written only then.

## Matching (CONCEPT-INTAKE §2) – first that fits wins

Example data invented; own bookings on Girokonto.

| # | Rule | Example bank row → stored | Result |
| --- | --- | --- | --- |
| 1 | same `bankRef` on the same account | OFX `FITID 20261112-0042` −12,90; stored booking with `bankRef 20261112-0042` | skipped "kannte ich schon" |
| 2 | today's key (date, amount, payee, purpose[0..40] + `#n`) | CSV 2026-11-03 −12,99 "STREAMLY" "Abo 11/26"; stored with the same four | skipped |
| 3 | waiting main income: kind income, a payee word of the series in the bank text, date within ±5 days of the due date | CAMT +2.398,50 on 11-30 "ARBEITGEBER BEISPIEL GMBH LOHN 11/26"; series "Arbeitgeber Beispiel" due 12-01 | joined: occurrence `rep-<root>-2026-12-01` booked with 2.398,50 on 11-30 + `bankRef`; > 10 % off (e.g. 1.900,00) → the preview asks "Ist das das Gehalt vom 1. Dez.?" |
| 4 | typed/accepted: same amount, same account, date ±3 days, the own payee (if any) contained in the bank text; several: nearest date, then without `bankRef`; each own booking joins once | own 12,90 "Bäckerei" 11-12; bank 11-13 −12,90 "BÄCKEREI BEISPIEL KARTE 1234" | joined: own id, category, note kept; takes date 11-13, payee text, `bankRef` |
| 5 | subscription charge (CONCEPT §1.2 predicate) | bank 11-20 −29,90 "FITWERK STUDIO"; subscription Fitwerk 29,90 on the 20th | new booking, `sourceRef subscription:<id>` |
| 6 | open invoice: amount = rest, payee or invoice reference in the text, date ±3 days of the due date | bank 11-16 −86,40 "STADTWERKE MUSTERSTADT" "RE-2026-0815"; invoice rest 86,40 due 11-17 | new booking `sourceRef invoice:<id>`; preview "Als bezahlt markieren" ticked |
| 7 | none | bank 11-14 −23,40 "TANKSTELLE SÜD" | new; category rule → last → keyword (`importer.ts:111`) |

## Id derivation

| Case | Id |
| --- | --- |
| row with `bankRef` | `bk-` + base64url(HMAC-SHA-256(`importIdKey`, accountId + "\u0000" + bankRef)), first 22 chars; the key is created on the first import if absent (not derived from the sync key) |
| row without `bankRef` | `imp-<batch>-<n>` |
| join (case 4) | the own booking's id |
| income join (case 3) | `rep-<root>-<due>` (converges with "Ist da" on another device) |

No reference appears in an id; `bankRef` is a value (end-to-end encrypted in sync). **Correctness never depends on ids converging:** case 1 compares `bankRef` by value. Converging ids only let two devices that imported the same file before syncing merge by LWW. Two devices creating a key before the first sync: LWW keeps one; rows made with the other key are still caught by case 1.

## Layout

Line: `ListSurface` (`--radius-lg`, `--space-1 --space-2`), `ItemRow` min 2.75 rem, icon 20 px module hue, title 500, meta `--text-sm` muted; actions right on desktop, under the text on the phone (indented 20 px + `--space-3`). Several lines: a stack with `--space-2`.

## Interactions

Drop only on desktop; "Übernehmen" is the line's one primary; Enter on a focused line button activates it; after "Übernehmen" focus moves to "Rückgängig"; the result line stays until the next import or dismissal; `role="status"` on the result.

## Data

Finance v6 (`bankRef`); setting `importIdKey` (synced); `_meta` `finance.bankAccounts`, `finance.importHashes`; no index; old rows keep the old key.

## Edge cases

Two equal coffees (3,20 on 11-10 and 11-12, one own booking on 11-10) → only the 11-10 row joins · a file with 2 001 rows → truncated note (`MAX_BANK_ROWS` :30) · XML with a DTD → refused · a row whose account currency differs → skipped and named · the same file on two synced devices → same `bk-` ids; before the first sync with two keys → different ids, the later import skips by case 1 · a joined own booking edited before "Übernehmen" → the update counts as conflict (existing rule in `commitImport`).

## Tests

| Test | Rows |
| --- | --- |
| `intake/__tests__/match.test.ts` | each row of the table above; two coffees; salary 1.900,00 → `askIncome`; a booking with `bankRef` loses to one without (case 4 tie) |
| `bankId.test.ts` | same input + key → same id on two "devices"; different account → different id; no `bankRef` in the id; key absent → created once and stored; two keys → the second device's rows still skipped by case 1 |
| `settle.test.ts` | ticked "Als bezahlt markieren" → one `invoice.settleRequested`; invoices emits `invoice.paid` with `bookedBy` → finance books nothing; exactly one booking for the invoice |
| `plan.test.ts` | `preselected: true` update row starts ticked; an update without it stays unticked |
| `core/io/bank.test.ts`, `ofx.test.ts` | CAMT refs read; `NOTPROVIDED` ignored; DTD refused |
| `checkFile.test.ts` | `.pdf` refused; 5 MB + 1 byte refused; `.CSV` ok |
| `bankImport.test.ts` (extend) | the same file twice → second run 0 new; joins undone by `undoImport` |
| e2e `web/e2e/finance-import.spec.ts` | drop a CSV with 6 rows (2 already typed) → line "4 neue · 2 … zusammengeführt" → "Übernehmen" → 6 bookings, no duplicates → "Rückgängig" restores |
| `geld-im-blick.spec.ts` path D | `IST` taps 2, `duplicates` 2, `doubled` 0 |

Green: `core/importer/*.test.ts`, `privacy.test.ts` unchanged.

## Not in this package

Android share, PWA share target, watched folder (4b) · notifications (5) · banks beyond PayPal.

## Not specified – ask the designer chat

none
