import { hasStartData } from '@/core/dataapi/onboarding';
import type { ModuleManifest } from '@/core/modules/types';

/** True when a widget of the module draws a picture the kit owns (not the weather's own scene). */
export const hasKitPicture = (m: ModuleManifest): boolean =>
  m.widgets.some((w) => w.picture && !w.picture.own);

/**
 * Modules that have a settings page of their own: fields, start data or a kit picture (its switch "Bild zeigen"), in
 * the "Module" category (the vault sits under Sicherheit).
 */
export const hasModulePage = (m: ModuleManifest): boolean =>
  (m.settings.category ?? 'module') === 'module' &&
  (m.settings.fields.length > 0 || hasKitPicture(m) || hasStartData(m));
