/**
 * Pure helpers for the chat's access UI (modules button, lookup cards, the preview before sending): labels built from
 * `tChat` at call time, and what a stored lookup shows. Never the raw failure line of a lookup (it is model-facing).
 */
import { tChat } from '@/strings.chat';
import type { Message, StoredLookup } from './schema';

/**
 * Modules „Alle“ leaves out until they are ticked one by one (concept `docs/features/ai-app-access.md` §1): the
 * documents (`vault`) and the people module.
 */
export const ALL_LEAVES_OUT: readonly string[] = ['vault', 'people'];

/** Tools whose results carry no user data (fixed help, a link, a module's schema). */
const NO_DATA_TOOLS: readonly string[] = ['app_help', 'open', 'describe_module'];

/** Whether a lookup's result is user data (anything but help, a link, a schema or a failure line). Pure. */
export const carriesData = (l: { tool: string; failed?: boolean }): boolean =>
  !l.failed && !NO_DATA_TOOLS.includes(l.tool);

/** The modules button's state inside its label („KI sieht: …“): „keine Daten“, one or two names, or „5 Module“. */
export function modulesState(names: readonly string[]): string {
  if (names.length === 0) return tChat.access.noData;
  if (names.length <= 2) return names.join(', ');
  return tChat.access.count(names.length);
}

/** At most three names, then „+ 2“. */
function shortList(names: readonly string[]): string {
  if (names.length <= 3) return names.join(', ');
  return `${names.slice(0, 3).join(', ')} ${tChat.access.moreNames(names.length - 3)}`;
}

/** The code in parentheses of a failed lookup's line („Nachschlagen nicht möglich (not-visible).“). */
export function failCode(text: string): string {
  return /\(([\w-]+)\)\.?\s*$/.exec(text)?.[1] ?? '';
}

/** One lookup as the card shows it. */
export interface LookupItem {
  heading: string;
  /** The result text (absent for a failure and a link). */
  text?: string;
  more?: number;
  /** In-app path of a link. */
  link?: string;
  /** The translated line of a failure. */
  failedLine?: string;
  /** Its module is no longer visible in the chat. */
  hidden?: boolean;
}

/** A stored lookup as a card item; `nameOf` turns a module id into its name, `visible` = the chat's visible ids now. */
export function lookupItem(
  l: StoredLookup,
  nameOf: (id: string) => string,
  visible?: readonly string[],
): LookupItem {
  // Without a module: a failure was not looked up at all; „Hilfe zur App“ only for app help that answered.
  const heading =
    l.modules.length > 0
      ? l.modules.map(nameOf).join(', ')
      : l.failed
        ? tChat.access.notLookedUp
        : l.tool === 'open' || l.link
          ? tChat.access.link
          : tChat.access.help;
  if (l.failed) return { heading, failedLine: tChat.access.lookupFailed(failCode(l.text)) };
  if (l.link) return { heading, link: l.link };
  const hidden = !!visible && l.modules.some((id) => !visible.includes(id));
  return {
    heading,
    text: l.text,
    ...(l.more ? { more: l.more } : {}),
    ...(hidden ? { hidden: true } : {}),
  };
}

/**
 * The card's summary: the distinct module names of the lookups; when none read a module „Hilfe zur App“ (app help
 * answered), „Link“ (a link), else „Nicht nachgeschlagen“.
 */
export function lookupSummary(
  lookups: readonly (Pick<StoredLookup, 'modules'> &
    Partial<Pick<StoredLookup, 'tool' | 'failed' | 'link'>>)[],
  nameOf: (id: string) => string,
): string {
  const ids = [...new Set(lookups.flatMap((l) => l.modules))];
  if (ids.length) return tChat.access.lookedUp(shortList(ids.map(nameOf)));
  const ok = lookups.filter((l) => !l.failed);
  if (ok.some((l) => l.tool === 'app_help')) return tChat.access.lookedUp(tChat.access.help);
  if (ok.some((l) => l.tool === 'open' || l.link)) return tChat.access.lookedUp(tChat.access.link);
  return tChat.access.notLookedUp;
}

/** The calm status lines under an answer's lookup card (one each, only when they apply). */
export function lookupStatus(
  message: Pick<Message, 'lookups' | 'stage' | 'providerLabel' | 'capped'>,
): string[] {
  const data = (message.lookups ?? []).filter(carriesData);
  const lines: string[] = [];
  if (data.some((l) => !l.sent)) lines.push(tChat.access.declined);
  if (data.some((l) => l.sent)) {
    lines.push(
      message.stage === 'local'
        ? tChat.access.stayed
        : tChat.access.sentTo(message.providerLabel || tChat.access.providerFallback),
    );
  }
  if (message.capped) lines.push(tChat.access.capped);
  return lines;
}
