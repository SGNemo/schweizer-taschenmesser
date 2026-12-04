/**
 * Line reader for streamed answers (SSE of OpenAI-compatible APIs, NDJSON of Ollama). A response
 * without a readable body (some platform fetches) is read in one piece, so callers need no fallback.
 */

/** Calls `onLine` for every complete line of the body (the last one too, without a newline). */
export async function readLines(res: Response, onLine: (line: string) => void): Promise<void> {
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
export async function readSse(res: Response, onData: (data: string) => void): Promise<void> {
  await readLines(res, (line) => {
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (data && data !== '[DONE]') onData(data);
  });
}
