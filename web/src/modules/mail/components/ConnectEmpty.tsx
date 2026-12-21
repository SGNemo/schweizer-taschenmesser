import { Link } from 'react-router';
import { settingsPath } from '@/core/settings/registry/paths';
import { tMail } from '@/strings.mail';
import { EmptyState } from '@/ui';
import { SignatureMark } from '@/ui/identity';

/** No mailbox connected: say so and lead to the connections. */
export function ConnectEmpty() {
  return (
    <EmptyState
      title={tMail.connect.title}
      testId="mail-empty"
      motif={<SignatureMark id="stamp" size={64} />}
    >
      <p>{tMail.connect.body}</p>
      <Link to={settingsPath('verbindungen', 'connectors')}>{tMail.connect.action}</Link>
    </EmptyState>
  );
}
