import { deleteWithUndo } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { Button, Icon, IconButton, ItemList, ItemRow } from '@/ui';
import { hostOf } from '../lib/urlPolicy';
import { blockruleRepo } from '../repo';
import type { BlockRule } from '../schema';
import type { Stored } from '@/core/db/types';
import { useBrowserTabs } from '../tabsStore';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

const NO_HOSTS: string[] = [];

/**
 * The ad/tracker blocker panel: the blocked count and the third-party hosts of the active tab are
 * selected here, so `blocked`/`seen` events re-render only this panel (while it is shown).
 */
export function BlockerPanel({
  tabId,
  opened,
  current,
  blockerOn,
  rules,
}: {
  tabId: number | null;
  opened: boolean;
  current: string;
  blockerOn: boolean;
  rules: Stored<BlockRule>[] | undefined;
}) {
  const blocked = useBrowserTabs((s) => s.tabs.find((x) => x.id === tabId)?.blocked ?? 0);
  const allHosts = useBrowserTabs((s) => s.tabs.find((x) => x.id === tabId)?.hosts ?? NO_HOSTS);
  const pausedHosts = useBrowserTabs((s) => s.pausedHosts);
  const site = hostOf(current);
  const hosts = allHosts.filter((h) => h !== site);
  const toast = useUiStore.getState().toast;

  async function blockHost(host: string) {
    await blockruleRepo.create({ kind: 'domain', value: host });
    toast(tBrowser.blocker.ruleAdded);
  }

  return (
    <div className={styles.panel}>
      <h2>{tBrowser.blocker.title}</h2>
      <p className={styles.muted}>{tBrowser.blocker.intro}</p>
      {!blockerOn ? <p>{tBrowser.blocker.off}</p> : null}
      {opened ? (
        <>
          <p>{tBrowser.blocker.blockedCount(blocked)}</p>
          {site ? (
            <div className={styles.actions}>
              <Button onClick={() => useBrowserTabs.getState().togglePause(site)}>
                {pausedHosts.includes(site)
                  ? tBrowser.blocker.resumeSite
                  : tBrowser.blocker.pauseSite}
              </Button>
            </div>
          ) : null}
          <h3>{tBrowser.blocker.thirdParties}</h3>
          {hosts.length === 0 ? <p className={styles.muted}>{tBrowser.blocker.none}</p> : null}
          <ItemList label={tBrowser.blocker.thirdParties}>
            {hosts.map((h) => (
              <ItemRow
                key={h}
                title={h}
                end={<Button onClick={() => void blockHost(h)}>{tBrowser.blocker.block}</Button>}
              />
            ))}
          </ItemList>
        </>
      ) : null}
      <h3>{tBrowser.blocker.rules}</h3>
      {rules && rules.length === 0 ? (
        <p className={styles.muted}>{tBrowser.blocker.noRules}</p>
      ) : null}
      <ItemList label={tBrowser.blocker.rules}>
        {(rules ?? []).map((r) => (
          <ItemRow
            key={r.id}
            title={r.value}
            actions={
              <IconButton
                label={tBrowser.blocker.removeRule}
                onClick={() => void deleteWithUndo(() => blockruleRepo.remove(r.id))}
              >
                <Icon name="trash" />
              </IconButton>
            }
          />
        ))}
      </ItemList>
    </div>
  );
}
