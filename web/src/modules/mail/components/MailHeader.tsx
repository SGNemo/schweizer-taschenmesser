import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import { tMail } from '@/strings.mail';
import { Icon, PageAction, PageHeader } from '@/ui';
import { InboxHead } from './InboxHead';

/** The page head: the unread line, „Neue Mail“ where the account can write, and the settings in ⋯. */
export function MailHeader({
  unread,
  onCompose,
  onSettings,
  besideContent,
}: {
  unread: number | undefined;
  /** Only where the account can write. */
  onCompose?: () => void;
  onSettings: () => void;
  /** Phone: the list's first row leaves room for the "⋯" (`.besideMenu`). */
  besideContent: boolean;
}) {
  return (
    <>
      <InboxHead unread={unread} />
      <PageHeader title={t.mail.meta.name} besideContent={besideContent}>
        {onCompose ? (
          <PageAction short={tMail.write.short} plusName={tMail.write.newMail} onClick={onCompose}>
            <Icon name="plus" size={18} />
            {tMail.write.newMail}
          </PageAction>
        ) : null}
        {/* In the head's ⋯ (QA 7 HD3), so the panel (it alone clears the mail cache) opens in every state of the page:
            no account, loading, an open mail in a narrow window. Named in words: the gear beside it is the module's. */}
        <StartDataMenu
          moduleId="mail"
          items={[{ id: 'settings', label: t.mail.page.settings, onSelect: onSettings }]}
        />
      </PageHeader>
    </>
  );
}
