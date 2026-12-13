import { useLoadedAiSchemas } from '@/core/ai/loadSchemas';
import { useDeferredValue, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { isAiConfigured, useAiConfig } from '@/core/ai/config';
import { useAiOn } from '@/core/ai/switch';
import { quoted } from '@/core/i18n/format';
import { getLang } from '@/core/i18n/lang';
import { getPlatform } from '@/core/platform';
import { useWriteLabel } from '@/core/shell/writeAvailable';
import { detectIntent } from '@/core/ai/write/rules/intent';
import { parseIntent } from '@/core/ai/intent/parser';
import { today } from '@/core/time/dates';
import { useCaptureTypes } from '@/quickCapture/ui/useCaptureTypes';
import { writeCaptureDraft } from '@/quickCapture/ui/draft';
import { useAiWriteSettings } from '@/core/ai/write/settings';
import { calculate, calculateExpression, type ExpressionAnswer } from '@/core/calc/phrases';
import { activeManifests } from '@/core/modules/contributions';
import { useModuleStates } from '@/core/modules/activation';
import { availableManifests, isVisible } from '@/core/modules/available';
import { openReminderCenter } from '@/core/notifications/centerStore';
import { addRecent, readRecent, type RecentEntry } from '@/core/search/recent';
import { useFocusSettings } from '@/core/settings/focus';
import { settingsPath } from '@/core/settings/registry/paths';
import { SETTINGS_CATEGORIES } from '@/core/settings/registry/categories';
import { searchSettings, type SettingsSearchResult } from '@/core/settings/registry/search';
import { applyQuick, QUICK_SETTINGS } from '@/core/settings/quick';
import { applyProfile, builtinProfiles } from '@/core/settings/profiles';
import { tSettings3 } from '@/strings.settings3';
import { tAuto } from '@/strings.automation';
import { undoLastRun, runRuleById } from '@/core/automation';
import { useAutomationSettings } from '@/core/automation/settings';
import { resolveRules } from '@/core/automation/templates';
import { openAppImport } from '@/core/importer/appImportStore';
import { formatMuteEnd, MUTE_PRESETS, muteUntil, setMute } from '@/core/notifications/mute';
import { now } from '@/core/time/now';
import { isCredentialPath } from '@/core/text/credentialPath';
import { normalize } from '@/core/text/normalize';
import { useSettingsSections } from '@/pages/settings/useSections';
import { useSettingFields } from '@/core/settings/loadFields';
import type { ResultRow } from '@/core/ai/query/types';
import { useSetupHost } from '@/core/setup/host';
import { useTools } from '@/core/tools/state';
import type { ToolAnswer } from '@/core/tools/types';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { tCockpit } from '@/strings.cockpit';
import { enterCockpit, exitCockpit } from './useCockpit';
import { Button, Dialog, Icon, Keys, NoReadAid, type IconName } from '@/ui';
import { paletteKeys } from '@/core/keyboard/labels';
import { useShortcutPrefs } from '@/core/keyboard/prefs';
import { useVoicePrefs } from '@/core/voice/settings';
import { AnswerView } from './assistant/AnswerView';
import { VoiceMic } from './voice/VoiceMic';
import { useVoice } from '@/core/voice/store';
import { useAssistant, useSearchState } from './assistant/useAssistant';
import { useModuleNavItems, useNavTree, useQuickAddActions } from './useNavItems';
import { reportBug } from '@/core/diagnostics/report';
import { tDiag } from '@/strings.diagnostics';
import { tComfort } from '@/strings.comfort';
import styles from './CommandPalette.module.css';
import { loadDevCommands } from './devTools';
import answerStyles from './assistant/assistant.module.css';
import { tImporters } from '@/strings.importers';

export interface Command {
  id: string;
  label: string;
  icon: IconName;
  run: () => void;
  /**
   * Only offered once the (normalised) query starts with this text – for long lists of commands
   * (every setting) that would otherwise hijack Enter for natural-language questions.
   */
  onlyWhenQueryStartsWith?: string;
  /** Extra words that find the command (everyday names) besides its label. */
  keywords?: readonly string[];
  /** A longer text (a module's description) that finds the command only as typed, never word by word. */
  phrase?: string;
  /** The keys that reach this command directly (`F8`, `T R`), shown behind its label. */
  shortcut?: string[];
}

export { normalize };

const HELP_URL = 'https://github.com/SGNemo/schweizer-taschenmesser/blob/main/docs/user';

const WORDS = /[^\p{L}\p{N}]+/u;

/**
 * The typed text occurs in the label or the keywords, or every typed word starts a word there, in any
 * order ("ausschalten modul" finds "Modul ausschalten"). Word starts only, so a sentence to capture
 * does not find a command whose description merely contains its words somewhere.
 */
export function filterCommands(commands: Command[], query: string): Command[] {
  const q = normalize(query);
  if (!q) return commands;
  const typed = q.split(WORDS).filter(Boolean);
  return commands.filter((c) => {
    if (c.onlyWhenQueryStartsWith && !q.startsWith(c.onlyWhenQueryStartsWith)) return false;
    const text = normalize([c.label, ...(c.keywords ?? [])].join(' '));
    if (text.includes(q) || (c.phrase && normalize(c.phrase).includes(q))) return true;
    const words = text.split(WORDS);
    return typed.length > 1 && typed.every((w) => words.some((x) => x.startsWith(w)));
  });
}

/** Children as they are, or without the reading aid. */
function ReadAidGate({ off, children }: { off: boolean; children: ReactNode }) {
  return off ? <NoReadAid>{children}</NoReadAid> : children;
}

export function CommandPalette() {
  const open = useUiStore((s) => s.paletteOpen);
  const setOpen = useUiStore((s) => s.setPaletteOpen);
  const writeMode = useUiStore((s) => s.paletteWrite);
  const write = useWriteLabel();
  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title={writeMode ? write.label : t.palette.title}
    >
      {/* Dialog only renders children while open, so the body remounts with fresh state. */}
      <PaletteBody onDone={() => setOpen(false)} />
    </Dialog>
  );
}

type Option = { recent?: boolean } & (
  | { kind: 'command'; key: string; label: string; icon: IconName; command: Command }
  | { kind: 'hit'; key: string; label: string; icon: IconName; row: ResultRow }
  | { kind: 'setting'; key: string; label: string; icon: IconName; hit: SettingsSearchResult }
  | { kind: 'tool'; key: string; label: string; icon: IconName; answer: ToolAnswer }
  | { kind: 'calc'; key: string; label: string; icon: IconName; copy?: string }
  | { kind: 'ask'; key: string; label: string; icon: IconName; forceModel: boolean }
  | { kind: 'capture'; key: string; label: string; icon: IconName }
);

/** A line the calculator or a tool already answered is neither a question nor an entry. */
const answered = (o: Option): boolean => o.kind === 'calc' || o.kind === 'tool';

/** The typed text without the "?" that only marks it as a question. */
const ASK_MARK = /^\?+\s*/;
export const questionText = (query: string): string => query.trim().replace(ASK_MARK, '');

/**
 * What Enter means for free text: a "?" at the start or the end, a question word, or a phrase the local parser
 * answers on the device asks; everything else is handed to quick capture. The leading "?" is not part of the question.
 */
export function readQuery(
  query: string,
  manifests: Parameters<typeof detectIntent>[1],
): { text: string; asks: boolean; explicit: boolean; intent: ReturnType<typeof detectIntent> } {
  const trimmed = query.trim();
  const text = questionText(query);
  const explicit = text !== trimmed || text.endsWith('?');
  const intent = detectIntent(text, manifests);
  const asks =
    explicit ||
    intent === 'question' ||
    (text !== '' && parseIntent(text, { today: today() }).kind === 'intent');
  return { text, asks, explicit, intent };
}

function PaletteBody({ onDone }: { onDone: () => void }) {
  const schemas = useLoadedAiSchemas(); // re-render (and re-detect write intent) once the schemas arrived
  const navigate = useNavigate();
  const moduleItems = useModuleNavItems();
  const tree = useNavTree();
  const quickActions = useQuickAddActions();
  const config = useAiConfig();
  const aiOn = useAiOn();
  const { state, submit, reset } = useAssistant();
  const writeMode = useUiStore((s) => s.paletteWrite);
  const [writeSettings] = useAiWriteSettings();
  const states = useModuleStates();
  const showPreview = useUiStore((s) => s.showPreview);
  const write = useWriteLabel();
  const captureTypes = useCaptureTypes().available;
  const canCapture = captureTypes.length > 0;
  const { pathname } = useLocation();
  // Inside a module its entries are the default target of a sentence without a module word.
  const preferModule = availableManifests().find(
    (m) => pathname === `/${m.id}` || pathname.startsWith(`/${m.id}/`),
  )?.id;
  const cockpit = useUiStore((s) => s.cockpit);
  const pictures = useUiStore((s) => s.pictures);
  const lastPictures = useUiStore((s) => s.lastPictures);
  const [query, setQuery] = useState('');
  // The field answers at once; the filter, the settings search and the intent reading follow one beat later (QA 8, Z12).
  const listQuery = useDeferredValue(query);
  // "=…" is evaluated by the calculator engine, which loads on first use; the answer belongs to one query.
  const [exprAnswer, setExprAnswer] = useState<{
    query: string;
    answer: ExpressionAnswer;
  }>();
  useEffect(() => {
    if (!query.trim().startsWith('=')) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void calculateExpression(query).then((answer) => {
        if (!cancelled && answer) setExprAnswer({ query, answer });
      });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);
  const [active, setActive] = useState(0);
  // QA 8 N5: with nothing found, the first Enter on "Neu eintragen" only asks; the second, named one creates.
  // The query the first Enter was pressed for: any change of the text (typed or spoken) asks again.
  const [armedFor, setArmedFor] = useState<string>();
  // The text an Enter was pressed for while the list had not caught up with it yet.
  const [enterFor, setEnterFor] = useState<string>();
  const listId = useId();
  const toast = useUiStore((s) => s.toast);
  const openSetup = useSetupHost((s) => s.openWizard);
  const openTools = useUiStore((s) => s.openTools);
  const tools = useTools();
  const settingsSections = useSettingsSections();
  useSettingFields(true); // module rows for the settings hits: load when the palette opens, not only at idle
  const [focus] = useFocusSettings();
  // Read once per opening of the palette: what was used before, newest first.
  const [recent] = useState<RecentEntry[]>(() => readRecent());

  // Recognised speech lands in the input like typed text (appended, never replacing what is there).
  const pending = useVoice((s) => s.pending);
  const [handledVoice, setHandledVoice] = useState(0);
  if (pending && pending.id !== handledVoice) {
    // Adjusting state during render (like Dialog): the text joins what is already typed.
    setHandledVoice(pending.id);
    setQuery((q) => (q.trim() ? `${q.trimEnd()} ${pending.text}` : pending.text));
    setActive(0);
    setEnterFor(undefined);
  }
  useEffect(() => {
    if (pending) useVoice.getState().takePending();
  }, [pending]);

  const [devCommands, setDevCommands] = useState<Command[]>([]);
  useEffect(() => {
    void loadDevCommands?.().then((m) => setDevCommands(m.devCommands()));
  }, []);

  const shortcutPrefs = useShortcutPrefs();
  const voiceKey = useVoicePrefs().key;
  const keyHints = useMemo(
    () =>
      paletteKeys(
        shortcutPrefs,
        voiceKey,
        (tools?.active ?? []).map((x) => x.id),
      ),
    [shortcutPrefs, voiceKey, tools],
  );
  const [automation] = useAutomationSettings();
  const automationCommands = useMemo<Command[]>(() => {
    if (!automation?.enabled) return [];
    const p = tAuto.get().palette;
    const toast = useUiStore.getState().toast;
    return [
      ...resolveRules(automation).map((rule) => ({
        id: `automation-run-${rule.id}`,
        label: p.run(rule.title),
        icon: 'check' as IconName,
        // listed only once the user types "regel …", so the empty palette stays calm
        onlyWhenQueryStartsWith: p.keywords[0],
        keywords: p.keywords,
        run: () => void runRuleById(rule.id).then(() => toast(p.ran)),
      })),
      {
        id: 'automation-log',
        label: p.log,
        icon: 'settings' as IconName,
        keywords: p.keywords,
        run: () => navigate(settingsPath('benachrichtigungen', 'automation-log')),
      },
      {
        id: 'automation-undo',
        label: p.undoLast,
        icon: 'undo' as IconName,
        keywords: p.keywords,
        run: () =>
          void undoLastRun().then((r) =>
            toast(r ? tAuto.get().log.undoneDetail(r.removed, r.kept) : p.nothingToUndo),
          ),
      },
    ];
  }, [automation, navigate]);

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => void navigate(to);
    // QA 8 N6: everyday words find pages too ("Einkaufsliste" → Listen, "Modul ausschalten" → Bibliothek).
    const pageWords = (id: string | undefined): string[] =>
      (id && tComfort.get().pageWords[id]) || [];
    const list: Command[] = [
      {
        id: 'dashboard',
        label: t.nav.home,
        icon: 'home',
        keywords: pageWords('dashboard'),
        run: go('/'),
      },
      ...tree.areas.map((a) => ({
        id: `area-${a.id}`,
        label: a.label,
        icon: a.icon,
        run: go(a.to),
      })),
      ...quickActions.map((a) => ({
        id: `new-${a.icon}-${a.id}`,
        label: a.notNewEntry ? a.label : t.palette.newEntry(a.label),
        icon: 'plus' as IconName,
        run: go(a.to),
      })),
      ...moduleItems.map((i) => ({
        id: i.to,
        label: i.label,
        icon: i.icon,
        keywords: pageWords(i.moduleId),
        run: go(i.to),
      })),
      {
        id: 'reminder-next',
        label: t.palette.nextReminder,
        icon: 'bell',
        run: () => openReminderCenter('next'),
      },
      {
        id: 'reminder-random',
        label: t.palette.randomReminder,
        icon: 'bell',
        run: () => openReminderCenter('random'),
      },
      {
        id: 'cockpit',
        label: cockpit ? tCockpit.get().exit : tCockpit.get().enter,
        icon: cockpit ? ('minimize' as IconName) : ('maximize' as IconName),
        run: () => (cockpit ? exitCockpit() : enterCockpit((to) => void navigate(to), pathname)),
      },
      {
        id: 'cockpit-edit',
        label: tCockpit.get().customize,
        icon: 'edit' as IconName,
        run: () => {
          if (!cockpit) enterCockpit((to) => void navigate(to), pathname);
          useUiStore.getState().setHomeEditing(true);
        },
      },
      {
        // "Bilder: Aufgeräumt" / "Bilder: Verspielt": toggles between tidy and the last other value.
        id: 'pictures',
        label: t.palette.pictures(t.settings.pictures[pictures === 'tidy' ? lastPictures : 'tidy']),
        icon: 'image' as IconName,
        keywords: tComfort.get().synonyms['appearance--pictures'] ?? [],
        run: () => useUiStore.getState().setPictures(pictures === 'tidy' ? lastPictures : 'tidy'),
      },
      {
        id: 'library',
        label: t.nav.library,
        icon: 'grid',
        keywords: pageWords('library'),
        run: go('/library'),
      },
      {
        id: 'settings',
        label: t.nav.settings,
        icon: 'settings',
        keywords: pageWords('settings'),
        run: go('/settings'),
      },
      {
        id: 'report-bug',
        label: tDiag.get().report.paletteCommand,
        icon: 'alert' as IconName,
        run: () => void reportBug(),
      },
      {
        id: 'help',
        label: t.palette.helpCommand,
        icon: 'help',
        keywords: ['help', 'hilfe', 'anleitung', 'faq'],
        run: () =>
          void getPlatform().app.openUrl(`${HELP_URL}/faq${getLang() === 'de' ? '.de' : ''}.md`),
      },
      {
        // The way to the overview that does not need "?" (single-key shortcuts can be off, WCAG 2.1.4).
        id: 'shortcuts',
        label: t.palette.shortcutsCommand,
        icon: 'keyboard',
        keywords: ['tastenkurzel', 'kurzel', 'tastatur', 'shortcuts', 'keyboard', 'hotkeys'],
        run: () => useUiStore.getState().setShortcutsOpen(true),
      },
      { id: 'setup', label: t.setup.paletteCommand, icon: 'check', run: () => openSetup() },
      {
        id: 'import-app',
        label: tImporters.paletteCommand,
        icon: 'download',
        keywords: [
          'import',
          'umzug',
          'export',
          'todoist',
          'evernote',
          'keep',
          'obsidian',
          'notion',
          'outlook',
        ],
        run: () => openAppImport(),
      },
      // "Profil: Ruhig" switches a built-in profile on the spot (own profiles live in Settings and the quick bar).
      ...builtinProfiles().map((profile) => ({
        id: `profile-${profile.id}`,
        label: `${tSettings3.get().profiles.switchLabel}: ${profile.name}`,
        icon: 'settings' as IconName,
        run: () => void applyProfile(profile),
      })),
      // One command per value of a quick switch: "Farbschema: Dunkel" changes it on the spot.
      ...QUICK_SETTINGS.flatMap((q) =>
        q.options().map((o) => ({
          id: `quick-${q.id}-${o.value}`,
          label: `${q.label()}: ${o.label}`,
          icon: 'settings' as IconName,
          run: () => applyQuick(q, o.value),
        })),
      ),
      // "Erinnerungen pausieren: 1 Stunde", "…: Bis morgen", "…: Aus" (core/notifications/mute.ts);
      // the long form names what is paused, the former name "Ruhe" stays a keyword (QA 8 D4).
      ...(['off', ...MUTE_PRESETS] as const).map((v) => ({
        id: `mute-${v}`,
        keywords: tComfort.get().mute.keywords,
        label: `${tComfort.get().mute.command}: ${
          v === 'off'
            ? tComfort.get().mute.off
            : v === '1h'
              ? tComfort.get().mute.hour
              : tComfort.get().mute.tomorrow
        }`,
        icon: 'bell' as IconName,
        run: () => {
          setMute(v === 'off' ? undefined : v);
          toast(
            v === 'off'
              ? `${tComfort.get().mute.title}: ${tComfort.get().mute.off}`
              : tComfort.get().mute.until(formatMuteEnd(muteUntil(v, now()))),
          );
        },
      })),
      // Modules that are off are still found by name or purpose and lead to their library card
      // (preview modules only with "In Arbeit anzeigen", like in the library).
      ...availableManifests()
        .filter((m) => states !== undefined && !states[m.id] && isVisible(m, { showPreview }))
        .map((m) => ({
          id: `library-${m.id}`,
          label: tComfort.get().library.enable(m.name),
          icon: m.icon,
          keywords: pageWords(m.id),
          phrase: m.description,
          run: go(`/library#module-${m.id}`),
        })),
      ...(tools?.active ?? []).map((tool) => ({
        id: `tool-${tool.id}`,
        label: t.tools.paletteCommand(tool.name),
        icon: tool.icon,
        run: () => openTools(tool.id),
      })),
      // Automations (only while switched on): "Regel ausführen: …" (typed "regel …"), the log, undo.
      ...automationCommands,
      ...devCommands,
    ];
    return list.map((c) => ({ ...c, shortcut: keyHints[c.id] }));
  }, [
    navigate,
    moduleItems,
    tree,
    quickActions,
    openSetup,
    openTools,
    tools,
    devCommands,
    automationCommands,
    states,
    showPreview,
    keyHints,
    pictures,
    lastPictures,
  ]);

  const { rows: hits, settled: hitsSettled } = useSearchState(listQuery);
  const settingHits = useMemo(() => {
    const prefix = t.palette.settingsPrefix;
    const q = normalize(listQuery);
    const rest = q.startsWith(prefix) ? q.replace(/^\S+\s*/, '') : q;
    return rest.length >= 2
      ? searchSettings(settingsSections, SETTINGS_CATEGORIES, rest).slice(0, 5)
      : [];
  }, [listQuery, settingsSections]);
  const hasModel = aiOn && config ? isAiConfigured(config) : false;

  const options = useMemo<Option[]>(() => {
    const list: Option[] = filterCommands(commands, listQuery).map((c) => ({
      kind: 'command',
      key: `c-${c.id}`,
      label: c.label,
      icon: c.icon,
      command: c,
    }));
    // Nothing typed yet: what was used before comes first ("Zuletzt benutzt").
    if (!listQuery.trim() && focus.searchHistory) {
      const recents: Option[] = [];
      for (const r of recent) {
        if (r.kind === 'command') {
          const c = commands.find((x) => x.id === r.key);
          if (c)
            recents.push({
              kind: 'command',
              key: `r-${r.key}`,
              label: c.label,
              icon: c.icon,
              command: c,
              recent: true,
            });
        } else if (r.kind === 'hit' && r.to) {
          recents.push({
            kind: 'hit',
            key: `r-${r.key}`,
            label: r.label,
            icon: 'search',
            row: { id: r.key, title: r.label, subtitle: r.subtitle, fields: [], to: r.to },
            recent: true,
          });
        }
      }
      const used = new Set(recents.map((o) => o.key.replace(/^r-/, '')));
      return [...recents, ...list.filter((o) => !(o.kind === 'command' && used.has(o.command.id)))];
    }
    // A line a tool understands ("timer 10m", "umrechnen 5 km") is answered on the spot, first.
    for (const tool of tools?.active ?? []) {
      const answer = tool.expression?.(listQuery);
      if (answer)
        list.unshift({
          kind: 'tool',
          key: `tool-${tool.id}`,
          label: answer.text,
          icon: tool.icon,
          answer,
        });
    }
    // Settings are found without any prefix. For a question they stay after the assistant's entries, so
    // Enter still asks it ("offene Rechnungen" must not open a settings page); plain text lists them first (N5).
    const settingOptions: Option[] = settingHits.map((hit) => ({
      kind: 'setting',
      key: `s-${hit.sectionId}-${hit.fieldKey ?? ''}`,
      label: hit.label,
      icon: 'settings',
      hit,
    }));
    // Arithmetic is answered on the spot (0 tokens, nothing leaves the device); Enter copies it.
    const sum = calculate(listQuery);
    if (sum) {
      list.push({ kind: 'calc', key: 'calc', label: sum.text, icon: 'calculator', copy: sum.copy });
    } else if (exprAnswer?.query === listQuery) {
      // "=sqrt(2)*3": answered by the calculator engine (loads on first use).
      const a = exprAnswer.answer;
      list.push({
        kind: 'calc',
        key: 'calc',
        label: a.error ?? a.text,
        icon: 'calculator',
        copy: a.copy,
      });
    }
    const read = readQuery(listQuery, states ? activeManifests(states) : []);
    const writeIntent =
      aiOn &&
      read.text !== '' &&
      writeSettings?.enabled !== false &&
      (writeMode || (!read.explicit && read.intent === 'write'));
    // Free text that is no question goes to quick capture (local, never the assistant): Enter enters it.
    const capture: Option | undefined =
      canCapture && read.text !== '' && !read.asks && !writeMode && !list.some(answered)
        ? { kind: 'capture', key: 'capture', label: t.palette.capture, icon: 'plus' }
        : undefined;
    if (writeIntent) {
      // An entry first: Enter must not jump to a module that merely shares a word with the sentence.
      list.unshift({
        kind: 'ask',
        key: 'ask-write',
        label: t.ai.palette.write,
        icon: 'plus',
        forceModel: false,
      });
    }
    if (capture && !writeIntent) {
      list.push(capture);
      // Inside a module the write rules stay one explicit step away ("Mit KI eintragen" / "Satz eintragen").
      if (aiOn && preferModule && writeSettings?.enabled)
        list.push({
          kind: 'ask',
          key: 'ask-write',
          label: write.label,
          icon: write.ai ? 'sparkles' : 'plus',
          forceModel: false,
        });
    }
    if (aiOn && read.text) {
      if (!writeIntent) {
        list.push({
          kind: 'ask',
          key: 'ask',
          label: hasModel ? t.ai.palette.ask : t.ai.palette.askLocal,
          icon: hasModel ? 'sparkles' : 'search',
          forceModel: false,
        });
      }
      if (hasModel) {
        list.push({
          kind: 'ask',
          key: 'ask-model',
          label: t.ai.palette.askModel,
          icon: 'sparkles',
          forceModel: true,
        });
      }
    }
    // A sentence the write rules read keeps "Eintragen" first; quick capture stays one step below it.
    if (capture && writeIntent) list.splice(1, 0, capture);
    // "?" says what is meant: the question comes before commands that merely share a word with it.
    if (read.explicit && !writeIntent) {
      const asks = list.filter((o) => o.kind === 'ask');
      if (asks.length > 0)
        list.splice(0, list.length, ...asks, ...list.filter((o) => o.kind !== 'ask'));
    }
    // "Einstellung: …" says what is meant: then the settings come first.
    if (normalize(listQuery).startsWith(t.palette.settingsPrefix)) list.unshift(...settingOptions);
    else list.push(...settingOptions);
    // An entry whose title is exactly the typed text is what is meant: it comes before the other hits.
    // Inner spaces are collapsed too ("Zahnarzt  Termin" is the same title).
    const squash = (text: string) => normalize(text).replace(/\s+/g, ' ');
    const exact = capture && !writeIntent ? squash(read.text) : '';
    const exactHits: Option[] = [];
    const otherHits: Option[] = [];
    for (const row of hits) {
      const hit: Option = {
        kind: 'hit',
        key: `h-${row.subtitle}-${row.id}`,
        label: row.title,
        icon: 'search',
        row,
      };
      if (exact && row.to && squash(row.title) === exact) exactHits.push(hit);
      else otherHits.push(hit);
    }
    const found = [...exactHits, ...otherHits];
    // A question (with or without "?") keeps its "Fragen" entry first, as does a write sentence:
    // the entries then precede only the settings.
    if (writeIntent || read.explicit || read.asks) {
      const at = list.findIndex((o) => o.kind === 'setting');
      list.splice(at >= 0 ? at : list.length, 0, ...found);
      return list;
    }
    // QA 8 N5: everything that was found – commands and modules, entries, settings – comes before
    // "Neu eintragen" and the questions, so Enter opens what is shown first and never creates by accident.
    const offers = list.filter((o) => o.kind === 'capture' || o.kind === 'ask');
    const shown: Option[] = list.filter((o) => o.kind !== 'capture' && o.kind !== 'ask');
    const at = shown.findIndex((o) => o.kind === 'setting');
    shown.splice(at >= 0 ? at : shown.length, 0, ...found);
    return [...shown, ...offers];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `schemas`: the lazy schemas arrived
  }, [
    schemas, // write-intent detection reads the lazy schemas
    commands,
    hits,
    settingHits,
    tools,
    listQuery,
    hasModel,
    aiOn,
    focus.searchHistory,
    recent,
    writeMode,
    writeSettings?.enabled,
    states,
    exprAnswer,
    canCapture,
    preferModule,
    write.label,
    write.ai,
  ]);

  const question = questionText(listQuery);
  // Typed something, the search is through, and only "Neu"/questions are left: say so.
  const nothingFound =
    hitsSettled &&
    listQuery.trim().length >= 2 &&
    !listQuery.trim().startsWith('=') &&
    options.length > 0 &&
    !options.some((o) => o.kind !== 'capture' && o.kind !== 'ask');
  // The first Enter on a preselected "Neu eintragen" was pressed: the row and the status name what Enter creates.
  const confirming = armedFor === listQuery && options[active]?.kind === 'capture';

  const remember = (entry: RecentEntry) => {
    if (focus.searchHistory) addRecent(entry);
  };

  const run = (o: Option | undefined) => {
    if (!o) return;
    if (o.kind === 'ask') {
      // Questions are never remembered: people type secrets into search fields.
      return void submit(listQuery.trim().replace(ASK_MARK, ''), o.forceModel, preferModule);
    }
    if (o.kind === 'capture') {
      // Handed over as the capture draft: the sheet shows what it read, and Enter there saves. Never remembered.
      writeCaptureDraft(question);
      onDone();
      useUiStore.getState().setQuickAddOpen(true);
      return;
    }
    if (o.kind === 'tool') {
      const { run: act, copy } = o.answer;
      if (act) {
        onDone();
        void Promise.resolve(act());
      } else if (copy !== undefined) {
        // Stays open like the calculator: copy, then carry on typing.
        void navigator.clipboard.writeText(copy).then(
          () => toast(t.tools.calc.copied),
          () => undefined,
        );
      }
      return;
    }
    if (o.kind === 'calc') {
      if (o.copy === undefined) return;
      void navigator.clipboard.writeText(o.copy).then(
        () => toast(t.tools.calc.copied),
        () => undefined,
      );
      return;
    }
    onDone();
    if (o.kind === 'setting') {
      const to = settingsPath(o.hit.category, o.hit.sectionId, o.hit.fieldKey);
      remember({ kind: 'hit', key: o.key, label: o.label, to, subtitle: o.hit.path });
      void navigate(to);
    } else if (o.kind === 'command') {
      remember({ kind: 'command', key: o.command.id, label: o.label });
      o.command.run();
    } else if (o.kind === 'hit' && o.row.to) {
      remember({
        kind: 'hit',
        key: `h-${o.row.subtitle ?? ''}-${o.row.id}`,
        label: o.row.title,
        to: o.row.to,
        subtitle: o.row.subtitle,
      });
      void navigate(o.row.to);
    }
  };

  // Enter on what the list shows for the text as typed.
  const enter = () => {
    // "Neu eintragen" preselected because nothing was found: Enter names what it would create first.
    // Until the search is through, an entry of that name may still turn up: Enter waits for it.
    if (options[active]?.kind === 'capture' && active === 0 && armedFor !== listQuery) {
      if (hitsSettled) setArmedFor(listQuery);
    } else run(options[active]);
  };
  // An Enter pressed while the list still showed the text before the last keystroke runs once it has caught up
  // (it was dropped: typed and confirmed at once, nothing happened).
  useEffect(() => {
    if (enterFor === undefined || enterFor !== listQuery) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the held Enter runs once, after the list's commit
    setEnterFor(undefined);
    enter();
  });

  if (state.phase !== 'idle') {
    return (
      <div className={answerStyles.answer} aria-live="polite" data-testid="ai-answer">
        <Button variant="ghost" className={answerStyles.back} onClick={reset}>
          {t.ai.palette.back}
        </Button>
        <p className={answerStyles.question}>
          <Icon name="sparkles" size={16} />
          {state.question}
        </p>
        {state.phase === 'loading' ? (
          <p role="status">{t.ai.palette.thinking}</p>
        ) : (
          <AnswerView response={state.response} onDone={onDone} />
        )}
      </div>
    );
  }

  return (
    <>
      <input
        data-autofocus
        role="combobox"
        // Expanded only while there is a list to move through (no options = nothing expanded).
        aria-expanded={options.length > 0}
        aria-controls={options.length > 0 ? listId : undefined}
        aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
        aria-label={t.palette.placeholder}
        placeholder={writeMode ? t.ai.palette.writePlaceholder : t.palette.placeholder}
        className={styles.input}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setArmedFor(undefined);
          setEnterFor(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, options.length - 1));
            setArmedFor(undefined);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
            setArmedFor(undefined);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            // The list still shows the text before the last keystroke: Enter waits for it (the effect above).
            if (listQuery !== query) setEnterFor(query);
            else enter();
          }
        }}
      />
      <VoiceMic />
      {options.length === 0 ? (
        <p className={styles.empty}>{t.palette.empty}</p>
      ) : (
        <ul id={listId} role="listbox" className={styles.list}>
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={styles.option}
              // Only a pointer that moves picks: a list drawn under a resting pointer (a tap just
              // before) must not move the choice away from the first option.
              onMouseMove={() => {
                if (i !== active) setActive(i);
              }}
              onClick={() => run(o)}
            >
              <Icon name={o.icon} />
              {/* A hit from the vault names a document: the reading aid stays off for the whole row, as on the vault page. */}
              <ReadAidGate off={o.kind === 'hit' && isCredentialPath(o.row.to)}>
                <span className={styles.optionText}>
                  {o.kind === 'capture' && confirming && i === active
                    ? t.palette.captureConfirm(quoted(question))
                    : o.kind === 'ask' || o.kind === 'capture'
                      ? `${o.label}: ${quoted(question)}`
                      : o.label}
                  {o.kind === 'setting' ? (
                    <span className={styles.optionMeta}>{o.hit.path}</span>
                  ) : null}
                  {o.kind === 'hit' && o.row.subtitle ? (
                    <span className={styles.optionMeta}>{o.row.subtitle}</span>
                  ) : null}
                  {o.kind === 'hit' && o.row.meta ? (
                    // Same title, told apart by date or amount.
                    <span className={styles.optionMeta}>{o.row.meta}</span>
                  ) : null}
                  {o.recent ? <span className={styles.optionMeta}>{t.palette.recent}</span> : null}
                </span>
              </ReadAidGate>
              {o.kind === 'command' && o.command.shortcut ? (
                <Keys keys={o.command.shortcut} decorative />
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {/* Mounted before its message: the "press Enter again" question is read when it appears. */}
      <div role="status">
        {nothingFound || confirming ? (
          <p className={styles.empty}>
            {confirming ? t.palette.captureArmed(quoted(question)) : t.palette.nothingFound}
          </p>
        ) : null}
      </div>
      {aiOn && options[0]?.kind === 'capture' ? (
        <p className={styles.hint}>{t.palette.questionHint}</p>
      ) : null}
    </>
  );
}
