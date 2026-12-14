import { hasStartData } from '@/core/dataapi/onboarding';
import { hasSettingFields } from '@/core/settings/fields';
import type { ModuleManifest } from '@/core/modules/types';

/**
 * True when a widget of the module draws a picture the kit owns (not the weather's own scene), or the module has a
 * panorama-only picture (`scene`, living scenes 3b) – either way its "Bild zeigen" switch is needed.
 */
export const hasKitPicture = (m: ModuleManifest): boolean =>
  !!m.scene || m.widgets.some((w) => w.picture && !w.picture.own);

/**
 * Modules that have a settings page of their own: fields, start data or a kit picture (its switch "Bild zeigen"), in
 * the "Module" category (the vault sits under Sicherheit).
 */
export const hasModulePage = (m: ModuleManifest): boolean =>
  (m.settings.category ?? 'module') === 'module' &&
  (hasSettingFields(m) || hasKitPicture(m) || hasStartData(m));
