import type { SetupStepProps } from '@/core/setup/types';
import { PicturesChoice } from '@/pages/settings/PicturesChoice';

/**
 * "Aussehen" (living scenes, package 0): the three "Bilder" choices as large cards with their preview. The current
 * value is preselected (`playful` on a fresh installation) and a choice applies at once (device-local `tm-pictures`),
 * so "Weiter" writes nothing itself and the step counts as done once it was shown (`settledByContinue`). Progress
 * keeps the step id only.
 */
export default function LookStep(_props: SetupStepProps) {
  return <PicturesChoice variant="cards" name="setup-pictures" />;
}
