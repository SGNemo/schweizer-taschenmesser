import { useEffect, useState } from 'react';
import { now } from '@/core/time/now';
import { Button, Icon } from '@/ui';
import { HeroSlot, Signature } from '@/ui/identity';
import { getPlatform } from '@/core/platform';
import { useBridgeConfig } from '@/core/vaultbridge/config';
import { getAutoLockDeadline } from '../autolock';
import { lockVault } from '../vault';
import styles from './AccountsHead.module.css';
import { tAccounts } from '@/strings.accounts';

/** Whole minutes (rounded up) until the idle lock fires; undefined when it is not armed. */
function useMinutesToLock(): number | undefined {
  const [min, setMin] = useState<number>();
  useEffect(() => {
    const read = () => {
      const at = getAutoLockDeadline();
      setMin(at === undefined ? undefined : Math.max(0, Math.ceil((at - now()) / 60_000)));
    };
    const first = setTimeout(read, 0);
    // Every few seconds is enough: the page never counts down second by second.
    const timer = setInterval(read, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return min;
}

/**
 * The browser extension is a channel into the open vault: while it is connected, the page says so beside the state.
 * Mounted only while the vault is open, so a locked page reads nothing about the bridge.
 */
function BridgeLine() {
  const bridge = useBridgeConfig();
  if (!getPlatform().vaultBridge.supported || bridge?.enabled !== true) return null;
  return (
    <p className={styles.sub} data-testid="bridge-state">
      {tAccounts.head.bridgeOn}
    </p>
  );
}

/**
 * Head of the open vault (`tresor`, identity v3.1): the door from the signature library at slot size S, the state
 * beside it in the same slot as plain text (one line on the phone too), when the idle lock fires and the button that
 * locks at once. Shows nothing about the content. While locked the door stands in the lock screen's column instead
 * (`LockedDoor`, QA 8 T4-O17).
 */
export function AccountsHead() {
  const min = useMinutesToLock();
  return (
    <HeroSlot area="signature">
      <Signature id="vaultDoor" size="S" />
      {/* Each line is its own paragraph: a screen reader reads three sentences, not one. */}
      <div className={styles.text} data-testid="vault-door" data-state="open">
        <p className={styles.state}>{tAccounts.head.unlocked}</p>
        {min !== undefined ? <p className={styles.sub}>{tAccounts.head.autoLock(min)}</p> : null}
        <BridgeLine />
      </div>
      {/* Locking is one click from anywhere on the page, beside the state it changes: never inside a menu. */}
      <Button size="sm" onClick={lockVault}>
        <Icon name="lock" size={16} />
        {tAccounts.lock.lockNow}
      </Button>
    </HeroSlot>
  );
}

/**
 * The door of the locked vault: the plate and the mono state, centred above the unlock form on one axis with it
 * (QA 8 T4-O17). Only the state, never anything about the content; it comes before the field for keyboard and reader.
 */
export function LockedDoor() {
  return (
    <div className={styles.locked}>
      <Signature id="vaultDoor" size="S" />
      <div className={styles.text} data-testid="vault-door" data-state="shut">
        <p className={styles.state}>{tAccounts.head.locked}</p>
      </div>
    </div>
  );
}
