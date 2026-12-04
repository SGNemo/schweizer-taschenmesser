import type { Strings } from '@/strings';

export const chat: Strings['chat'] = {
  meta: {
    name: 'Chat',
    description:
      'Conversations with the built-in local model or your providers; optionally with data from selected modules.',
    route: 'Chat',
    widget: 'Chat',
    quickAdd: 'New chat',
  },
  title: 'Chat',
  newChat: 'New chat',
  chats: 'Chats',
  search: 'Search chats',
  empty: 'No chat yet. Ask a question – nothing is saved before you send.',
  noThread: 'Pick a chat on the left or start a new one.',
  back: 'Back to chat list',
  placeholder: 'Write a message …',
  send: 'Send',
  stop: 'Stop',
  you: 'You',
  assistant: 'Assistant',
  stageLocal: 'Local · free',
  stageCloud: 'Cloud',
  stageCloudBy: (provider: string) => `Cloud · ${provider}`,
  provider: {
    paused: (name?: string) =>
      `${name ?? 'This chat’s provider'} can’t be reached right now. The chat won’t switch to another one by itself.`,
    limit: (name?: string) =>
      `Your limit for ${name ?? 'this chat’s provider'} has been reached. The chat won’t switch to another one by itself.`,
    missing: (name?: string) =>
      name
        ? `${name} isn’t set up on this device, or is set up differently. Choose yourself which provider this chat should go to.`
        : 'This older chat doesn’t record which provider has it. Choose once where it should go.',
    pick: 'Choose a provider',
    pickTitle: 'Choose a provider for this chat',
    pickConfirm: 'Choose and send',
    pickNone: 'No provider is set up yet.',
    openSettings: 'Set up AI provider',
    choose: 'Choose another provider',
    chooseTitle: 'Change the provider for this chat',
    chooseBody:
      'The whole history of this chat then goes to the chosen provider, including data you attached. The chat stays there afterwards.',
    chooseField: 'Provider',
    mayTrain: (name: string) => `${name} (may use inputs for training)`,
    chooseNone: 'No other provider is set up.',
    chooseConfirm: 'Switch and send',
  },
  engine: 'Answers with',
  engineLocal: 'Local model',
  engineRouter: 'My providers',
  engineHintLocal: 'Runs only on this device, offline, at no cost.',
  engineHintRouter:
    'The text of this chat goes to your chosen provider. A chat stays with the provider that got it first.',
  systemPrompt: 'Custom instruction for this chat',
  systemPromptHint: 'For example: “Answer briefly and in simple sentences.”',
  agent: {
    title: 'Agent options',
    hint: 'Only for answers from your providers. More effort and thinking give more thorough answers but use more tokens.',
    model: 'Model',
    modelHint:
      'Empty = the model from the settings. The name must fit this chat’s provider; costs are estimated for this model.',
    modelDefault: 'As in the settings',
    default: 'Default',
    effort: 'Effort',
    effortHint: 'Claude only, on models that support it.',
    effortLevel: { low: 'Low', medium: 'Medium', high: 'High', max: 'Maximum' },
    thinking: 'Thinking',
    thinkingHint: 'Claude only: thinks before answering (needs at least 8,192 tokens).',
    maxTokens: 'Answer length',
    maxTokensHint: 'Upper limit of tokens per answer.',
    tokens: (n: number) => `up to ${n} tokens`,
  },
  rename: 'Rename',
  pin: 'Pin',
  unpin: 'Unpin',
  archive: 'Archive',
  unarchive: 'Restore',
  showArchived: 'Show archived',
  delete: 'Delete chat',
  deleteTitle: 'Delete chat permanently?',
  deleteBody: 'All messages in this chat will be deleted.',
  deleteConfirm: 'Delete',
  cancel: 'Cancel',
  export: 'Export as Markdown',
  copy: 'Copy',
  copied: 'Copied.',
  saveAsNote: 'Save as note',
  noteOff: 'The Notes module is off. Turn it on in the library.',
  noteFailed: 'That could not be saved as a note.',
  regenerate: 'Regenerate',
  edit: 'Edit',
  editSave: 'Save and ask again',
  retry: 'Try again',
  usage: (inTokens: number, outTokens: number, usd: number, cached = 0) =>
    `${inTokens} tokens sent${cached > 0 ? ` (${cached} from the cache)` : ''} · ${outTokens} received${
      usd > 0 ? ` · approx. $${usd.toFixed(4)}` : ''
    }`,
  pinned: 'Pinned',
  context: {
    title: 'Data from modules',
    hint: 'By default, the chat sees no data from the app. Choose modules it may use to answer questions; you see exactly what will be sent beforehand.',
    none: 'None',
    attach: 'Attach data',
    attachHint: 'Searches the chosen modules for data related to your question.',
    previewTitle: 'This will be sent',
    previewIntro: (cloud: boolean) =>
      cloud
        ? 'This text goes to your provider together with your question.'
        : 'This text stays on this device.',
    previewSend: 'Send with data',
    previewWithout: 'Send without data',
    nothing: 'No data for this question was found in the chosen modules.',
    attached: 'With data from the app',
  },
  setup: {
    title: 'No AI set up yet',
    bodyLocal:
      'The chat needs a model. The built-in local model runs only on this device, offline and free; you download it once. This notice goes away once it is set up.',
    bodyProviders:
      'The chat needs an AI provider. Set one up under Settings → AI assistant. This notice goes away once it is set up.',
    openLocal: 'Download local model',
    openProviders: 'Set up AI provider',
  },
  aiOff: 'AI is turned off. You can turn it back on under Settings → AI.',
  errors: {
    'ai-off': 'AI is turned off. You can turn it back on under Settings → AI.',
    'no-engine': 'No provider is set up. Set one up under Settings → AI or choose the local model.',
    'local-unavailable':
      'The local model isn’t ready. Download it under Settings → AI → Local model.',
    auth: 'The provider rejected the key.',
    'rate-limit': 'The provider is slowing down requests right now. Try again in a moment.',
    network: 'No connection to the provider.',
    'limit-reached': 'Your limits for today or this month have been reached.',
    aborted: 'Cancelled.',
    fallback: 'That didn’t work.',
  } as Record<string, string>,
  settings: {
    defaultEngine: 'New chats answer with',
    keepDays: 'Delete old chats after',
    keepForever: 'Never',
    keepDaysOption: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    keepHint: 'Pinned chats stay. Deletion happens when you open the Chat module.',
    defaultEffort: 'Effort of new chats',
    defaultMaxTokens: 'Answer length of new chats',
  },
  widget: {
    empty: 'No chat yet.',
    link: 'Open chat',
    line: (n: number) => (n === 1 ? '1 chat' : `${n} chats`),
    context: (n: number, when: string) => `${n === 1 ? '1 chat' : `${n} chats`} · last ${when}`,
  },
  seed: {
    title: 'Example: tips for the weekly plan',
    question: 'How do I plan a week with three appointments and a shopping trip?',
    answer:
      'A simple approach:\n\n1. First add the fixed **events**.\n2. Put the **shopping** on a day without events.\n3. Plan in a free evening.\n\nThat leaves room for the unexpected.',
  },
};
