import { StatusLineLink } from '@/core/status/StatusLineLink';
import { tSettingsV3 } from '@/strings.settingsV3';
import { Card } from '@/ui';
import { STATUS_LOOK } from './categoryLook';
import { SettingsTitle } from './components/SettingsTitle';
import { useSettingsStatus } from './useSettingsStatus';
import styles from './StatusHead.module.css';

/**
 * Head of `/settings` (variant "Status"): the title row every settings page has (U41: same edge, same height), then
 * the six states that matter most as lines in the page's first card, each a jump into its category. Every line says
 * what the state means; the accent marks "needs a look".
 */
export function StatusHead({ title }: { title: string }) {
  const v3 = tSettingsV3.use();
  const tiles = useSettingsStatus();
  return (
    <>
      <SettingsTitle
        {...STATUS_LOOK}
        icon="settings"
        eyebrow={v3.statusEyebrow}
        title={title}
        testId="settings-head"
      />
      <Card className={styles.card} aria-label={v3.statusLabel}>
        {/* Empty until the states are known: the lines come together, never six that turn into three. */}
        <ul className={styles.tiles} data-testid="settings-status" aria-busy={!tiles}>
          {(tiles ?? []).map((tile) => (
            <li key={tile.id}>
              <StatusLineLink line={tile} hideGenericOnPhone />
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
