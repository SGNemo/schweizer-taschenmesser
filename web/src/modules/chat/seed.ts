import type { SeedContext, SeedModule, SeedRows } from '@/core/seed/types';
import { tChat } from '@/strings.chat';

/**
 * Test data: one invented chat with a question and an answer (the widget is non-empty). Pure and
 * deterministic; no model is involved.
 */
function seed(ctx: SeedContext): SeedRows {
  const threadId = ctx.id('chat', 'thread', 0);
  return {
    thread: [
      {
        id: threadId,
        data: {
          title: tChat.seed.title,
          autoTitle: false,
          pinned: false,
          archived: false,
          engine: 'router',
          contextModules: [],
          tokensIn: 0,
          tokensOut: 0,
          costUsd: 0,
        },
      },
    ],
    message: [
      {
        id: ctx.id('chat', 'message', 0),
        data: { threadId, role: 'user', content: tChat.seed.question },
      },
      {
        id: ctx.id('chat', 'message', 1),
        data: {
          threadId,
          role: 'assistant',
          // No `stage`: no model wrote it, and a cloud stage would make the chat ask for a provider (AI1).
          content: tChat.seed.answer,
        },
      },
    ],
  };
}

export default { seed } satisfies SeedModule;
