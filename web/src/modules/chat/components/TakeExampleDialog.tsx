import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useUiStore } from '@/stores/ui';
import { tChat } from '@/strings.chat';
import { Button, Dialog, SelectField, TextArea } from '@/ui';
import { addExample, lastProfileId, listProfiles } from '../profile';
import styles from '../chat.module.css';

/**
 * „Als Beispiel übernehmen“ from a chat answer: the pair opens for editing before it is stored. Target = the chat's
 * profile; otherwise a choice with the last used profile preselected. Undo in the toast.
 */
export function TakeExampleDialog({
  question,
  answer,
  withData,
  profileId,
  onClose,
}: {
  question: string;
  answer: string;
  /** The question carried attached module data: the example keeps the answer's text as it is. */
  withData: boolean;
  /** The chat's profile (fixed target). */
  profileId?: string;
  onClose: () => void;
}) {
  const x = tChat.takeExample;
  const toast = useUiStore((s) => s.toast);
  const profiles = useLiveQuery(() => listProfiles(), []);
  const [q, setQ] = useState(question);
  const [a, setA] = useState(answer);
  const [chosen, setChosen] = useState<string | undefined>(profileId);
  const [error, setError] = useState<string>();
  const last = lastProfileId();
  const target =
    chosen ?? (profiles?.some((p) => p.id === last) ? last : profiles?.[0]?.id) ?? undefined;
  const fixed = profileId ? profiles?.find((p) => p.id === profileId) : undefined;
  const name = profiles?.find((p) => p.id === target)?.name ?? '';

  async function take() {
    if (!target) return;
    const result = await addExample(target, { question: q, answer: a });
    if (!result.ok) {
      setError(result.reason === 'full' ? x.full : x.missing);
      return;
    }
    onClose();
    toast(x.done(name), { label: tChat.playground.undo, run: () => void result.undo() }, 'check');
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={x.title}
      dirty={q !== question || a !== answer}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tChat.playground.cancel}
          </Button>
          <Button
            variant="primary"
            disabled={!target || !q.trim() || !a.trim()}
            onClick={() => void take()}
            data-testid="take-example-confirm"
          >
            {x.confirm}
          </Button>
        </>
      }
    >
      <div className={styles.editor} data-testid="take-example">
        {profileId ? (
          <p>{fixed ? x.into(fixed.name) : null}</p>
        ) : (
          <SelectField
            label={x.profile}
            value={target ?? ''}
            data-autofocus
            onChange={(e) => {
              setChosen(e.target.value);
              setError(undefined);
            }}
          >
            {profiles?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectField>
        )}
        <TextArea
          label={tChat.playground.question}
          value={q}
          rows={2}
          maxLength={4000}
          data-autofocus={profileId ? true : undefined}
          onChange={(e) => setQ(e.target.value)}
        />
        <TextArea
          label={tChat.playground.answer}
          hint={withData ? x.withData : undefined}
          value={a}
          rows={6}
          maxLength={4000}
          onChange={(e) => setA(e.target.value)}
        />
        {error ? (
          <p role="alert" data-testid="take-example-error">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
