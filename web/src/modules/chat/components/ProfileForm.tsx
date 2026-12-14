import { useLoadedAiSchemas } from '@/core/ai/loadSchemas';
import { useLiveQuery } from 'dexie-react-hooks';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { useLocalModel } from '@/core/ai/local/state';
import { loadModuleStates } from '@/core/modules/activation';
import { activeManifests } from '@/core/modules/contributions';
import { formatNumber } from '@/core/i18n/format';
import { tChat } from '@/strings.chat';
import {
  AdvancedFields,
  Button,
  Checkbox,
  Form,
  FormActions,
  Progress,
  Segmented,
  SelectField,
  TextArea,
  TextField,
} from '@/ui';
import { contextModules } from '../context';
import {
  PROFILE_PARAMS,
  fitProfile,
  profileOfDraft,
  type ProfileDraft,
  type ProfileParam,
} from '../profile';
import { PROFILE_BUDGET, PROFILE_MAX_EXAMPLES, PROFILE_PRESETS } from '../schema';
import styles from './ProfileForm.module.css';

export interface ProfileFormErrors {
  name?: string;
  /** The own number out of range (named on its field). */
  param?: ProfileParam;
  /** Pairs with a question or an answer missing (numbers from 1). */
  incomplete?: number[];
}

/**
 * „Einstellen“: name, base model, instruction, examples with the budget, answer style; own numbers and the module data
 * preset under „Erweitert“. One primary action: „Speichern“; „Im Chat verwenden“ only for a saved, unchanged profile.
 */
export function ProfileForm({
  draft,
  set,
  errors,
  dirty,
  saved,
  onSave,
  onUseInChat,
}: {
  draft: ProfileDraft;
  set: <K extends keyof ProfileDraft>(field: K, value: ProfileDraft[K]) => void;
  errors: ProfileFormErrors;
  dirty: boolean;
  /** The profile is stored (it has an id). */
  saved: boolean;
  onSave: () => Promise<void>;
  onUseInChat: () => void;
}) {
  useLoadedAiSchemas(true); // lazy assistant schemas (core/ai/scope.ts): load now, re-render once they arrived
  const p = tChat.playground;
  const status = useLocalModel((s) => s.status);
  const states = useLiveQuery(() => loadModuleStates(), []);
  const modules = states ? contextModules(activeManifests(states)) : [];
  // Only filled pairs are sent: the budget and the marks count those, as saving and the try-out do.
  const filled = draft.examples.map((e) => !!e.question.trim() && !!e.answer.trim());
  const fit = fitProfile(profileOfDraft(draft));
  const notSent = filled.filter(Boolean).length - fit.sent;
  const rank = filled.map((f, i) => (f ? filled.slice(0, i).filter(Boolean).length : -1));
  const installed = (file: string) => status?.models.some((m) => m.file === file) ?? false;
  const hasOwn =
    PROFILE_PARAMS.some((k) => draft.params[k].trim() !== '') || draft.contextModules.length > 0;

  const setExample = (i: number, field: 'question' | 'answer', value: string) =>
    set(
      'examples',
      draft.examples.map((e, j) => (j === i ? { ...e, [field]: value } : e)),
    );

  return (
    <Form onSubmit={onSave}>
      <TextField
        label={p.name}
        hint={p.nameHint}
        error={errors.name}
        value={draft.name}
        maxLength={80}
        required
        data-testid="profile-name"
        onChange={(e) => set('name', e.target.value)}
      />
      <SelectField
        label={p.baseModel}
        value={draft.baseModel}
        data-testid="profile-base"
        onChange={(e) => set('baseModel', e.target.value)}
      >
        {LOCAL_MODELS.map((m) => (
          <option key={m.id} value={m.id}>
            {installed(m.file) ? m.label : p.notDownloaded(m.label)}
          </option>
        ))}
      </SelectField>
      <TextArea
        label={p.instructions}
        hint={p.instructionsHint}
        value={draft.instructions}
        maxLength={PROFILE_BUDGET}
        rows={4}
        data-testid="profile-instructions"
        onChange={(e) => set('instructions', e.target.value)}
      />

      <fieldset className={styles.group}>
        <legend className={styles.legend}>{p.examples}</legend>
        <p className={styles.hint}>{p.examplesHint}</p>
        {draft.examples.map((e, i) => {
          const n = i + 1;
          const incomplete = errors.incomplete?.includes(n);
          return (
            <fieldset key={i} className={styles.example} data-testid="profile-example">
              <legend className={styles.exampleHead}>{p.example(n)}</legend>
              <TextArea
                label={p.question}
                value={e.question}
                rows={2}
                maxLength={4000}
                onChange={(ev) => setExample(i, 'question', ev.target.value)}
              />
              <TextArea
                label={p.answer}
                value={e.answer}
                rows={3}
                maxLength={4000}
                onChange={(ev) => setExample(i, 'answer', ev.target.value)}
              />
              {incomplete ? (
                <p className={styles.error} role="alert">
                  {p.exampleIncomplete}
                </p>
              ) : null}
              {rank[i]! >= fit.sent ? (
                <p className={styles.notSent} data-testid="profile-example-not-sent">
                  {p.notSent}
                </p>
              ) : null}
              <div>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={p.removeExample(n)}
                  onClick={() =>
                    set(
                      'examples',
                      draft.examples.filter((_, j) => j !== i),
                    )
                  }
                >
                  {p.remove}
                </Button>
              </div>
            </fieldset>
          );
        })}
        {draft.examples.length < PROFILE_MAX_EXAMPLES ? (
          <div>
            <Button
              data-testid="profile-add-example"
              onClick={() => set('examples', [...draft.examples, { question: '', answer: '' }])}
            >
              {p.addExample}
            </Button>
          </div>
        ) : (
          <p className={styles.hint}>{p.examplesFull}</p>
        )}
      </fieldset>

      <div className={styles.budget} data-testid="profile-budget">
        <Progress
          value={Math.min(fit.used, PROFILE_BUDGET)}
          max={PROFILE_BUDGET}
          label={p.budget}
          valueText={p.budgetUsed(formatNumber(fit.used), formatNumber(PROFILE_BUDGET))}
        />
        <p className={styles.hint}>
          {p.budgetUsed(formatNumber(fit.used), formatNumber(PROFILE_BUDGET))}
        </p>
        {notSent > 0 ? (
          <p className={styles.hint} data-testid="profile-budget-over">
            {p.budgetOver(notSent)}
          </p>
        ) : null}
      </div>

      <div className={styles.group}>
        <Segmented
          label={p.style}
          value={draft.preset}
          options={PROFILE_PRESETS.map((id) => ({
            value: id,
            label: p.presets[id] ?? id,
            testId: `profile-preset-${id}`,
          }))}
          onChange={(v) => set('preset', v)}
        />
        <p className={styles.hint} data-testid="profile-preset-hint">
          {p.presetHints[draft.preset]}
        </p>
      </div>

      <AdvancedFields moduleId="chat" hasData={hasOwn} summary={p.paramsSummary}>
        {draft.preset === 'exact' ? <p className={styles.hint}>{p.paramsIgnored}</p> : null}
        {PROFILE_PARAMS.map((key) => (
          <TextField
            key={key}
            label={p.params[key] ?? key}
            hint={`${p.paramRanges[key]} ${p.paramEmpty}`}
            error={errors.param === key ? p.paramError(p.params[key] ?? key) : undefined}
            inputMode="decimal"
            value={draft.params[key]}
            data-testid={`profile-param-${key}`}
            onChange={(e) => set('params', { ...draft.params, [key]: e.target.value })}
          />
        ))}
        {modules.length ? (
          <fieldset className={styles.group}>
            <legend className={styles.legend}>{p.data}</legend>
            <p className={styles.hint}>{p.dataHint}</p>
            {modules.map((m) => (
              <Checkbox
                key={m.id}
                label={m.name}
                checked={draft.contextModules.includes(m.id)}
                onChange={(e) =>
                  set(
                    'contextModules',
                    e.target.checked
                      ? [...draft.contextModules.filter((id) => id !== m.id), m.id]
                      : draft.contextModules.filter((id) => id !== m.id),
                  )
                }
              />
            ))}
          </fieldset>
        ) : null}
      </AdvancedFields>

      <FormActions
        start={
          dirty && saved ? (
            <span className={styles.hint} data-testid="profile-unsaved">
              {p.unsaved}
            </span>
          ) : undefined
        }
      >
        {saved && !dirty ? (
          <Button onClick={onUseInChat} data-testid="profile-use">
            {p.useInChat}
          </Button>
        ) : null}
        <Button type="submit" variant="primary" data-testid="profile-save">
          {p.save}
        </Button>
      </FormActions>
    </Form>
  );
}
