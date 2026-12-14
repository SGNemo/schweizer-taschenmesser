import { useState } from 'react';
import { Link } from 'react-router';
import { findModel, findModelByFile, LOCAL_MODELS } from '@/core/ai/local/catalogue';
import {
  defaultOwnLabel,
  isOwnFile,
  isReady,
  ownModels,
  type LocalChatModel,
} from '@/core/ai/local/own';
import { useLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { supportsEffort } from '@/core/ai/providers/claude';
import { EFFORTS, type Effort } from '@/core/ai/providers/types';
import { costTier, defaultEffort, type CostTier } from '@/core/ai/usage';
import { numberFormat } from '@/core/i18n/format';
import { t } from '@/strings';
import { tAi } from '@/strings.ai';
import { tChat } from '@/strings.chat';
import { Dialog, Icon } from '@/ui';
import styles from '../chat.module.css';
import { threadRepo } from '../repo';
import type { Profile, Thread } from '../schema';
import { effortTier, priceOfModel, type ThreadSetup } from './useThreadSetup';

/** The tier's word: the colour of a badge never stands alone. */
export const tierWord = (tier: CostTier): string => tChat.setup.tier[tier];

/** The small mark in front of a very expensive setup: the colour step is said by a shape too. */
function TierMark({ tier }: { tier: CostTier }) {
  return tier === 'top' ? <Icon name="alert" size={14} /> : null;
}

/**
 * Row 2 of the chat's head: what the next answer runs with. Local: the built-in model of this chat,
 * a choice among the installed ones. Providers: the
 * model with its cost class and (Claude) the effort; both open a small choice that applies to the
 * next answer. Colour = cost class, always with its word.
 */
export function SetupBadges({
  thread,
  threadId,
  setup,
  modelOpen,
  onModelOpen,
  onOtherModel,
  onPicked,
  profile,
}: {
  thread: Pick<Thread, 'engine' | 'model' | 'effort' | 'localModel' | 'profileId'>;
  /** The chat's profile, when it is on this device. */
  profile?: Pick<Profile, 'name' | 'baseModel'>;
  threadId: string;
  setup: ThreadSetup;
  /** The model choice is open (also opened by the saving tip „Günstiger antworten“). */
  modelOpen: boolean;
  onModelOpen: (open: boolean) => void;
  /** „Anderes Modell eingeben …“: the chat settings with the free model field. */
  onOtherModel: () => void;
  /** A model or effort was picked. */
  onPicked?: () => void;
}) {
  const [effortOpen, setEffortOpen] = useState(false);

  const [localOpen, setLocalOpen] = useState(false);
  const status = useLocalModel((st) => st.status);
  const prefs = useLocalPrefs();

  if (thread.profileId) {
    // Locked to the profile's base model: no choice here (a new chat leaves the profile).
    const base = profile ? (findModel(profile.baseModel)?.label ?? profile.baseModel) : undefined;
    return (
      <div className={styles.setupRow}>
        <span className={styles.setupBadge} data-testid="chat-profile-badge">
          <span className={styles.setupText}>
            {profile && base ? tChat.profile.badge(profile.name, base) : tChat.stageLocal}
          </span>
        </span>
      </div>
    );
  }
  if (thread.engine === 'local') {
    // Installed catalogue models, then own GGUF files that have a template (chat only).
    const installed: LocalChatModel[] = [
      ...LOCAL_MODELS.filter((m) => status?.models.some((x) => x.file === m.file)),
      ...ownModels(status, prefs).filter(isReady),
    ];
    const chosen = thread.localModel;
    const ownHere = chosen ? installed.find((m) => m.id === chosen) : undefined;
    const missingLabel =
      chosen && !ownHere
        ? (findModel(chosen)?.label ?? (isOwnFile(chosen) ? defaultOwnLabel(chosen) : undefined))
        : undefined;
    // The model that answers: the chat's own where it is installed, else the device's chosen one.
    const answering: LocalChatModel | undefined = ownHere ?? findModelByFile(prefs.file);
    return (
      <div className={styles.setupRow}>
        <button
          type="button"
          className={styles.setupBadge}
          data-tier="low"
          data-testid="chat-model-badge"
          aria-haspopup="dialog"
          aria-label={`${tAi.models.chatSwitch.label}: ${answering?.label ?? tChat.stageLocal}`}
          onClick={() => setLocalOpen(true)}
        >
          <span className={styles.setupText}>{answering?.label ?? tChat.stageLocal}</span>
          <Icon name="chevronDown" size={14} />
        </button>
        {localOpen ? (
          <Dialog open onClose={() => setLocalOpen(false)} title={tAi.models.chatSwitch.label}>
            <div className={styles.facts}>
              {missingLabel ? (
                <p className={styles.usage} role="status" data-testid="chat-local-missing">
                  {tAi.models.chatSwitch.missing(missingLabel)}
                </p>
              ) : null}
              <ul className={styles.choices} data-testid="chat-local-choices">
                {installed.map((m) => (
                  <Choice
                    key={m.id}
                    current={m.id === answering?.id}
                    main={m.label}
                    onClick={() => {
                      setLocalOpen(false);
                      void threadRepo.update(threadId, { localModel: m.id });
                      onPicked?.();
                    }}
                  />
                ))}
              </ul>
              <Link
                to={`/chat/models?thread=${encodeURIComponent(threadId)}`}
                className={styles.choiceLink}
                data-testid="chat-local-all"
              >
                {tAi.models.openAll}
              </Link>
            </div>
          </Dialog>
        ) : null}
      </div>
    );
  }
  const { model, effort } = setup;
  if (!model) return null;
  const tier = tierWord(setup.tier);
  const modelText = tChat.setup.model(model, tier);
  const modelIsButton = setup.anthropic || setup.models.length > 1;
  const effortWord = effort ? t.chat.agent.effortLevel[effort.level] : '';
  const effortText = effort
    ? effort.isDefault
      ? tChat.setup.effortDefault(effortWord)
      : tChat.setup.effort(effortWord)
    : '';

  return (
    <div className={styles.setupRow}>
      {modelIsButton ? (
        <button
          type="button"
          className={styles.setupBadge}
          data-tier={setup.tier}
          data-testid="chat-model-badge"
          aria-haspopup="dialog"
          aria-label={tChat.setup.modelChange(model, tier)}
          onClick={() => onModelOpen(true)}
        >
          <TierMark tier={setup.tier} />
          <span className={styles.setupText}>{modelText}</span>
          <Icon name="chevronDown" size={14} />
        </button>
      ) : (
        <span className={styles.setupBadge} data-tier={setup.tier} data-testid="chat-model-badge">
          <TierMark tier={setup.tier} />
          <span className={styles.setupText}>{modelText}</span>
        </span>
      )}
      {/* A model without effort ignores a stored one: no badge, no empty choice. */}
      {effort && supportsEffort(model) ? (
        <button
          type="button"
          className={styles.setupBadge}
          data-tier={effortTier(effort.level)}
          data-testid="chat-effort-badge"
          aria-haspopup="dialog"
          aria-label={tChat.setup.effortChange(effortText)}
          onClick={() => setEffortOpen(true)}
        >
          <TierMark tier={effortTier(effort.level)} />
          <span className={styles.setupText}>{effortText}</span>
          <Icon name="chevronDown" size={14} />
        </button>
      ) : null}

      {modelOpen ? (
        <ModelChoice
          setup={setup}
          current={model}
          threadId={threadId}
          onClose={() => onModelOpen(false)}
          onOther={() => {
            onModelOpen(false);
            onOtherModel();
          }}
          onPick={(picked) => {
            onModelOpen(false);
            void threadRepo.update(threadId, { model: picked });
            onPicked?.();
          }}
        />
      ) : null}
      {effortOpen ? (
        <EffortChoice
          model={model}
          current={thread.effort}
          onClose={() => setEffortOpen(false)}
          onPick={(level) => {
            setEffortOpen(false);
            void threadRepo.update(threadId, { effort: level });
            onPicked?.();
          }}
        />
      ) : null}
    </div>
  );
}

const usdPerMTok = (n: number): string => numberFormat({ maximumFractionDigits: 2 }).format(n);

/** One entry of a choice: a full-width button with a main and a secondary line; the current one is pressed. */
function Choice({
  current,
  main,
  sub,
  tier,
  onClick,
  testId,
}: {
  current: boolean;
  main: string;
  sub?: string;
  tier?: CostTier;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <li>
      <button
        type="button"
        className={styles.choice}
        aria-pressed={current}
        data-tier={tier}
        data-autofocus={current ? '' : undefined}
        data-testid={testId}
        onClick={onClick}
      >
        <span className={styles.choiceText}>
          <span className={styles.choiceMain}>{main}</span>
          {sub ? <span className={styles.choiceSub}>{sub}</span> : null}
        </span>
        {current ? <Icon name="check" size={18} /> : null}
      </button>
    </li>
  );
}

function ModelChoice({
  setup,
  current,
  threadId,
  onClose,
  onOther,
  onPick,
}: {
  setup: ThreadSetup;
  current: string;
  /** For the link to the chat's models page. */
  threadId: string;
  onClose: () => void;
  onOther: () => void;
  onPick: (model: string) => void;
}) {
  return (
    <Dialog open onClose={onClose} title={tChat.setup.modelTitle}>
      <div className={styles.facts}>
        <p className={styles.usage}>{tChat.setup.modelHint}</p>
        <ul className={styles.choices} data-testid="chat-model-choices">
          {setup.models.map((m) => {
            const price = priceOfModel(m, setup.entry);
            const tier = costTier(price);
            return (
              <Choice
                key={m}
                current={m === current}
                main={tChat.setup.model(m, tierWord(tier))}
                sub={
                  price
                    ? tChat.setup.price(
                        usdPerMTok(price.inputPerMTok),
                        usdPerMTok(price.outputPerMTok),
                      )
                    : undefined
                }
                tier={tier}
                onClick={() => onPick(m)}
              />
            );
          })}
          {setup.anthropic ? (
            <Choice current={false} main={tChat.setup.otherModel} onClick={onOther} />
          ) : null}
        </ul>
        <Link
          to={`/chat/models?thread=${encodeURIComponent(threadId)}`}
          className={styles.choiceLink}
          data-testid="chat-model-all"
        >
          {tAi.models.openAll}
        </Link>
      </div>
    </Dialog>
  );
}

function EffortChoice({
  model,
  current,
  onClose,
  onPick,
}: {
  model: string;
  current?: Effort;
  onClose: () => void;
  onPick: (level: Effort | undefined) => void;
}) {
  const own = defaultEffort(model);
  // Opens only from the effort badge, which a model without effort never shows: every level is
  // offered (the provider maps what it lacks).
  const levels = EFFORTS;
  return (
    <Dialog open onClose={onClose} title={tChat.setup.effortTitle}>
      <div className={styles.facts}>
        <p className={styles.usage}>{tChat.setup.effortHint}</p>
        <ul className={styles.choices} data-testid="chat-effort-choices">
          {own ? (
            <Choice
              current={current === undefined}
              main={tChat.setup.effortStandard(t.chat.agent.effortLevel[own])}
              onClick={() => onPick(undefined)}
            />
          ) : null}
          {levels.map((level) => (
            <Choice
              key={level}
              current={current === level}
              main={t.chat.agent.effortLevel[level]}
              tier={effortTier(level)}
              onClick={() => onPick(level)}
            />
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
