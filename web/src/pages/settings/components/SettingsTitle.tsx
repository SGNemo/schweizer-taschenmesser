import { useContext, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { AreaId, ModuleHue } from '@/core/modules/types';
import { tSettingsV3 } from '@/strings.settingsV3';
import { HuePlate, Icon, type IconName } from '@/ui';
import { SettingsSearchSlot } from '../searchSlot';
import styles from './SettingsTitle.module.css';

export interface SettingsTitleProps {
  hue: ModuleHue;
  /** Kept as a hook (`data-area`); the title line draws no pattern. */
  area: AreaId;
  icon: IconName;
  /** Small caps line above the title ("Einstellungen", "Einstellungen · Module"). */
  eyebrow: ReactNode;
  title: string;
  /** Anchor id of the heading (deep links to a module's settings). */
  titleId?: string;
  /** One calm line under the title. */
  description?: string;
  /** A text link at the end of the line under the title (it fits the line; a button belongs under the head). */
  actions?: ReactNode;
  /** Phone: the way back takes the plate's place beside the title (44 px), so the page needs no back row of its own. */
  back?: { to: string; label: string };
  /** The description explains what the page's switches do: it stands whole under the head (the page's first
   *  paragraph) instead of on the head's one line. */
  wholeDescription?: boolean;
  testId?: string;
}

/**
 * The head of a settings tab and of a module's settings (Identity 4.0, rule 2): one title line on the page – the
 * plate in the hue, the eyebrow, one h1 in the size of every module head, one line below it. No card, no tint, no
 * pattern; the hue lives in the plate alone. The start page keeps its status head (`StatusHead`).
 */
export function SettingsTitle({
  hue,
  area,
  icon,
  eyebrow,
  title,
  titleId,
  description,
  actions,
  back,
  wholeDescription,
  testId,
}: SettingsTitleProps) {
  // The button shows a chevron only: its name says that it leads back, and where to ("Zurück: Einstellungen").
  const backTo = tSettingsV3.use().backTo;
  // Phone: the search icon at the end of the title line (empty on the desktop).
  const search = useContext(SettingsSearchSlot);
  const line = wholeDescription ? undefined : description;
  return (
    <>
      <header
        className={styles.head}
        data-hue={hue}
        data-area={area}
        data-size="title"
        data-testid={testId}
      >
        <div className={styles.row}>
          {back ? (
            <Link to={back.to} className={styles.back} aria-label={backTo(back.label)}>
              <Icon name="chevronLeft" />
            </Link>
          ) : (
            <HuePlate hue={hue} icon={icon} />
          )}
          <div className={styles.block}>
            <p className={styles.eyebrow}>{eyebrow}</p>
            <h1 id={titleId} className={styles.title}>
              {title}
            </h1>
          </div>
          {search ? <div className={styles.tool}>{search}</div> : null}
        </div>
        {line || actions ? (
          <div className={styles.below}>
            {line ? (
              <p className={styles.description} title={line}>
                {line}
              </p>
            ) : null}
            {actions ? <div className={styles.actions}>{actions}</div> : null}
          </div>
        ) : null}
      </header>
      {wholeDescription && description ? <p className={styles.intro}>{description}</p> : null}
    </>
  );
}
