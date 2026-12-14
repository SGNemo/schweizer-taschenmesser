/**
 * Line reader for streamed answers (SSE of OpenAI-compatible APIs, NDJSON of Ollama). A response
 * without a readable body (some platform fetches) is read in one piece, so callers need no fallback.
 */

/**
 * A timeout that restarts on every sign of life: a streamed answer may take minutes as long as
 * pieces keep coming, but a server that goes quiet for `ms` is given up. Call `stop()` when done.
 */
export interface IdleTimer {
  readonly signal: AbortSignal;
  touch(): void;
  stop(): void;
}

export function idleTimeout(ms: number): IdleTimer {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctl.abort(new DOMException('no data received', 'TimeoutError')), ms);
  };
  arm();
  return {
    signal: ctl.signal,
    touch: () => {
      if (!ctl.signal.aborted) arm();
    },
    stop: () => clearTimeout(timer),
  };
}

/**
 * Calls `onLine` for every complete line of the body (the last one too, without a newline) and
 * `onActivity` for every chunk received.
 */
export async function readLines(
  res: Response,
  onLine: (line: string) => void,
  onActivity?: () => void,
): Promise<void> {
  const body = res.body;
  if (!body) {
    for (const line of (await res.text()).split(/\r?\n/)) onLine(line);
    return;
  }
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      onActivity?.();
      rest += decoder.decode(value, { stream: true });
      const lines = rest.split(/\r?\n/);
      rest = lines.pop() ?? '';
      for (const line of lines) onLine(line);
    }
    rest += decoder.decode();
    if (rest) onLine(rest);
  } finally {
    reader.releaseLock();
  }
}

/** The `data:` payloads of a server-sent event stream, without the closing `[DONE]`. */
export async function readSse(
  res: Response,
  onData: (data: string) => void,
  onActivity?: () => void,
): Promise<void> {
  await readLines(
    res,
    (line) => {
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (data && data !== '[DONE]') onData(data);
    },
    onActivity,
  );
}
