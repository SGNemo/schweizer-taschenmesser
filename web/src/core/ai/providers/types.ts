/** Everything a provider needs: only text and tool definitions – never user data. */
export interface ToolDef {
  name: string;
  description: string;
  /** JSON schema of the tool input. */
  input_schema: Record<string, unknown>;
}

/** An earlier turn of a conversation (chat module); the assistant pipeline does not use it. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompletionRequest {
  system: string;
  /** Earlier turns, oldest first, strictly alternating and starting with `user`. */
  history?: readonly ChatTurn[];
  user: string;
  tools: ToolDef[];
  /**
   * A conversation that already went to a provider stays with it (AI1): the router sends it to that
   * provider only and reports `provider-paused` instead of switching. `ref` (see `providerRef`) tells a
   * re-created entry or another device's entry with the same id apart.
   */
  pin?: { providerId: string; ref?: string };
  signal?: AbortSignal;
  /** Output limit (default: the provider's own); the connection test uses a tiny one. */
  maxTokens?: number;
  /**
   * Per-request model (chat agent options). Replaces the model of the provider entry for this call
   * only; cost is then estimated from the built-in price table (`modelPrice`), not the entry price.
   */
  model?: string;
  /** Claude only: how much effort the model spends (`output_config.effort`); ignored elsewhere. */
  effort?: Effort;
  /** Claude only: let the model think before answering (extended / adaptive thinking). */
  thinking?: boolean;
  /** Claude only: mark system prompt and history as cacheable (prompt caching). Chat turns only. */
  cache?: boolean;
  /**
   * Cheap plausibility check of an answer (e.g. "is this tool call a valid intent?"). Throwing marks
   * the answer as unusable, so the router tries the next provider instead of surfacing it.
   */
  check?: (result: CompletionResult) => void;
  /**
   * Pieces of the answer text while the provider writes (streaming). Only a request that goes to one
   * provider gets it (the router drops it for its fallback chain); without streaming support the
   * provider answers in one piece and never calls it.
   */
  onToken?: (piece: string) => void;
}

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type Effort = (typeof EFFORTS)[number];

export interface TokenUsage {
  /** All input tokens, cached ones included. */
  inputTokens: number;
  outputTokens: number;
  /** Part of `inputTokens` read from the prompt cache (cheaper; multiplier per model in `usage.ts`). */
  cacheReadTokens?: number;
  /** Part of `inputTokens` written to the prompt cache (Claude: ~125 % of the input price). */
  cacheWriteTokens?: number;
  /**
   * The provider's answer carried no usage figures; the token numbers are 0 placeholders and must
   * not be shown or summed as real.
   */
  unreported?: true;
}

export interface CompletionResult {
  toolCalls: { name: string; input: unknown }[];
  /** Plain text answer, if the model wrote one. */
  text: string;
  /** Claude: summary of the model's thinking, if it thought before answering. */
  thinking?: string;
  /**
   * The answer hit the output limit (`stop_reason: max_tokens`, `finish_reason: length`). Never an
   * error in the provider: the caller decides (an empty truncated chat answer is one, the connection
   * test's tiny limit is not).
   */
  truncated?: boolean;
  usage: TokenUsage;
  model: string;
  /** Set by the router: which configured provider answered … */
  providerId?: string;
  /** … under which name the user knows it … */
  providerLabel?: string;
  /** … and its fingerprint (`providerRef`) … */
  providerRef?: string;
  /** … what that call cost (USD, from the editable price of the provider) … */
  costUsd?: number;
  /** … and which providers failed before it (fallbacks). */
  attempts?: Attempt[];
}

/** A provider call that did not lead to an answer. */
export interface Attempt {
  providerId: string;
  model: string;
  error: AiErrorCode;
  detail?: string;
}

/** The provider a request was handed to (router). */
export interface Reached {
  providerId: string;
  label: string;
  ref: string;
}

export interface AiProvider {
  /** Id of the configured provider entry (`router` for the fallback router). */
  readonly id: string;
  readonly model: string;
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

export type AiErrorCode =
  | 'auth'
  /** The key is valid but may not use this model or feature (HTTP 403). */
  | 'permission'
  /** No credit or no valid payment method at the provider (HTTP 402, `billing_error`). */
  | 'billing'
  /** The model id does not exist at this provider or is not available to the key (HTTP 404). */
  | 'model-not-found'
  | 'rate-limit'
  /** The provider is overloaded (HTTP 529, `overloaded_error`); not the user's fault. */
  | 'overloaded'
  /** The request (conversation, attached data) is too large for the model (HTTP 413). */
  | 'too-large'
  /** No answer in time. */
  | 'timeout'
  /** The answer was cut off at the output limit and has no usable text (chat). */
  | 'truncated'
  | 'network'
  /** The native app may not reach this address (a provider in the local network): the user said no. */
  | 'blocked'
  | 'bad-request'
  | 'server'
  | 'refusal'
  | 'aborted'
  | 'unavailable'
  | 'not-configured'
  /** The provider answered, but not in a usable format (bad JSON, unknown structure, invalid intent). */
  | 'invalid-response'
  /** Every provider is used up (local limits) – nothing was sent. */
  | 'limit-reached'
  /** Several providers were tried; none produced an answer. */
  | 'exhausted'
  /**
   * A chat stays with its provider, and that one is paused (message `paused`), over the user's own
   * limit (`limit`) or not set up here as it was (`not-set-up`).
   */
  | 'provider-paused';

export class AiError extends Error {
  /** `Retry-After` of a rate limit, in ms. */
  readonly retryAfterMs?: number;
  /** Failed provider calls that led to this error (router). */
  readonly attempts?: Attempt[];
  /** A conversation reached this provider before the error (router, also on abort). */
  readonly reached?: Reached;
  /** HTTP status of the provider's answer, if there was one. */
  readonly status?: number;
  /** The provider's request id (support cases); never anything from the request body. */
  readonly requestId?: string;

  constructor(
    readonly code: AiErrorCode,
    message: string = code,
    extra: {
      retryAfterMs?: number;
      attempts?: Attempt[];
      reached?: Reached;
      status?: number;
      requestId?: string;
    } = {},
  ) {
    super(message);
    this.name = 'AiError';
    this.retryAfterMs = extra.retryAfterMs;
    this.attempts = extra.attempts;
    this.reached = extra.reached;
    this.status = extra.status;
    this.requestId = extra.requestId;
  }
}
