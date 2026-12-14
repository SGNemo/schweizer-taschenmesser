import { Component, type ReactNode } from 'react';
import { t } from '@/strings';
import { isLoadError, PageLoadingCard } from './PageLoadingCard';

/**
 * A lazy part whose code did not arrive (a file of an older build that is gone after an update, or the network):
 * a calm card with „Neu laden“ in its place instead of the app's error screen. Offline the card says that it needs
 * the network once (PageLoadingCard). Every other error goes on to the next boundary, exactly as before.
 * pwa/UpdatePrompt offers the same reload as a toast (`vite:preloadError`); the card keeps the offer where the part
 * was meant to be.
 */
export class LoadErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  override state: { error: unknown } = { error: undefined };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (error === undefined) return this.props.children;
    if (!isLoadError(error)) throw error;
    // Not a live region: the toast (pwa/UpdatePrompt) already announces the same line.
    return <PageLoadingCard failed live={false} text={t.pwa.staleChunk} />;
  }
}
