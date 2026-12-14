/**
 * What went wrong with a provider call, in words: a title (what happened) and a body (why, and where
 * to fix it). One mapping for the chat's error card and the connection test in the settings, so both
 * say the same. Texts are read at call time (language switch).
 */
import { tAi } from '@/strings.ai';

export interface FailureText {
  title: string;
  body: string;
}

export interface FailureContext {
  /** The model the request asked for (named in "not found" / "not allowed"). */
  model?: string;
  /** `Retry-After` of a rate limit, in ms. */
  retryAfterMs?: number;
  /** The provider's name, for a next step that names it ("ein Modell von Ollama (auf diesem Rechner)"). */
  provider?: string;
  /** The provider is Ollama at this address (`localhost:11434`): "not reachable" says where. */
  ollamaHost?: string;
}

/** Title and body for an error code (`AiErrorCode` or a caller's own code); unknown codes get the fallback. */
export function failureText(code: string, ctx: FailureContext = {}): FailureText {
  return ownFailureText(code, ctx) ?? tAi.failure.fallback;
}

/** Like `failureText`, but `undefined` for a code without its own text. */
export function ownFailureText(code: string, ctx: FailureContext = {}): FailureText | undefined {
  const f = tAi.failure;
  const model = ctx.model?.trim() || undefined;
  switch (code) {
    case 'auth':
      return f.auth;
    case 'permission':
      return { title: f.permission.title, body: f.permission.body(model ?? f.someModel) };
    case 'billing':
      return f.billing;
    case 'model-not-found':
      return {
        title: f.modelNotFound.title(model),
        body: ctx.provider ? f.modelNotFound.bodyFor(ctx.provider) : f.modelNotFound.body,
      };
    case 'rate-limit': {
      const seconds =
        ctx.retryAfterMs !== undefined && ctx.retryAfterMs > 0
          ? Math.ceil(ctx.retryAfterMs / 1000)
          : undefined;
      return { title: f.rateLimit.title, body: f.rateLimit.body(seconds) };
    }
    case 'overloaded':
      return f.overloaded;
    case 'server':
      return f.server;
    case 'network':
    case 'unavailable':
      // Ollama runs on a computer of the user's: the fix is to start it there, not the internet connection.
      if (ctx.ollamaHost)
        return { title: f.ollamaDown.title(ctx.ollamaHost), body: f.ollamaDown.body };
      return code === 'network' ? f.network : undefined;
    case 'blocked':
      return f.blocked;
    case 'timeout':
      return f.timeout;
    case 'bad-request':
      return f.badRequest;
    case 'too-large':
      return f.tooLarge;
    case 'truncated':
      return f.truncated;
    case 'refusal':
      return f.refusal;
    case 'invalid-response':
      return f.invalidResponse;
    case 'not-configured':
      return f.notConfigured;
    default:
      return undefined;
  }
}
