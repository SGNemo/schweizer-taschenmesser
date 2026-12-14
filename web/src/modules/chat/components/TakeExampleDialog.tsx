import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useUiStore } from '@/stores/ui';
import { tChat } from '@/strings.chat';
import { Button, Dialog, SelectField, TextArea } from '@/ui';
import { addExample, lastProfileId, listProfiles } from '../profile';
import styles from '../chat.module.css';

/** As `profileExampleSchema`: question and answer up to 4000 characters each. */
const EXAMPLE_MAX = 4000;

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

  // A long chat answer comes in whole (`maxLength` only stops typing): name it, never cut it silently.
  const tooLong = q.trim().length > EXAMPLE_MAX || a.trim().length > EXAMPLE_MAX;

  async function take() {
    if (!target || tooLong) return;
    const result = await addExample(target, { question: q, answer: a }).catch(() => undefined);
    if (!result?.ok) {
      setError(result?.reason === 'full' ? x.full : result ? x.missing : tChat.errors.fallback);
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
            disabled={!target || !q.trim() || !a.trim() || tooLong}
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
          data-autofocus={profileId ? true : undefined}
          onChange={(e) => setQ(e.target.value)}
        />
        <TextArea
          label={tChat.playground.answer}
          hint={withData ? x.withData : undefined}
          value={a}
          rows={6}
          onChange={(e) => setA(e.target.value)}
        />
        {error || tooLong ? (
          <p role="alert" data-testid="take-example-error">
            {error ?? x.tooLong}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
