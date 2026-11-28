# Finance and saving – see what is free, record in one grip, save more easily, bookings without typing

Brief (maintainer, 2026-11-28): "Bei Finanzen und Kontostand brauche ich eine Möglichkeit, in der Übersicht Ausgaben hinzuzufügen und das Budget, das noch offen ist, direkt zu sehen … Finanzen soll mir besser beim Sparen helfen … Ich gebe sehr oft Geld aus, das ich nicht habe, weil ich nicht genug nachdenke. Kann man PayPal, Sparkasse oder was auch immer anbinden, damit ich es nicht selbst eintragen muss?" Design round only – **nothing here is product code.**

**State: stopped for three questions to the maintainer** (below). After the answer: concept, copy, accessibility notes, hand-offs and the package plan follow without further questions.

| File | What |
| --- | --- |
| [ANALYSIS](ANALYSIS.md) | measured grips today, what "Frei bis Monatsende" counts, critique of the money cards, what the money modules know of each other, the import today |
| [PROPOSAL](PROPOSAL.md) | what the stop shows: the number "Noch frei" with three examples, the card in two directions, "Geht das?", Bedenkzeit, saving |
| [DECISION-INTAKE](DECISION-INTAKE.md) | five ways to get bookings without typing, with sources |
| `mockups/` | pages `p2-*`, `render.mjs` (pictures go to `web/.screens/finance-saving/`, never into the repo) |

Measuring script: `web/e2e/usecases/geld-im-blick.spec.ts` (run command in [ANALYSIS §1](ANALYSIS.md)).

## The eight sentences (set by the brief)

1. **One honest number in front: "noch frei"** – after what surely still goes out; readable for today, the week and the month; explained one tap away.
2. **An expense in one grip, from the overview:** amount, done; the rest is guessed and can be changed.
3. **The moment before buying counts:** "Geht das?" and a Bedenkzeit list in the Merkliste. Help to think, never a lock.
4. **Saving is visible and easy:** goals, one proposal when the month starts, calm progress.
5. **No guilt, no drama:** no red except overdue; nothing counts slips.
6. **As little typing as possible:** file import almost by itself, payment notifications as suggestions, a bank connection only as a decision paper.
7. **Safety and privacy:** money data stays on the device and in the own sync; nothing to an AI cloud; no new network destination without the maintainer's yes; no bank credentials stored in this round; amounts on the overview can be hidden.
8. **Cents, `createRepo`, the rules of `CLAUDE.md`;** only invented amounts, firms and accounts in the repo.

## Waits on the maintainer (the stop of phase 2)

Recommendation first; "ok" takes all three.

1. **The card: direction A or B?** – **A** ("Eine Zahl, ein Feld": the number of today in front, the amount typed straight into the card). B ("Umschläge") shows more and asks more. [PROPOSAL §2](PROPOSAL.md)
2. **Is the number "Noch frei" right like this?** – **yes**, with its two deliberate changes against today: the salary counts only once it is there, and the number reaches to the next income instead of the calendar month's end. [PROPOSAL §1](PROPOSAL.md)
3. **Which ways of reading in get built?** – **the file import made effortless (incl. PayPal export), then payment notifications on Android as suggestions; no bank connection now** (FinTS worth a second look later, aggregators and the PayPal interface not). [DECISION-INTAKE](DECISION-INTAKE.md)
