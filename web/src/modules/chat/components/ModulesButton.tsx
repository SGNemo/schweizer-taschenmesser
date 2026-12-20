import type { Stored } from '@/core/db/types';
import { tChat } from '@/strings.chat';
import { Button, Dialog, Icon } from '@/ui';
import styles from '../chat.module.css';
import { modulesState } from '../lookupView';
import type { Thread } from '../schema';
import { ModulePicker, useVisibleModules } from './ModulePicker';

/**
 * The outlined button under the message field whose label says what the AI sees („KI sieht: keine Daten“, „KI sieht:
 * Kalender, ToDos“, „KI sieht: 5 Module“); the visible label is also its accessible name. It opens `ModulesDialog`,
 * which the caller renders outside the composer form (Enter in the dialog never sends the message).
 */
export function ModulesButton({
  thread,
  disabled,
  onOpen,
}: {
  thread: Stored<Thread>;
  disabled?: boolean;
  onOpen: () => void;
}) {
  const label = tChat.access.buttonLabel(
    modulesState(useVisibleModules(thread).map((m) => m.name)),
  );
  return (
    <div className={styles.modulesRow}>
      <Button
        className={styles.modulesButton}
        aria-label={label}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={onOpen}
        data-testid="chat-modules-button"
      >
        <Icon name="grid" size={16} />
        <span>{label}</span>
      </Button>
    </div>
  );
}

/** „Was die KI in diesem Chat sieht“. `local`: the chat answers on this device (a profile too). */
export function ModulesDialog({
  thread,
  local,
  providerName,
  onClose,
}: {
  thread: Stored<Thread>;
  local: boolean;
  /** The chat's provider (router chats); absent = „deinen Anbieter“. */
  providerName?: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onClose={onClose}
      title={tChat.access.title}
      footer={
        <Button variant="primary" data-autofocus onClick={onClose}>
          {tChat.access.done}
        </Button>
      }
    >
      <div data-testid="chat-modules-dialog">
        <ModulePicker
          thread={thread}
          line={
            local
              ? tChat.access.local
              : tChat.access.router(providerName || tChat.access.providerFallback)
          }
        />
      </div>
    </Dialog>
  );
}
