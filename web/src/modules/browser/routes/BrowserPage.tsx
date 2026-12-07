import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import { EmptyState, PageTitle } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import DesktopBrowser from './DesktopBrowser';
import ExternalBrowser from './ExternalBrowser';
import { tBrowser } from '@/strings.browser';

/**
 * The browser route: a thin switch, so only the page for this platform runs its hooks and queries
 * (the desktop page's store subscriptions and live queries never run on Android or the web).
 */
export default function BrowserPage() {
  const platform = getPlatform();
  if (platform.browser.supported) return <DesktopBrowser />;
  if (platform.customTabs.supported) return <ExternalBrowser />;
  return (
    <>
      <PageTitle title={t.browser.meta.name} />
      <EmptyState
        title={tBrowser.unsupported.title}
        testId="browser-empty"
        motif={<SignatureMark id="addressBar" size={64} />}
      >
        {tBrowser.unsupported.body}
      </EmptyState>
    </>
  );
}
