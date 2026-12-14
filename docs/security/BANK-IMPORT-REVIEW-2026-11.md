# Bank importers – security review (2026-11-29)

Read in full for finance & saving package 4a (the launch reviews left them unread): `web/src/core/io/{bank,bankPresets,csv,ofx,qif,amount,dates}.ts`, `web/src/modules/finance/{bankRead,bankMemory,importer}.ts` and the new `modules/finance/intake/*`. Threat: a bank file the user drops or picks is attacker-shaped (a forwarded "statement", a manipulated export). The importers run in the web layer of every channel (PWA, desktop webview, Android webview); they have no network, no file-system right and write only through `createRepo` after "Übernehmen".

## Findings

| # | Area | Finding | Severity | State |
| --- | --- | --- | --- | --- |
| 1 | `bank.ts` `splitComdirect` | The comdirect split (`(.*?)\s*(?=…\|$)`) backtracks quadratically on a long run of whitespace in one cell: 40 000 spaces took 2.3 s, a 5 MB cell would freeze the tab (local denial of service by a file the user opens). | low | fixed: whitespace is collapsed before the split (linear: 2 MB in 40 ms); test in `bank.test.ts` |
| 2 | CAMT XML | `DOMParser` in Chromium/WebView2/Android WebView does not load external entities or DTDs, but internal entities ("billion laughs") were not refused. | low | fixed: text containing `<!DOCTYPE` or `<!ENTITY` is refused before any parser sees it (`hasXmlDeclarations`); tests in `bank.test.ts`, `importLine.test.ts` |
| 3 | Size | No size limit before reading; rows over 2 000 were silently cut. | low | fixed: extension and ≤ 5 MB checked on name and size before a byte is read; > 2 000 rows refused, never truncated (`intake/checkFile.ts`) |
| 4 | OFX | Parsed by regular expressions on leaf tags (`<TAG>value`), not by an XML parser: no entity expansion beyond the five named entities and numeric references (range-checked, `String.fromCodePoint` guarded). All patterns are linear. | – | no change |
| 5 | CSV / QIF | Hand-written single-pass CSV parser (quotes, delimiters), QIF line split: linear, no `eval`, no dynamic property names on objects (rows are keyed by normalized header into fresh objects; a header `__proto__` becomes a normal own key of a plain record, read only by name). | – | no change |
| 6 | Amounts | Integer cents only; ISO amounts with more than two non-zero decimals are refused; `Number.isSafeInteger` checked. | – | no change |
| 7 | Stored traces | Device-local `_meta` only (never synced, never in a backup or diagnostics): the content hash of imported files (last 100), the remembered account per layout – for OFX/CAMT keyed by SHA-256 of the file's account id, which only avoids storing the plain IBAN (an IBAN's space is small enough to brute-force; it is no secret protection), the ids of the last undone import, column assignments. `bankRef` is a value of the booking and travels end-to-end encrypted like every value; a `key:` reference is a hash of date, amount, payee and purpose. | – | as designed (CONCEPT-INTAKE §2) |
| 8 | Writes | Nothing is written before "Übernehmen"; the held file lives in memory and is dropped with the app. A failing commit takes back what it wrote (`commitImport`). Joins are updates that are skipped when the booking changed since the preview. | – | as designed |
| 9 | Text shown | Payee and purpose from the file are rendered as React text (no HTML), in the line and in "Ansehen". | – | no change |

## Not covered

PayPal: no preset in 4a (no anonymised header row from the maintainer yet). Android share, PWA share target and the watched folder (package 4b) bring new entry points and get their own threat-model section there.
