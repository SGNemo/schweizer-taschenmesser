import { useState, type ReactNode } from 'react';
import type { IconName } from '@/ui/icons';
import type { ModuleHue } from '@/core/modules/types';
import { HuePlate, RowMenu, Switch, type RowMenuItem } from '@/ui';
import styles from './LibraryRow.module.css';

/** The row's switch: all of it, or none of it (a module of the desktop app on the web has no switch). */
type RowSwitch =
  | {
      on: boolean;
      /** Accessible name of the switch (the visible name stands beside it). */
      switchLabel: string;
      onToggle: (on: boolean) => void;
      disabled?: boolean;
      /** Tone of the switch; the switch's own default (the accent) when left out. */
      switchTone?: 'accent' | 'neutral';
    }
  | {
      /** No switch: the row counts as off (no `action`, no `handle`). */
      on?: undefined;
      switchLabel?: undefined;
      onToggle?: undefined;
      disabled?: undefined;
      switchTone?: undefined;
    };

export type LibraryRowProps = RowSwitch & {
  /** Id of the row's node (the tool row returns the focus to its menu button through it). */
  id?: string;
  hue: ModuleHue;
  icon: IconName;
  name: string;
  description: string;
  /** A quiet note after the description ("Braucht Internet", "2 geändert"); only the exception is said. */
  note?: string;
  /** Badges beside the name ("In Arbeit"). */
  badges?: ReactNode;
  /** A link shown always, on or off, before `action` (the library's "Details": read about a module before it is on). */
  link?: ReactNode;
  /** What only a thing that is on can do ("Öffnen", "Einstellungen"): shown only while it is on. */
  action?: ReactNode;
  /** The "⋯" menu; no menu without entries. */
  menuItems?: RowMenuItem[];
  menuLabel?: string;
  /** A drag handle (`SortableList`), before the plate; shown only while on, its place stays. */
  handle?: ReactNode;
  /** Size of the plate: the tool page and the module library show it large. */
  plate?: 'md' | 'lg';
  /** Clamp the description to two lines (the Einstellungen lists, the module library); the note stays visible. */
  clamp?: boolean;
};

/**
 * One tool or module as a row (Identity 4.0): plate in its hue, name, one line of description, the switch on the
 * right. The same row on `/tools`, in Einstellungen → Werkzeugkasten, in Einstellungen → Module and in the module
 * library. What only a thing that is on can do shows only then, so a row that is off carries one control, not four;
 * a `link` (the library's "Details") shows in either state. Without `onToggle` the row has no switch.
 */
export function LibraryRow({
  id,
  hue,
  icon,
  name,
  description,
  note,
  badges,
  on = false,
  switchLabel,
  onToggle,
  disabled,
  switchTone,
  link,
  action,
  menuItems = [],
  menuLabel,
  handle,
  plate = 'md',
  clamp = false,
}: LibraryRowProps) {
  const [menu, setMenu] = useState(false);
  return (
    <div className={styles.row} id={id}>
      {/* The grip only for a row that is on; its place stays, so the plates of a list stand in one line. */}
      {handle ? <span className={styles.handle}>{on ? handle : null}</span> : null}
      <HuePlate hue={hue} icon={icon} size={plate} />
      <div className={styles.text}>
        <span className={styles.name}>
          <span data-card-name>{name}</span>
          {badges}
        </span>
        <span className={styles.description}>
          {clamp ? <span className={styles.clamped}>{description}</span> : description}
          {note ? (
            clamp ? (
              <span className={`${styles.note} ${styles.noteOwnLine}`}>{note}</span>
            ) : (
              <span className={styles.note}> · {note}</span>
            )
          ) : null}
        </span>
      </div>
      {link || (on && action) || menuItems.length > 0 || onToggle ? (
        <div className={styles.actions}>
          {link}
          {on ? action : null}
          {menuItems.length > 0 ? (
            <RowMenu
              label={menuLabel ?? name}
              items={menuItems}
              open={menu}
              onOpenChange={setMenu}
            />
          ) : null}
          {onToggle ? (
            <Switch
              label={switchLabel ?? name}
              labelHidden
              checked={on}
              disabled={disabled}
              onChange={onToggle}
              tone={switchTone}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
