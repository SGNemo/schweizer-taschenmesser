import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useModuleIdentity, type ModuleIdentityMark } from '@/core/modules/identityContext';
import { useBackClose } from '@/core/shell/useBackClose';
import { t } from '@/strings';
import { Button, IconButton } from './Button';
import { HuePlate } from './HuePlate';
import { Icon } from './icons';
import { SignatureMark } from './identity/SignatureMark';
import styles from './Dialog.module.css';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** `full` fills the screen (setup assistant). Everything else is a centred dialog that becomes a bottom sheet on phones. */
  variant?: 'center' | 'full';
  /** Desktop width: `default` 34 rem (forms), `roomy` 40 rem (quick capture), `wide` 56 rem (tools), `xl` 76 rem (rich overviews, e.g. the weather). */
  size?: 'default' | 'roomy' | 'wide' | 'xl';
  /** Shown in the header before the title (e.g. a back button). */
  headerStart?: ReactNode;
  /** Fields were filled: closing asks "Entwurf verwerfen?" first. */
  dirty?: boolean;
  /** Editors: the dialog notices typing itself; once something was typed, closing asks first (an empty one closes at once). */
  askAfterTyping?: boolean;
  /** The parent registers "Back" itself (setup assistant): the dialog adds no entry of its own. */
  backHandled?: boolean;
  /**
   * `dim` (default) lets the page show through; `opaque` covers it with the page background from the
   * moment it opens (the capture sheet: nothing of the pile beside it, the page stays mounted).
   */
  backdrop?: 'dim' | 'opaque';
  /**
   * The module identity of the head zone (S02): tint, icon plate and signature mark. Left out, a dialog rendered inside
   * a module page takes that module's identity (`ModuleIdentityContext`, provided by the module frame); `null` keeps it
   * neutral. Outside module pages (shell, overview, settings) a dialog stays neutral.
   */
  identity?: ModuleIdentityMark | null;
  /** Id of an element in the body that describes the dialog (`aria-describedby`). */
  describedBy?: string;
  /** On open the focus goes to the title instead of the first `data-autofocus` (a preview to read first). */
  focusTitle?: boolean;
}

/** Distance in px a sheet must be pulled down to close. */
const SWIPE_CLOSE_PX = 80;

/**
 * Modal built on the native <dialog>: focus trap, Esc handling and inert background for free.
 * Esc, backdrop, the close button and a swipe down on the sheet handle all go through one
 * `requestClose`, which asks before throwing away a `dirty` draft.
 */
/** Only text someone typed counts as a draft; a toggled checkbox or switch is saved as it is. */
function isTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement)
    return !['checkbox', 'radio', 'range', 'file', 'button', 'submit', 'reset', 'color'].includes(
      target.type,
    );
  return target instanceof HTMLElement && target.isContentEditable;
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  variant = 'center',
  size = 'default',
  headerStart,
  dirty: dirtyProp = false,
  askAfterTyping = false,
  backHandled = false,
  backdrop = 'dim',
  identity: identityProp,
  describedBy,
  focusTitle = false,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const pageIdentity = useModuleIdentity();
  const identity = identityProp === null ? undefined : (identityProp ?? pageIdentity);
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [confirming, setConfirming] = useState(false);
  // A closed dialog never reopens on the "discard?" question (adjusting state during render).
  const [wasOpen, setWasOpen] = useState(open);
  const [typed, setTyped] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setConfirming(false);
      setTyped(false);
    }
  }
  const dirty = dirtyProp || (askAfterTyping && typed);
  const [dragY, setDragY] = useState(0);
  const dragFrom = useRef<number | null>(null);
  // The "discard?" question hides the body: focus would fall to <body>. Remember where it was,
  // move it onto "keep editing", and give it back when the question goes away (WCAG 2.4.3).
  const focusBeforeConfirm = useRef<HTMLElement | null>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const askDiscard = () => {
    const active = document.activeElement;
    focusBeforeConfirm.current =
      active instanceof HTMLElement && ref.current?.contains(active) ? active : null;
    setConfirming(true);
  };
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirming) keepRef.current?.focus();
    else if (wasConfirming.current && open) {
      const back = focusBeforeConfirm.current;
      if (back?.isConnected) back.focus();
      else if (focusTitle) titleRef.current?.focus();
      else ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
      focusBeforeConfirm.current = null;
    }
    wasConfirming.current = confirming;
  }, [confirming, open, focusTitle]);

  // A layout effect: closing must happen before the passive effects of the same commit, or a page
  // that renders at once behind the closing modal (code already loaded) is still inert when it
  // focuses its field (`?new=1` from Quick-Add).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
      // React's autoFocus runs before the dialog is open, so focus explicitly afterwards.
      if (focusTitle) titleRef.current?.focus();
      else el.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [open, focusTitle]);

  // Esc, the backdrop, the X and the swipe all come here. At the "discard?" question they mean
  // "keep editing", like a second Back: only the explicit "Verwerfen" button throws a draft away.
  const requestClose = () => {
    if (confirming) setConfirming(false);
    else if (dirty) askDiscard();
    else onClose();
  };

  // "Back" (Android gesture, browser button) closes the dialog first; with a draft it asks, and
  // a second "Back" at the question means "keep editing".
  useBackClose(open && !backHandled, () => {
    if (confirming) {
      setConfirming(false);
      return 'keep';
    }
    if (dirty) {
      askDiscard();
      return 'keep';
    }
    onClose();
  });

  const onHandleDown = (e: React.PointerEvent) => {
    dragFrom.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHandleMove = (e: React.PointerEvent) => {
    if (dragFrom.current === null) return;
    setDragY(Math.max(0, e.clientY - dragFrom.current));
  };
  const onHandleUp = () => {
    if (dragFrom.current === null) return;
    const pulled = dragY;
    dragFrom.current = null;
    setDragY(0);
    if (pulled >= SWIPE_CLOSE_PX) requestClose();
  };

  return (
    <dialog
      ref={ref}
      className={[
        styles.dialog,
        size === 'wide' ? styles.wide : '',
        size === 'roomy' ? styles.roomy : '',
        size === 'xl' ? styles.xl : '',
        variant === 'full' ? styles.full : '',
        backdrop === 'opaque' ? styles.opaque : '',
      ].join(' ')}
      data-hue={identity?.hue}
      style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onCancel={(e) => {
        // React bubbles `cancel` through the component tree: a dialog opened inside this one (the
        // capture sheet's booking sheet) must not close this one too.
        if (e.target !== ref.current) return;
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        // Click on the backdrop (the dialog element itself) closes.
        if (e.target === ref.current) requestClose();
      }}
    >
      {open ? (
        <div
          className={styles.inner}
          onInput={
            askAfterTyping
              ? (e) => {
                  if (isTyping(e.target)) setTyped(true);
                }
              : undefined
          }
        >
          <div
            className={styles.headZone}
            data-tinted={identity ? 'true' : undefined}
            data-testid="dialog-head"
          >
            {variant === 'full' ? null : (
              <div
                className={styles.handle}
                role="presentation"
                title={t.ui.grabHandle}
                onPointerDown={onHandleDown}
                onPointerMove={onHandleMove}
                onPointerUp={onHandleUp}
                onPointerCancel={onHandleUp}
              />
            )}
            <div className={styles.head}>
              {headerStart}
              {identity ? <HuePlate hue={identity.hue} icon={identity.icon} size="sm" /> : null}
              <h2
                ref={titleRef}
                id={titleId}
                className={styles.title}
                tabIndex={focusTitle ? -1 : undefined}
              >
                {title}
                {identity && identity.signature !== 'none' ? (
                  <span className={styles.mark} aria-hidden="true">
                    <SignatureMark id={identity.signature} size={20} />
                  </span>
                ) : null}
              </h2>
              <IconButton label={t.actions.close} onClick={requestClose}>
                <Icon name="close" />
              </IconButton>
            </div>
          </div>
          {/* Stays mounted while the question is shown, so a "keep editing" loses nothing. */}
          <div hidden={confirming} className={styles.body}>
            {children}
          </div>
          {footer && !confirming ? <div className={styles.footer}>{footer}</div> : null}
          {confirming ? (
            <div className={styles.confirm} role="alertdialog" aria-labelledby={`${titleId}-q`}>
              <h3 id={`${titleId}-q`} className={styles.confirmTitle}>
                {t.ui.discardTitle}
              </h3>
              <p className={styles.confirmHint}>{t.ui.discardHint}</p>
              <div className={styles.footer}>
                <Button ref={keepRef} variant="ghost" onClick={() => setConfirming(false)}>
                  {t.ui.keepEditing}
                </Button>
                <Button variant="danger" onClick={onClose}>
                  {t.ui.discard}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
