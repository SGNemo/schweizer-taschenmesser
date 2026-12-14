# Finance and saving – see what is free, record in one grip, save more easily, bookings without typing

Brief (maintainer, 2026-11-28): "Bei Finanzen und Kontostand brauche ich eine Möglichkeit, in der Übersicht Ausgaben hinzuzufügen und das Budget, das noch offen ist, direkt zu sehen … Finanzen soll mir besser beim Sparen helfen … Ich gebe sehr oft Geld aus, das ich nicht habe, weil ich nicht genug nachdenke. Kann man PayPal, Sparkasse oder was auch immer anbinden, damit ich es nicht selbst eintragen muss?" Design round only – **nothing here is product code.**

**State: built** (closed 2026-11-29 by package M, `docs/finance-saving-close`). Every chosen package is merged; the measuring script reads every `TARGET` on both projects ([PACKAGES](PACKAGES.md) "As built", first paragraph). Built without its sample data, as a follow-up: the first app on the payment-notification list (5). The PayPal preset (4a) followed after the close.

| # | Package | PR |
| --- | --- | --- |
| 1 | The number "Noch frei", the card "Geld", recording | [#1146](https://github.com/SGNemo/schweizer-taschenmesser/pull/1146) |
| 2 | "Geht das?" and Bedenkzeit | [#1151](https://github.com/SGNemo/schweizer-taschenmesser/pull/1151) |
| 3 | Saving | [#1150](https://github.com/SGNemo/schweizer-taschenmesser/pull/1150), fix [#1161](https://github.com/SGNemo/schweizer-taschenmesser/pull/1161) |
| 4a | File import: the line, matching (no PayPal preset) | [#1152](https://github.com/SGNemo/schweizer-taschenmesser/pull/1152) |
| 4b | Ways in: share, share target, watched folder | [#1165](https://github.com/SGNemo/schweizer-taschenmesser/pull/1165) |
| 5 | Payment notifications (no app on the list yet) | [#1172](https://github.com/SGNemo/schweizer-taschenmesser/pull/1172) |
| 6 | Finance page reordered | [#1170](https://github.com/SGNemo/schweizer-taschenmesser/pull/1170) |
| M | Measure again, close the round | [#1179](https://github.com/SGNemo/schweizer-taschenmesser/pull/1179) |

Designed 2026-11-28; the maintainer answered the stop the same day with "ok": card A, the number as proposed, file import and payment notifications; no bank connection.

| File | What |
| --- | --- |
| [ANALYSIS](ANALYSIS.md) | measured grips today, what "Frei bis Monatsende" counts, critique of the money cards, what the money modules know of each other, the import today |
| [CONCEPT](CONCEPT.md) | binding: the number "Noch frei", the card "Geld", recording, "Geht das?", Bedenkzeit, saving, the finance page reordered, data and contracts |
| [CONCEPT-INTAKE](CONCEPT-INTAKE.md) | binding: the file import made effortless, matching, payment notifications with their hard rules |
| [COPY](COPY.md), [A11Y](A11Y.md) | every word (de, en); roles, keys, contrast, targets |
| `handoff/` | `00-common` first, then one per package |
| [PACKAGES](PACKAGES.md) | order, what may run side by side, the prompts, "As built" |
| [PROPOSAL](PROPOSAL.md), [DECISION-INTAKE](DECISION-INTAKE.md) | the record of the stop: what was shown, the three worked examples, the five ways with sources |
| `mockups/` | pages `p2-*` (shown at the stop) and `p3-*` (every remaining state), `render.mjs` (pictures go to `web/.screens/finance-saving/`, never into the repo) |

Measuring script: `web/e2e/usecases/geld-im-blick.spec.ts` (run command in [ANALYSIS §1](ANALYSIS.md)).

## The eight sentences (set by the brief)

1. **One honest number in front: "noch frei"** – after what surely still goes out; readable for today, the week and the month; explained one tap away.
2. **An expense in one grip, from the overview:** amount, done; the rest is guessed and can be changed.
3. **The moment before buying counts:** "Geht das?" and a Bedenkzeit list in the Merkliste. Help to think, never a lock.
4. **Saving is visible and easy:** goals, one proposal when the month starts, calm progress.
5. **No guilt, no drama:** no red except overdue; nothing counts slips.
6. **As little typing as possible:** file import almost by itself, payment notifications as suggestions, a bank connection only as a decision paper.
7. **Safety and privacy:** money data stays on the device and in the own sync; nothing to an AI cloud; no new network destination without the maintainer's yes; no bank credentials stored in this round; a picture or card tells no more than the text beside it; amounts on the overview can be hidden; notifications only from chosen apps, and nothing of them stored except amount, merchant and the day (and, while a suggestion waits, which app it came from).
8. **Cents, `createRepo`, the rules of `CLAUDE.md`;** only invented amounts, firms and accounts in the repo.

## The stop of phase 2 – asked and answered

Asked on 2026-11-28, answered the same day with "ok" (all three recommendations):

1. **The card: direction A or B?** – **A** ("Eine Zahl, ein Feld"). [PROPOSAL §2](PROPOSAL.md)
2. **Is the number "Noch frei" right like this?** – **yes**: the salary counts only once it is there (a repeating salary no longer books itself; until then the card shows only "Noch da"), and the number reaches to the next salary instead of the calendar month's end. [CONCEPT §1](CONCEPT.md)
3. **Which ways of reading in get built?** – **the file import made effortless (incl. PayPal export), then payment notifications on Android as suggestions; no bank connection.** The notification package and the package with the new file entry points are merged by the maintainer himself. [CONCEPT-INTAKE](CONCEPT-INTAKE.md)

## Decided here (say so if you want it otherwise)

- **The overview "Ruhig" stays one card.** The money card shows in "Ausführlich"; from "Ruhig" the number is one tap away ("Mehr anzeigen" – and that stays open, so whoever uses the full overview sees the card at once). A money line inside the one calm card would break the rule that made it calm.
- **"Kontostand" stays, smaller and second.** The largest money figure on the overview is "Noch frei".
- **No running totals** – not of days over the day rate, not of things not bought.
