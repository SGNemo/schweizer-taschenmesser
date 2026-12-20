/**
 * The chat's names for the chat tool layer's helpers (`core/ai/access/visible.ts`): which modules a chat may offer
 * and the context budgets. Questions no longer take data along; local and router chats look it up through the access
 * layer (`access.ts`). Never `accounts` (refused by id in `contextModules` and in `core/modules/chatContext`).
 */
export {
  chatContextBudget,
  CLOUD_CONTEXT_CHARS,
  contextModules,
  LOCAL_CONTEXT_CHARS,
  MAX_TOKENS_LOCAL_CONTEXT,
} from '@/core/ai/access/visible';
