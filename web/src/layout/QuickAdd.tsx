import { useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router';
import { useAiOn } from '@/core/ai/switch';
import { useAiWriteSettings } from '@/core/ai/write/settings';
import { useWriteLabel } from '@/core/shell/writeAvailable';
import { CaptureForm } from '@/quickCapture/ui/CaptureForm';
import { announceSaved } from '@/quickCapture/ui/announceSaved';
import { readCaptureDraft } from '@/quickCapture/ui/draft';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Button, Dialog, Icon } from '@/ui';
import { useQuickAddActions } from './useNavItems';
import styles from './SheetList.module.css';

export function QuickAdd() {
  const open = useUiStore((s) => s.quickAddOpen);
  const setOpen = useUiStore((s) => s.setQuickAddOpen);
  const startType = useUiStore((s) => s.quickAddType);
  const actions = useQuickAddActions();
  const navigate = useNavigate();
  const openWritePalette = useUiStore((s) => s.openWritePalette);
  const [write] = useAiWriteSettings();
  const aiOn = useAiOn();
  const writeLabel = useWriteLabel();
  // Reading drops a draft older than 30 minutes, so an old one never stays on the device (C04).
  useEffect(() => void readCaptureDraft(), []);

  const onSaved: Parameters<typeof CaptureForm>[0]['onSaved'] = (saved) => {
    setOpen(false);
    void announceSaved(saved, undefined, (to) => void navigate(to));
  };

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title={t.quickAdd.title}
      size="roomy"
      askAfterTyping
      backdrop="opaque"
    >
      {open ? (
        <CaptureForm
          keepDraft
          // A draft kept from before is read by the parser, not forced into this page's type.
          initialType={readCaptureDraft() ? undefined : startType}
          onSaved={onSaved}
          onCancel={() => setOpen(false)}
          onOpenFull={(path) => {
            setOpen(false);
            void navigate(path);
          }}
          // The other ways in come before "Abbrechen · Speichern", so the actions are the sheet's foot (design check K4).
          beforeActions={
            <>
              {aiOn && write?.enabled ? (
                // Free text for any module; on the phone the keyboard's own dictation works in the field.
                <Button
                  variant="ghost"
                  className={styles.write}
                  data-testid="quick-add-ai"
                  onClick={() => {
                    setOpen(false);
                    openWritePalette();
                  }}
                >
                  <Icon name={writeLabel.ai ? 'sparkles' : 'plus'} size={16} /> {writeLabel.label}
                </Button>
              ) : null}
              {actions.length === 0 ? (
                <p>{t.quickAdd.empty}</p>
              ) : (
                <details className={styles.others}>
                  <summary>{t.quickAdd.others}</summary>
                  <ul className={styles.list}>
                    {actions.map((a) => (
                      <li key={`${a.icon}-${a.id}`}>
                        <NavLink to={a.to} className={styles.link} onClick={() => setOpen(false)}>
                          <Icon name={a.icon} />
                          {a.label}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          }
        />
      ) : null}
    </Dialog>
  );
}
