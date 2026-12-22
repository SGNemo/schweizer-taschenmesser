/**
 * The page's one field with its own reading: first in the column on the desktop, in the plus's sheet on the phone
 * (QA 7 P6). It follows the typed line by itself, so a letter draws the field and not the page.
 */
import { type ComponentProps, type FormEvent, useMemo } from 'react';
import { useStore } from 'zustand';
import { Capture } from '../../components/Capture';
import type { FieldKind } from '../../fieldKind';
import type { FieldLineStore } from './fieldLine';

export function PlannerField({
  line,
  kindOf,
  onSubmit,
  onAsTask,
  ...rest
}: {
  line: FieldLineStore;
  /** The sure reading of a line (package 3), `undefined` when it has none. */
  kindOf: (text: string) => FieldKind | undefined;
  /** Enter: with the kind the line under the field shows. */
  onSubmit: (e: FormEvent, kind: FieldKind | undefined) => void;
  /** K3: the shown line is a plain ToDo. */
  onAsTask: (text: string) => void;
} & Omit<ComponentProps<typeof Capture>, 'value' | 'preview' | 'onSubmit' | 'onAsTask'>) {
  const { text, plainFor } = useStore(line);
  const kind = useMemo(
    () => (text === plainFor ? undefined : kindOf(text)),
    [text, plainFor, kindOf],
  );
  return (
    <Capture
      {...rest}
      value={text}
      preview={kind}
      onSubmit={(e) => onSubmit(e, kind)}
      onAsTask={() => onAsTask(text)}
    />
  );
}
