import { HeroFigure, HeroSlot } from '@/ui/identity';
import { stateGroup, statusOf, type StateGroup } from '../logic';
import type { Stored } from '@/core/db/types';
import type { VaultDocument } from '../schema';
import { tVault } from '@/strings.vault';

/**
 * Head of the documents (Identity 4.0): the count with one context line that names what needs a look. What needs
 * a look is this line; the page's tabs are its two views. Counts only; no title, file or date reaches the head.
 */
export function VaultHead({ docs, day }: { docs: Stored<VaultDocument>[]; day: string }) {
  if (docs.length === 0) return null;
  const groups = docs.map((d) => stateGroup(statusOf(d, day)));
  const count = (g: StateGroup) => groups.filter((x) => x === g).length;
  return (
    <HeroSlot area="figure">
      <HeroFigure
        label={tVault.figureLabel}
        value={String(docs.length)}
        unit={tVault.figureUnit(docs.length)}
        detail={tVault.figureDetail(count('expired'), count('due')) || tVault.widgetEmpty}
        testId="vault-total"
      />
    </HeroSlot>
  );
}
