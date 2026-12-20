import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { tChat } from '@/strings.chat';
import { Button, Dialog, Icon } from '@/ui';
import styles from '../chat.module.css';
import { modulesState } from '../lookupView';
import type { Thread } from '../schema';
import { ModulePicker, useVisibleModules } from './ModulePicker';

/**
 * The button under the message field whose label is the chat's state („Keine Daten“, „Aufgaben, Kalender“,
 * „5 Module“); it opens „Was die KI in diesem Chat sieht“. `local`: the chat answers on this device (a profile too).
 */
export function ModulesButton({
  thread,
  local,
  providerName,
  disabled,
}: {
  thread: Stored<Thread>;
  local: boolean;
  /** The chat's provider (router chats); absent = „deinen Anbieter“. */
  providerName?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const state = modulesState(useVisibleModules(thread).map((m) => m.name));
  return (
    <div className={styles.modulesRow}>
      <Button
        variant="ghost"
        className={styles.modulesButton}
        aria-label={tChat.access.buttonLabel(state)}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => setOpen(true)}
        data-testid="chat-modules-button"
      >
        <Icon name="grid" size={16} />
        <span>{state}</span>
      </Button>
      {open ? (
        <Dialog
          open
          onClose={() => setOpen(false)}
          title={tChat.access.title}
          footer={
            <Button variant="primary" data-autofocus onClick={() => setOpen(false)}>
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
      ) : null}
    </div>
  );
}
