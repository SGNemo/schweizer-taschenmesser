import { Button, Icon, ItemRow, LeadPlate } from '@/ui';
import type { CatalogEntry } from '../catalog';
import { feedKey, hostOf } from '../logic';
import { tFeeds } from '@/strings.feeds';

/** One source of the starter catalogue: letter plate, name, site (and region), and "Hinzufügen" – or "Abonniert" once it is in the list. */
export function CatalogRow({
  entry,
  subscribed,
  onAdd,
  onPreview,
}: {
  entry: CatalogEntry;
  subscribed: ReadonlySet<string>;
  onAdd: (entry: CatalogEntry) => void;
  /** A tap on the name shows the newest articles (network, on that click only). */
  onPreview?: (entry: CatalogEntry) => void;
}) {
  const s = tFeeds.catalog;
  const has = subscribed.has(feedKey(entry.url));
  return (
    <ItemRow
      title={entry.title}
      // The letter plate the feed's tile will carry once it is subscribed (F1).
      lead={<LeadPlate name={entry.title} />}
      onOpen={onPreview ? () => onPreview(entry) : undefined}
      // The site only when the name does not already say it ("tagesschau.de").
      meta={[hostOf(entry.site) === entry.title ? '' : hostOf(entry.site), entry.region]
        .filter(Boolean)
        .join(' · ')}
      end={
        has ? (
          <span data-testid={`feeds-catalog-added-${entry.id}`}>
            <Icon name="check" size={16} /> {s.added}
          </span>
        ) : (
          <Button
            aria-label={s.addNamed(entry.title)}
            data-testid={`feeds-catalog-add-${entry.id}`}
            onClick={() => onAdd(entry)}
          >
            {s.add}
          </Button>
        )
      }
    />
  );
}
