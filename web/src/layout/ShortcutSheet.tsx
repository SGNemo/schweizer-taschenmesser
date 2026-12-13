import { isReadAidKeys, readAidKeyActive } from '@/core/keyboard/shortcuts';
import { actionLabel, shortcutActions } from '@/core/keyboard/labels';
import { chordLetterOf, resolveKeys } from '@/core/keyboard/map';
import { useShortcutPrefs } from '@/core/keyboard/prefs';
import { useModuleStates } from '@/core/modules/activation';
import { activeManifests } from '@/core/modules/contributions';
import type { ModuleManifest } from '@/core/modules/types';
import { useSettings } from '@/core/settings/settings';
import { useTools } from '@/core/tools/state';
import { keyCaps } from '@/core/voice/keys';
import { useVoicePrefs } from '@/core/voice/settings';
import { voiceSupport } from '@/core/voice/support';
import { t } from '@/strings';
import { tKeys } from '@/strings.keys';
import { tCockpit } from '@/strings.cockpit';
import { useUiStore } from '@/stores/ui';
import { Dialog } from '@/ui';
import styles from './ShortcutSheet.module.css';

interface Item {
  id: string;
  keys: readonly string[];
  text: string;
}

function Rows({ items }: { items: readonly Item[] }) {
  return (
    <dl className={styles.list}>
      {items.map((item) => (
        <div key={item.id} className={styles.row}>
          <dt className={styles.keys}>
            {item.keys.map((k) => (
              <kbd key={k} className={styles.kbd}>
                {k}
              </kbd>
            ))}
          </dt>
          <dd className={styles.text}>{item.text}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The voice key belongs among the F-keys when it is one: it sorts in by number; any other key
 * (a letter, a chord) stays at the end of the group.
 */
export function orderFKeys(fkeys: readonly Item[], speak: readonly Item[]): Item[] {
  const rank = (i: Item) =>
    /^F\d+$/.test(i.keys[0]!) ? parseInt(i.keys[0]!.slice(1), 10) : Infinity;
  return [...fkeys, ...speak].sort((a, b) => rank(a) - rank(b));
}

/** Active modules that list keys of their own pages, in manifest order. */
export function shortcutModules(manifests: readonly ModuleManifest[]): ModuleManifest[] {
  return manifests.filter((m) => m.contributions?.shortcuts);
}

/** One module's group; hidden while the module's own switch (`shortcuts.setting`) is off. */
function ModuleKeys({ manifest }: { manifest: ModuleManifest }) {
  const def = manifest.contributions!.shortcuts!;
  const [prefs] = useSettings(
    `module.${manifest.id}`,
    manifest.settings.schema,
    manifest.settings.defaults,
  );
  if (def.setting && (prefs as Record<string, unknown> | undefined)?.[def.setting] === false)
    return null;
  const items = def
    .items()
    .map((i) => ({ id: `${manifest.id}:${i.id}`, keys: i.keys, text: i.text }));
  if (items.length === 0) return null;
  return (
    <>
      <h3 className={styles.group}>{def.title}</h3>
      <Rows items={items} />
    </>
  );
}

/** `?` – everything a key reaches: the fixed keys, the `T` chords, the F-keys (as set), the voice key and the keys of active modules' pages. */
export function ShortcutSheet() {
  const open = useUiStore((s) => s.shortcutsOpen);
  const setOpen = useUiStore((s) => s.setShortcutsOpen);
  const prefs = useShortcutPrefs();
  const voice = useVoicePrefs();
  const tools = useTools();
  const modules = shortcutModules(activeManifests(useModuleStates()));
  const tx = tKeys.get();

  // Alt+L does not exist on Apple keyboards (Option+L types „@“): its row goes with it.
  const fixed = t.shortcuts.items
    .filter((i) => readAidKeyActive() || !isReadAidKeys(i.keys))
    .map((i) => ({ id: i.text, keys: i.keys, text: i.text }));
  const resolved = resolveKeys(prefs, voice.key);
  const fkeys: Item[] = shortcutActions()
    .filter((a) => resolved[a])
    .map((a) => ({ id: a, keys: [resolved[a]], text: actionLabel(a) }))
    .sort((a, b) => parseInt(a.keys[0]!.slice(1), 10) - parseInt(b.keys[0]!.slice(1), 10));
  const chords: Item[] = (tools?.active ?? []).flatMap((tool) => {
    const letter = chordLetterOf(tool.id);
    return letter
      ? [{ id: tool.id, keys: ['T', tx.then(letter.toUpperCase())], text: tool.name }]
      : [];
  });
  const speak: Item[] =
    voice.enabled && voice.key && voiceSupport().ok
      ? [{ id: 'voice', keys: keyCaps(voice.key), text: t.voice.shortcutText }]
      : [];
  const fgroup = orderFKeys(fkeys, speak);

  return (
    <Dialog open={open} onClose={() => setOpen(false)} title={t.shortcuts.title}>
      <p className={styles.hint}>{t.shortcuts.hint}</p>
      <Rows items={fixed} />
      {chords.length > 0 ? (
        <>
          <h3 className={styles.group}>{tx.sheetChords}</h3>
          <Rows items={chords} />
        </>
      ) : null}
      {fkeys.length > 0 || speak.length > 0 ? (
        <>
          <h3 className={styles.group}>{tx.sheetFkeys}</h3>
          <Rows items={fgroup} />
          <p className={styles.hint}>{tCockpit.get().shortcutEsc}</p>
        </>
      ) : null}
      {modules.map((m) => (
        <ModuleKeys key={m.id} manifest={m} />
      ))}
    </Dialog>
  );
}
