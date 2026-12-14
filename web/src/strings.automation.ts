import { defineBundle } from '@/core/i18n/bundle';

/**
 * Texts of the automation templates (`core/automation/templates.ts`): name and one-line description
 * for the settings, plus the wording of the hints, reminders and entries a rule leaves. `{field}`
 * is replaced by the engine from the event (see `core/automation/template.ts`). Calm wording: no
 * guilt, no counters, no exclamation marks (docs/design/FOCUS-WORDING.md).
 */
const de = {
  settings: {
    title: 'Automatisierungen',
    description:
      'Fertige Regeln nach dem Muster „Wenn das passiert, dann tu das“. Alles bleibt auf diesem Gerät, nichts wird gelöscht oder verschickt.',
    keywords: ['Regeln', 'Automatisierung', 'Wenn dann', 'Vorlagen', 'Trockenlauf', 'Erinnerung'],
    enabled: 'Automatisierungen verwenden',
    enabledHint: 'Aus: keine Regel läuft, nichts wird beobachtet.',
    dryRun: 'Nur ausprobieren (Trockenlauf)',
    dryRunHint:
      'Die Regeln schreiben nur ins Protokoll, was sie tun würden. Es ändert sich nichts.',
    limit: 'Regelläufe pro Stunde, alle zusammen',
    limitHint: '0 heißt: kein gemeinsames Limit. Jede Regel hat zusätzlich ihr eigenes Limit.',
    templates: 'Vorlagen',
    templatesHint: 'Alle sind zu Beginn aus.',
    needs: (names: string) => `Braucht: ${names}`,
    params: { daysBefore: 'Tage vorher', time: 'Uhrzeit', minutes: 'Minuten' } as Record<
      string,
      string
    >,
    ruleOn: (title: string) => `${title} einschalten`,
  },
  log: {
    title: 'Regel-Protokoll',
    description: 'Was die Regeln zuletzt getan haben. Ein Lauf lässt sich zurücknehmen.',
    keywords: ['Protokoll', 'Regel', 'Rückgängig', 'Verlauf', 'Automatisierung'],
    listLabel: 'Letzte Regelläufe',
    empty: 'Noch kein Regellauf.',
    undo: 'Rückgängig',
    undone: 'Zurückgenommen',
    undoneDetail: (removed: number, kept: number) =>
      kept > 0
        ? `${removed} zurückgenommen, ${kept} behalten (inzwischen geändert).`
        : `${removed} zurückgenommen.`,
    results: {
      done: 'ausgeführt',
      dry: 'Trockenlauf',
      skipped: 'übersprungen',
      error: 'nicht möglich',
    } as Record<string, string>,
    reasons: {
      loop: 'Schleife erkannt',
      depth: 'zu viele Schritte hintereinander',
      limit: 'Limit pro Stunde erreicht',
      'global-limit': 'gemeinsames Limit erreicht',
      duplicate: 'schon erledigt',
    } as Record<string, string>,
    notes: {
      dry: 'nur geprüft',
      exists: 'war schon da',
      busy: 'läuft schon',
      incomplete: 'unvollständig',
      'not-allowed': 'nicht erlaubt',
      'module-unavailable': 'Modul ist aus',
      'no-target': 'Eintrag nicht gefunden',
      conflict: 'Eintrag wurde geändert',
      error: 'Fehler',
      'unknown-profile': 'Profil unbekannt',
      invalid: 'ungültig',
    } as Record<string, string>,
    suggestions: 'Vorschläge',
    suggestionsHint:
      'Eine Regel hat diese Einträge vorbereitet. Gespeichert wird erst, wenn du bestätigst.',
    review: 'Prüfen',
    dismiss: 'Verwerfen',
    reviewTitle: 'Vorschlag prüfen',
  },
  palette: {
    run: (title: string) => `Regel ausführen: ${title}`,
    ran: 'Regel ausgeführt.',
    log: 'Regel-Protokoll öffnen',
    undoLast: 'Letzte Regel-Ausführung rückgängig',
    nothingToUndo: 'Es gibt nichts zurückzunehmen.',
    keywords: ['regel', 'automatisierung', 'protokoll'],
  },
  dev: {
    dryRunAll: 'Regeln trocken laufen lassen',
    dryRunDone: (n: number) => `Trockenlauf: ${n} Regeln geprüft, siehe Regel-Protokoll.`,
    dryRunNone: 'Keine Regel ist an.',
  },
  templates: {
    invoiceDue: {
      title: 'Rechnung bald fällig',
      description:
        'Erinnerung und Aufgabe, wenn eine offene Rechnung in den nächsten Tagen fällig wird.',
      reminder: 'Rechnung {payee} ist am {dueDate} fällig',
      task: 'Rechnung {payee} bezahlen',
    },
    stockLow: {
      title: 'Vorrat fast leer',
      description:
        'Setzt einen Vorrat auf die Einkaufsliste, sobald er den Mindestbestand erreicht.',
    },
    priceUp: {
      title: 'Abo wird teurer',
      description: 'Ein Hinweis, wenn sich der Preis eines Abos erhöht.',
      notice: '{name}: Preis um {percent} % erhöht',
    },
    weeklyReview: {
      title: 'Wochenrückblick',
      description: 'Ein Hinweis zu einer festen Zeit, einmal in der Woche.',
      notice: 'Zeit für den Wochenrückblick',
      body: 'Was lief gut, und was steht als Nächstes an?',
    },
    invoiceMail: {
      title: 'Rechnung per Mail',
      description:
        'Legt einen Vorschlag an, wenn eine neue Mail nach einer Rechnung aussieht. Du bestätigst ihn selbst.',
    },
    timeFocus: {
      title: 'Zeiterfassung startet Fokus',
      description:
        'Startet eine Fokusrunde, wenn du die Zeiterfassung startest und keine Runde läuft.',
      task: 'Zeiterfassung',
    },
    renewal: {
      title: 'Abo wird bald abgebucht',
      description: 'Erinnerung einige Tage vor der nächsten Abbuchung.',
      reminder: '{name} wird am {nextDate} abgebucht',
    },
    habitEvening: {
      title: 'Ziel am Abend noch offen',
      description:
        'Ein leiser Hinweis am Abend, wenn ein Tagesziel noch offen ist. Einmal pro Ziel und Tag.',
      notice: '{name} ist heute noch offen',
      body: 'Nur, falls du magst.',
    },
    pantryExpiry: {
      title: 'Vorrat läuft bald ab',
      description: 'Eine Aufgabe, wenn das Haltbarkeitsdatum näher rückt.',
      task: '{name} aufbrauchen',
    },
    workMorning: {
      title: 'Profil „Arbeit“ am Morgen',
      description: 'Schaltet an Werktagen zu einer festen Zeit auf das Profil „Arbeit“.',
    },
    eveningProfile: {
      title: 'Profil „Abends“',
      description: 'Schaltet jeden Tag zu einer festen Zeit auf das Profil „Abends“.',
    },
    taskDone: {
      title: 'Wichtige Aufgabe erledigt',
      description: 'Ein freundlicher Hinweis, wenn eine Aufgabe mit hoher Priorität erledigt ist.',
      notice: 'Geschafft: {title}',
    },
  },
};

type Shape = typeof de;

const en: Shape = {
  settings: {
    title: 'Automations',
    description:
      'Ready-made rules of the kind “when this happens, do that”. Everything stays on this device, nothing is deleted or sent.',
    keywords: ['rules', 'automation', 'if then', 'templates', 'dry run', 'reminder'],
    enabled: 'Use automations',
    enabledHint: 'Off: no rule runs and nothing is watched.',
    dryRun: 'Just try it out (dry run)',
    dryRunHint: 'Rules only write to the log what they would do. Nothing changes.',
    limit: 'Rule runs per hour, all together',
    limitHint: '0 means no shared limit. Every rule also has its own limit.',
    templates: 'Templates',
    templatesHint: 'All of them are off at first.',
    needs: (names: string) => `Needs: ${names}`,
    params: { daysBefore: 'Days before', time: 'Time', minutes: 'Minutes' } as Record<
      string,
      string
    >,
    ruleOn: (title: string) => `Turn on ${title}`,
  },
  log: {
    title: 'Rule log',
    description: 'What the rules did lately. A run can be taken back.',
    keywords: ['log', 'rule', 'undo', 'history', 'automation'],
    listLabel: 'Latest rule runs',
    empty: 'No rule run yet.',
    undo: 'Undo',
    undone: 'Taken back',
    undoneDetail: (removed: number, kept: number) =>
      kept > 0
        ? `${removed} taken back, ${kept} kept (changed meanwhile).`
        : `${removed} taken back.`,
    results: {
      done: 'done',
      dry: 'dry run',
      skipped: 'skipped',
      error: 'not possible',
    } as Record<string, string>,
    reasons: {
      loop: 'loop detected',
      depth: 'too many steps in a row',
      limit: 'hourly limit reached',
      'global-limit': 'shared limit reached',
      duplicate: 'already done',
    } as Record<string, string>,
    notes: {
      dry: 'only checked',
      exists: 'was already there',
      busy: 'already running',
      incomplete: 'incomplete',
      'not-allowed': 'not allowed',
      'module-unavailable': 'module is off',
      'no-target': 'entry not found',
      conflict: 'entry was changed',
      error: 'error',
      'unknown-profile': 'unknown profile',
      invalid: 'invalid',
    } as Record<string, string>,
    suggestions: 'Suggestions',
    suggestionsHint: 'A rule prepared these entries. Nothing is saved until you confirm.',
    review: 'Review',
    dismiss: 'Dismiss',
    reviewTitle: 'Review suggestion',
  },
  palette: {
    run: (title: string) => `Run rule: ${title}`,
    ran: 'Rule run.',
    log: 'Open rule log',
    undoLast: 'Undo last rule run',
    nothingToUndo: 'There is nothing to take back.',
    keywords: ['rule', 'automation', 'log'],
  },
  dev: {
    dryRunAll: 'Dry-run the rules',
    dryRunDone: (n: number) => `Dry run: ${n} rules checked, see the rule log.`,
    dryRunNone: 'No rule is on.',
  },
  templates: {
    invoiceDue: {
      title: 'Invoice due soon',
      description: 'A reminder and a task when an open invoice falls due in the next few days.',
      reminder: 'Invoice {payee} is due on {dueDate}',
      task: 'Pay invoice {payee}',
    },
    stockLow: {
      title: 'Stock running low',
      description: 'Puts a pantry item on the shopping list once it reaches its minimum.',
    },
    priceUp: {
      title: 'Subscription gets pricier',
      description: 'A hint when the price of a subscription goes up.',
      notice: '{name}: price up by {percent} %',
    },
    weeklyReview: {
      title: 'Weekly review',
      description: 'A hint at a fixed time, once a week.',
      notice: 'Time for the weekly review',
      body: 'What went well, and what is next?',
    },
    invoiceMail: {
      title: 'Invoice by mail',
      description:
        'Creates a suggestion when a new mail looks like an invoice. You confirm it yourself.',
    },
    timeFocus: {
      title: 'Time tracking starts focus',
      description: 'Starts a focus round when you start time tracking and no round is running.',
      task: 'Time tracking',
    },
    renewal: {
      title: 'Subscription charged soon',
      description: 'A reminder a few days before the next charge.',
      reminder: '{name} will be charged on {nextDate}',
    },
    habitEvening: {
      title: 'Goal still open in the evening',
      description:
        'A quiet hint in the evening when a daily goal is still open. Once per goal and day.',
      notice: '{name} is still open today',
      body: 'Only if you like.',
    },
    pantryExpiry: {
      title: 'Stock expires soon',
      description: 'A task when the best-before date gets close.',
      task: 'Use up {name}',
    },
    workMorning: {
      title: 'Profile “Work” in the morning',
      description: 'Switches to the profile “Work” on weekdays at a fixed time.',
    },
    eveningProfile: {
      title: 'Profile “Evening”',
      description: 'Switches to the profile “Evening” every day at a fixed time.',
    },
    taskDone: {
      title: 'Important task done',
      description: 'A friendly hint when a high-priority task is done.',
      notice: 'Done: {title}',
    },
  },
};

export const tAuto = defineBundle(de, { en });
