import { addLinkIfAbsent } from '@/core/entitylinks';
import { bus } from '@/core/events';
import type { EventMap } from '@/core/events/events';
import { whenServicesSettled } from '@/core/modules/servicesReady';
import { addItem, clearItems, itemsOf, shoppingTargetId } from './repo';
import { parseEntry } from './logic';

/**
 * Adds a requested item to the shopping list (the first one in use) once: for an open item with the same name a
 * new amount is added to its quantity (`addItem` → `mergeQuantity`). With `ref` (the pantry entry that asked) the
 * open entry of that name gets a link back to it (`_links`, entry → asker), so the pantry can say „Auf der
 * Einkaufsliste“ and the entry leads back. A ref that cannot be linked is ignored.
 */
export async function addRequested(req: EventMap['shopping.requested']): Promise<void> {
  const text = [req.quantity?.trim(), req.name.trim()].filter(Boolean).join(' ');
  if (!text) return;
  const listId = await shoppingTargetId();
  await addItem(listId, text, 'shopping');
  if (!req.ref) return;
  const name = parseEntry(text).name.trim().toLowerCase();
  const entry = (await itemsOf(listId)).find(
    (i) => !i.done && i.name.trim().toLowerCase() === name,
  );
  if (!entry) return;
  await addLinkIfAbsent({
    from: { module: 'lists', id: entry.id },
    to: req.ref,
    rel: 'origin',
    label: req.name.trim(),
  }).catch(() => false);
}

/**
 * Bought goods go to the pantry (`pantry.restock`); only the entries the pantry acknowledged are cleared (removed,
 * recurring ones unticked). What was not acknowledged (pantry off, a failed write) stays on the list, ticked.
 */
export async function moveToPantry(
  bought: readonly { id: string; name: string; quantity?: string; recurring?: boolean }[],
): Promise<{ moved: number; kept: number }> {
  await whenServicesSettled();
  const stored: (typeof bought)[number][] = [];
  for (const i of bought) {
    let acked = false;
    await bus.emit('pantry.restock', {
      name: i.name,
      ...(i.quantity ? { quantity: i.quantity } : {}),
      ack: () => {
        acked = true;
      },
    });
    if (acked) stored.push(i);
  }
  await clearItems(stored);
  return { moved: stored.length, kept: bought.length - stored.length };
}

/** Runs while the lists module is enabled: reacts to `shopping.requested` (e.g. from the pantry). */
export default function start(): () => void {
  return bus.on('shopping.requested', (req) => addRequested(req));
}
