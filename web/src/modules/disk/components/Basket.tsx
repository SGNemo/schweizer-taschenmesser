import { formatBytes } from '@/core/i18n/format';
import { Button, Card, IconButton, Icon } from '@/ui';

import { useDiskStore } from '../store';
import styles from './Basket.module.css';
import { tDisk } from '@/strings.disk';

/** Entries collected for one shared, confirmed deletion. Nothing happens until "Alle löschen …". */
export function Basket({ onDeleteAll }: { onDeleteAll: (ids: number[]) => void }) {
  const basket = useDiskStore((s) => s.basket);
  const remove = useDiskStore((s) => s.removeFromBasket);
  const clear = useDiskStore((s) => s.clearBasket);
  if (basket.length === 0) return null;
  const total = basket.reduce((s, b) => s + b.bytes, 0);
  return (
    <Card title={tDisk.basket.title}>
      <div data-testid="basket">
        <ul className={styles.list}>
          {basket.map((b) => (
            <li key={b.id} className={styles.row}>
              <span className={styles.name}>{b.name}</span>
              <span className={styles.size}>{formatBytes(b.bytes)}</span>
              <IconButton label={tDisk.basket.remove(b.name)} onClick={() => remove(b.id)}>
                <Icon name="close" size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
        <p className={styles.total} data-testid="basket-total">
          {tDisk.basket.total(basket.length, formatBytes(total))}
        </p>
        <div className={styles.actions}>
          <Button onClick={clear}>{tDisk.basket.clear}</Button>
          <Button variant="danger" onClick={() => onDeleteAll(basket.map((b) => b.id))}>
            {tDisk.basket.deleteAll}
          </Button>
        </div>
      </div>
    </Card>
  );
}
