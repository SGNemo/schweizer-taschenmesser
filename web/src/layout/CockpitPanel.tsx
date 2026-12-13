import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useBackClose } from '@/core/shell/useBackClose';
import { availableManifests } from '@/core/modules/available';
import { tCockpit } from '@/strings.cockpit';
import { Icon, IconButton } from '@/ui';
import { COCKPIT_HOME } from './useCockpit';
import styles from './CockpitPanel.module.css';

/** The module whose route is open, for the panel's name. */
function moduleTitle(pathname: string): string | undefined {
  return availableManifests().find(
    (m) => pathname === `/${m.id}` || pathname.startsWith(`/${m.id}/`),
  )?.name;
}

/** Left alone when the panel makes the page behind it inert: sheets, toasts and announcements. */
const KEEP_LIVE = 'dialog, [aria-live], [role="status"], [role="alert"], [role="log"]';

/**
 * Makes everything beside `el` inert, walking up to <body>: the dimmed overview, the top bar and
 * the cockpit bar. Native dialogs and live regions stay as they are (sheets float above the panel,
 * toasts and announcements only speak): a branch that holds one is walked into instead of being
 * made inert whole. Returns the undo.
 */
function inertAround(el: HTMLElement): () => void {
  const touched: HTMLElement[] = [];
  const inertBranch = (branch: Element) => {
    if (!(branch instanceof HTMLElement) || branch.hasAttribute('inert')) return;
    if (branch.matches('script, style, template') || branch.matches(KEEP_LIVE)) return;
    if (branch.querySelector(KEEP_LIVE)) {
      for (const child of Array.from<Element>(branch.children)) inertBranch(child);
      return;
    }
    branch.setAttribute('inert', '');
    touched.push(branch);
  };
  for (
    let node: HTMLElement | null = el;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    for (const sib of Array.from<Element>(parent.children)) if (sib !== node) inertBranch(sib);
  }
  return () => {
    for (const branch of touched) branch.removeAttribute('inert');
  };
}

function tabbables(root: HTMLElement): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]',
    ),
  ).filter(
    (n) => !n.closest('[hidden], [inert], dialog:not([open])') && n.getClientRects().length > 0,
  );
}

/**
 * Any route other than the overview, shown on top of the cockpit instead of replacing it. The
 * router stays the single source of truth: a widget link, a deep link or quick capture lands here,
 * closing is `navigate('/')`. Esc (useCockpit) and the Android back gesture close it too.
 * It is modal like a dialog (WCAG 2.4.3, 4.1.2): `role="dialog"` with `aria-modal`, the page
 * behind is inert, Tab stays inside, and closing gives the focus back to what opened it.
 */
export function CockpitPanel({ open, children }: { open: boolean; children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const ref = useRef<HTMLElement>(null);
  const tx = tCockpit.use();
  const close = () => void navigate(COCKPIT_HOME);
  useBackClose(open, close);
  // Before paint: the opener is still the focused element, and the page goes inert at once.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    const active = document.activeElement;
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    const undo = inertAround(el);
    return () => {
      undo();
      if (opener?.isConnected && !opener.closest('[inert]')) opener.focus({ preventScroll: true });
    };
  }, [open]);
  useEffect(() => {
    if (open) ref.current?.focus({ preventScroll: true });
  }, [open, pathname]);
  if (!open) return null;
  const title = moduleTitle(pathname);
  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const el = ref.current;
    // A sheet opened from the page traps its own focus.
    if (e.key !== 'Tab' || !el || (e.target as Element).closest('dialog')) return;
    const list = tabbables(el);
    if (list.length === 0) return;
    const first = list[0]!;
    const last = list[list.length - 1]!;
    if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  return (
    <div className={styles.backdrop} data-testid="cockpit-panel">
      <section
        ref={ref}
        tabIndex={-1}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-label={title ? tx.panel(title) : tx.panelClose}
        onKeyDown={onKeyDown}
      >
        <div className={styles.head}>
          <IconButton label={tx.panelClose} onClick={close} data-testid="cockpit-panel-close">
            <Icon name="chevronLeft" />
          </IconButton>
          {title ? <span className={styles.title}>{title}</span> : null}
        </div>
        <div className={styles.body}>{children}</div>
      </section>
    </div>
  );
}
