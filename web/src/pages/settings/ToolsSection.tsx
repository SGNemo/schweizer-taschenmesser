import { Link } from 'react-router';
import { getPlatform } from '@/core/platform';
import { useTools } from '@/core/tools/state';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { tSettings2 } from '@/strings.settings2';
import { SettingsGroup } from '@/ui';
import { SortableList } from '@/ui/SortableList';
import { applySnipHotkey, useSnipHotkey, writeSnipHotkey } from '@/tools/screenshot/hotkey';
import { ToolRow } from '../tools/ToolRow';
import { HotkeyField } from './QuickCaptureSection';
import styles from './settings.module.css';

/**
 * Which tools are on and their order: the same setters as the tools sheet (synced scope `tools`) and the same row
 * as on `/tools` (`ToolRow` over the shared `LibraryRow`, also Einstellungen → Module). The list is the toolbar's
 * order, so a row can be dragged; "Öffnen" and the two moves in the "⋯" menu show only for a tool that is on.
 */
export function ToolsSection() {
  const tools = useTools();
  const openTools = useUiStore((st) => st.openTools);
  const toast = useUiStore((st) => st.toast);
  const snipKey = useSnipHotkey();
  const o = tSettings2.use().modulePage;
  if (!tools) return null;
  const s = t.settings.tools;
  const lib = t.tools.library;
  const screenshotOn = tools.active.some((x) => x.id === 'screenshot');
  /** One place up or down in this list; the toast says the new place in the toolbar and offers the way back. */
  const move = async (id: string, name: string, dir: -1 | 1) => {
    const before = tools.all.map((x) => x.id);
    const order = [...before];
    const a = order.indexOf(id);
    const b = a + dir;
    if (a < 0 || b < 0 || b >= order.length) return;
    [order[a], order[b]] = [order[b]!, order[a]!];
    const on = new Set(tools.active.map((x) => x.id));
    const inBar = order.filter((x) => on.has(x));
    await tools.reorder(order);
    toast(lib.moved(name, inBar.indexOf(id) + 1, inBar.length), {
      label: t.ui.undo,
      run: () => void tools.reorder(before),
    });
  };
  return (
    <SettingsGroup id="tools" title={s.title} description={s.description}>
      <SortableList
        items={tools.all}
        getId={(tool) => tool.id}
        getLabel={(tool) => tool.name}
        onReorder={(order) => void tools.reorder(order)}
        renderItem={(tool, i, handle) => (
          <div id={`tools--${tool.id}`} className={styles.toolItem}>
            <ToolRow
              tool={tool}
              on={tools.active.some((a) => a.id === tool.id)}
              switchLabel={tool.name}
              onToggle={(on) => void tools.setEnabled(tool.id, on)}
              handle={handle}
              clamp
              pin={
                tools
                  ? {
                      pinned: tools.isPinned(tool.id),
                      run: () => {
                        const now = !tools.isPinned(tool.id);
                        void tools.setPinned(tool.id, now);
                        toast(now ? t.tools.pin.added(tool.name) : t.tools.pin.removed(tool.name));
                      },
                    }
                  : undefined
              }
              open={{ label: lib.open(tool.name), run: () => openTools(tool.id) }}
              move={{
                up:
                  i > 0
                    ? { label: s.moveUp(tool.name), run: () => move(tool.id, tool.name, -1) }
                    : undefined,
                down:
                  i < tools.all.length - 1
                    ? { label: s.moveDown(tool.name), run: () => move(tool.id, tool.name, 1) }
                    : undefined,
              }}
            />
          </div>
        )}
      />
      <Link to="/tools" className={styles.footLink} data-testid="tools-list-all">
        {o.allTools}
      </Link>
      {/* Windows app only, and only while the screenshot tool is on: its system-wide key (off by default). */}
      {getPlatform().snip && screenshotOn ? (
        <HotkeyField
          label={t.tools.screenshot.keyLabel}
          hint={t.tools.screenshot.keyHint}
          value={snipKey}
          apply={applySnipHotkey}
          save={writeSnipHotkey}
          testId="snip-hotkey-record"
          startKey="snip"
        />
      ) : null}
    </SettingsGroup>
  );
}
