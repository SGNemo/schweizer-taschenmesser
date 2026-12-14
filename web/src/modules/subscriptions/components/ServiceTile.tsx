import type { ModuleHue } from '@/core/modules/types';
import { t } from '@/strings';
import { LeadPlate, type IconName } from '@/ui';
import type { SubscriptionCategory } from '../schema';

/**
 * The kind of service as a plate (CONCEPT ui-ideas-2026-12 A1, P4): each category has its own hue and icon, so the
 * same kind looks the same in every row. A colour only ever stands with its icon (and the plate's name for a screen
 * reader). No logos of third parties.
 */
export const CATEGORY_LOOK: Readonly<
  Record<SubscriptionCategory, { icon: IconName; hue: ModuleHue }>
> = {
  streaming: { icon: 'play', hue: 'orchid' },
  music: { icon: 'music', hue: 'violet' },
  software: { icon: 'monitor', hue: 'indigo' },
  cloud: { icon: 'cloud', hue: 'sky' },
  news: { icon: 'text', hue: 'cobalt' },
  mobility: { icon: 'train', hue: 'teal' },
  sport: { icon: 'dumbbell', hue: 'lime' },
  insurance: { icon: 'umbrella', hue: 'moss' },
  telecom: { icon: 'wifi', hue: 'ocean' },
  other: { icon: 'repeat', hue: 'slate' },
};

/**
 * A subscription's lead plate: with a category its icon in the category's hue, named for a screen reader (the row
 * shows the category nowhere else); without one the service's initials on the grey plate, decoration only (the name
 * stands beside it).
 */
export function ServiceTile({
  name,
  category,
  named = true,
}: {
  name: string;
  category?: SubscriptionCategory | undefined;
  /** False when the row already says the category as a word („Bilder: Aufgeräumt“): no second announcement. */
  named?: boolean;
}) {
  if (!category) return <LeadPlate name={name} hue="slate" />;
  const look = CATEGORY_LOOK[category];
  return (
    <LeadPlate
      icon={look.icon}
      hue={look.hue}
      label={named ? t.subscriptions.ext.category[category] : undefined}
    />
  );
}
