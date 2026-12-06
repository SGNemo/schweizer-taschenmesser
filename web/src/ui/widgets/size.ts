import { createContext, useContext } from 'react';

export type WidgetSizeName = 's' | 'm' | 'l';

/** Size the home grid gave the widget; widgets take no props, so the type components read it here. */
export const WidgetSizeContext = createContext<WidgetSizeName>('m');

export const useWidgetSize = (): WidgetSizeName => useContext(WidgetSizeContext);

/** Rows to show per size, e.g. `rowsFor('m', [3, 5, 8])` → 5. */
export const rowsFor = (size: WidgetSizeName, rows: readonly [number, number, number]): number =>
  size === 's' ? rows[0] : size === 'm' ? rows[1] : rows[2];

/**
 * Whether the card stands in the overview's "wide place" (pictures round 2, 0-common "Measures": size m or l, the page
 * container ≥ 44rem and the viewport ≥ 900 px). `Home` sets it per card before the first paint; outside the overview
 * (previews, tests) a card is in the wide place. Content and picture place switch on this one flag.
 */
export const WidePlaceContext = createContext<boolean>(true);

export const useWidePlace = (): boolean => useContext(WidePlaceContext);

/**
 * Keys of the overview cards the person hid („Ausblenden“), set by `Home`; empty outside the overview. A card that
 * holds another module's rows (the card „Heute“, QA round 7 H3) leaves them out when that module's own card is hidden.
 */
export const HiddenWidgetsContext = createContext<readonly string[]>([]);

export const useHiddenWidgets = (): readonly string[] => useContext(HiddenWidgetsContext);
