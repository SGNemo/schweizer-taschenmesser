import { categoryColor, type IconName } from '@/ui';
import { PLACE_CATEGORIES, type PlaceCategory, type RouteMode } from './schema';

export const CATEGORY_ICON: Record<PlaceCategory, IconName> = {
  home: 'home',
  work: 'wrench',
  shop: 'cart',
  health: 'activity',
  leisure: 'star',
  other: 'mapPin',
};

/** The hue of a category (a `var(--cat-n)`): the chip, the row's plate and the pin on the map share it (K1b). */
export const categoryHue = (c: PlaceCategory): string => categoryColor(PLACE_CATEGORIES.indexOf(c));

export const MODE_ICON: Record<RouteMode, IconName> = {
  walk: 'footprints',
  bike: 'bike',
  car: 'car',
  transit: 'train',
};
