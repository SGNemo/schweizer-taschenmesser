import { describe, expect, it } from 'vitest';
import { buildSchemaText } from '@/core/ai/prompt';
import { visibleManifests } from '@/core/modules/registry';
import manifest from '../manifest';
import { contextModules } from '../context';

describe('chat context', () => {
  it('is empty without allowed modules and never offers the chat itself or the vault', () => {
    const offered = contextModules(visibleManifests).map((m) => m.id);
    expect(offered).not.toContain('accounts');
    expect(offered).not.toContain('chat');
    expect(offered).not.toContain('disk');
  });

  it('the chat content is invisible to the assistant: no aiSchema, no data API, blocked by id', async () => {
    expect(manifest.aiSchema).toBeUndefined();
    expect(manifest.dataApi).toBe(false);
    expect(buildSchemaText(visibleManifests)).not.toMatch(/chat_|thread|message/i);
    const { BLOCKED_MODULES } = await import('@/core/dataapi/scope');
    expect(BLOCKED_MODULES).toContain('chat');
  });
});
