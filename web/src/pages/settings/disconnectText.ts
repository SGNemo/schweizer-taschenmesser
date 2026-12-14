import type { ConnectorDef } from '@/core/connectors/types';
import { tConnectors } from '@/strings.connectors';

/**
 * The disconnect dialog's promise (M7, launch review 2026-11): only a service with a revoke endpoint
 * gets "Der Zugriff wird beim Dienst widerrufen"; Spotify has none, so its text says where to remove
 * the app's access instead.
 */
export function disconnectText(def: Pick<ConnectorDef, 'oauth'>): string {
  return def.oauth?.revokeUrl ? tConnectors.disconnectBody : tConnectors.disconnectBodyNoRevoke;
}

/** The dialog's buttons: keep/delete imported events only for a connector that imports some. */
export function disconnectChoices(
  def: Pick<ConnectorDef, 'calendar'>,
): ('keep' | 'delete' | 'plain')[] {
  return def.calendar ? ['keep', 'delete'] : ['plain'];
}
