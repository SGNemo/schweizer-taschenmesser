import type { ReactNode } from 'react';
import { CardSign } from '@/ui/scene/CardSign';
import type { PictureKind } from '@/ui/scene/gate';

/**
 * The card head's mark (N05) or, for a card of kind `sign`, the module's 32 px sign in its place (living scenes,
 * CONCEPT-KIT §4); the sign falls back to the mark while it loads or has nothing to draw.
 */
export function headMark(kind: PictureKind, widgetKey: string, mark: ReactNode): ReactNode {
  return kind === 'sign' ? <CardSign widgetKey={widgetKey} fallback={mark} /> : mark;
}
