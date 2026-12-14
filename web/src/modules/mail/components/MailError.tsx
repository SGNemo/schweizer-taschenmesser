import { Link } from 'react-router';
import type { MailErrorCode } from '@/core/mail/types';
import { settingsPath } from '@/core/settings/registry/paths';
import styles from './mail.module.css';
import { tMail } from '@/strings.mail';

/** A calm, specific message for a failed call, with the way out (Settings → Verbindungen). */
export function MailError({ code }: { code: MailErrorCode }) {
  const text = tMail.errors[code] ?? tMail.errors.generic;
  return (
    <div className={styles.notice} role="alert">
      <span>{text}</span>
      {code === 'expired' || code === 'denied' ? (
        <Link to={settingsPath('verbindungen', 'connectors')}>{tMail.errors.action}</Link>
      ) : null}
    </div>
  );
}
