/** `_settings` id prefix of a device's module version row (`core/modules/deviceVersions.ts`). */
export const DEVICE_ROW_PREFIX = 'device.';

/**
 * A device's version row: history, not state of the person. `device.` is a reserved `_settings` scope prefix (no
 * settings scope may start with it): a replace restore merges these rows, the fresh-start check ignores them. Its own file
 * (not in `deviceVersions.ts` or `schema.ts`) so the start path and the service worker need no extra module.
 */
export const isDeviceVersionRow = (table: string, id: string): boolean =>
  table === '_settings' && id.startsWith(DEVICE_ROW_PREFIX);
