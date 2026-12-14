import { useState } from 'react';
import { MAIL_LINK_TYPES, type MailLinkType } from '@/core/mail/prefill';
import { useModuleStates } from '@/core/modules/activation';
import { availableTypes } from '@/quickCapture/targets';
import { t } from '@/strings';
import { RowMenu } from '@/ui';
import styles from './mail.module.css';
import { tMail } from '@/strings.mail';

/** The "Aus dieser Mail anlegen" menu: only destinations whose module is on. Two clicks from the mail. */
export function LinkMenu({ onPick }: { onPick: (type: MailLinkType) => void }) {
  const [open, setOpen] = useState(false);
  const states = useModuleStates();
  const available = availableTypes(states);
  const types = MAIL_LINK_TYPES.filter((type) => available.includes(type));

  if (!states) return null;
  if (types.length === 0) return <p className={styles.hint}>{tMail.link.noModules}</p>;
  // The menu opens towards the start of the line, so the trigger sits at its end, next to what it does.
  return (
    <div className={styles.linkRow}>
      <span className={styles.meta}>{tMail.link.menu}</span>
      <RowMenu
        label={tMail.link.menu}
        open={open}
        onOpenChange={setOpen}
        items={types.map((type) => ({
          id: type,
          label: t.quickCapture.type[type],
          onSelect: () => onPick(type),
        }))}
      />
    </div>
  );
}
