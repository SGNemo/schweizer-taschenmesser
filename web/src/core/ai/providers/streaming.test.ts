import { describe, expect, it, vi } from 'vitest';
import { estimateCostUsd } from '../usage';
import { createClaudeProvider } from './claude';
import { createOllamaProvider } from './ollama';
import { createOpenAiCompatibleProvider } from './openai';
import { AiError, type CompletionRequest } from './types';

const base: CompletionRequest = {
  system: 'SYSTEM',
  history: [],
  user: 'Hallo',
  tools: [],
};

const enc = new TextEncoder();

/** A body that sends `chunks` and then either ends or stays open (`hang`, for aborts). */
function body(chunks: string[], hang = false): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(ctl) {
      for (const c of chunks) ctl.enqueue(enc.encode(c));
      if (!hang) ctl.close();
    },
  });
}

/** Rejects a pending read when the request is aborted, like a real fetch body. */
function abortable(chunks: string[], signal: AbortSignal | null | undefined) {
  const stream = body(chunks, true);
  const reader = stream.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(ctl) {
      const next = reader.read();
      const aborted = new Promise<never>((_, reject) => {
        if (signal?.aborted) reject(new DOMException('aborted', 'AbortError'));
        signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
      const { done, value } = await Promise.race([next, aborted]);
      if (done) ctl.close();
      else ctl.enqueue(value);
    },
  });
}

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

const claudeEvents = [
  sse('message_start', {
    type: 'message_start',
    message: {
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      model: 'claude-sonnet-5-5',
      content: [],
      stop_reason: null,
      stop_sequence: null,
      usage: {
        input_tokens: 100,
        output_tokens: 1,
        cache_read_input_tokens: 800,
        cache_creation_input_tokens: 100,
      },
    },
  }),
  sse('content_block_start', {
    type: 'content_block_start',
    index: 0,
    content_block: { type: 'thinking', thinking: '', signature: '' },
  }),
  sse('content_block_delta', {
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'thinking_delta', thinking: 'Kurz überlegen.' },
  }),
  sse('content_block_delta', {
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'signature_delta', signature: 'sig' },
  }),
  sse('content_block_stop', { type: 'content_block_stop', index: 0 }),
  sse('content_block_start', {
    type: 'content_block_start',
    index: 1,
    content_block: { type: 'text', text: '' },
  }),
  sse('content_block_delta', {
    type: 'content_block_delta',
    index: 1,
    delta: { type: 'text_delta', text: 'Hallo ' },
  }),
  sse('content_block_delta', {
    type: 'content_block_delta',
    index: 1,
    delta: { type: 'text_delta', text: 'Welt' },
  }),
  sse('content_block_stop', { type: 'content_block_stop', index: 1 }),
  sse('message_delta', {
    type: 'message_delta',
    delta: { stop_reason: 'end_turn', stop_sequence: null },
    usage: { output_tokens: 42 },
  }),
  sse('message_stop', { type: 'message_stop' }),
];

const sseResponse = (stream: ReadableStream<Uint8Array>) =>
  new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } });

describe('Claude streaming', () => {
  it('hands text pieces to onToken and takes usage, cache and thinking from the final message', async () => {
    const fetchMock = vi.fn(async () => sseResponse(body(claudeEvents)));
    const pieces: string[] = [];
    const res = await createClaudeProvider({
      apiKey: 'k',
      fetch: fetchMock as unknown as typeof fetch,
      maxRetries: 0,
    }).complete({ ...base, onToken: (p) => pieces.push(p) });

    const sent = JSON.parse(
      String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    );
    expect(sent.stream).toBe(true);
    expect(pieces.join('')).toBe('Hallo Welt');
    expect(res.text).toBe('Hallo Welt');
    expect(res.thinking).toBe('Kurz überlegen.');
    expect(res.usage).toEqual({
      inputTokens: 1000,
      outputTokens: 42,
      cacheReadTokens: 800,
      cacheWriteTokens: 100,
    });
  });

  it('stops mid-stream as "aborted"', async () => {
    const ctl = new AbortController();
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      sseResponse(abortable(claudeEvents.slice(0, 7), init?.signal)),
    );
    const pieces: string[] = [];
    const run = createClaudeProvider({
      apiKey: 'k',
      fetch: fetchMock as unknown as typeof fetch,
      maxRetries: 0,
    }).complete({
      ...base,
      signal: ctl.signal,
      onToken: (p) => {
        pieces.push(p);
        ctl.abort();
      },
    });
    await expect(run).rejects.toMatchObject({ code: 'aborted' });
    expect(pieces).toEqual(['Hallo ']);
  });
});

const openAiChunks = [
  `data: ${JSON.stringify({ model: 'gpt-x', choices: [{ delta: { role: 'assistant', content: 'Hal' } }] })}\n\n`,
  `data: ${JSON.stringify({ choices: [{ delta: { content: 'lo' } }] })}\n\n`,
  `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } })}\n\n`,
  'data: [DONE]\n\n',
];

const openai = (fetchImpl: unknown) =>
  createOpenAiCompatibleProvider({
    id: 'o',
    baseUrl: 'https://api.example.test/v1',
    model: 'gpt-x',
    apiKey: 'k',
    fetch: fetchImpl as typeof fetch,
  });

describe('OpenAI-compatible streaming', () => {
  it('parses SSE deltas, split across chunk borders, with usage at the end', async () => {
    const joined = openAiChunks.join('');
    const split = [joined.slice(0, 37), joined.slice(37, 90), joined.slice(90)];
    const fetchMock = vi.fn(async () => sseResponse(body(split)));
    const pieces: string[] = [];
    const res = await openai(fetchMock).complete({ ...base, onToken: (p) => pieces.push(p) });
    const sent = JSON.parse(
      String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    );
    expect(sent).toMatchObject({ stream: true, stream_options: { include_usage: true } });
    expect(pieces).toEqual(['Hal', 'lo']);
    expect(res).toMatchObject({
      text: 'Hallo',
      usage: { inputTokens: 12, outputTokens: 3 },
      model: 'gpt-x',
    });
  });

  it('assembles streamed tool calls', async () => {
    const chunks = [
      `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'show', arguments: '{"a"' } }] } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: ':1}' } }] } }] })}\n\n`,
      'data: [DONE]\n\n',
    ];
    const res = await openai(vi.fn(async () => sseResponse(body(chunks)))).complete({
      ...base,
      onToken: () => {},
    });
    expect(res.toolCalls).toEqual([{ name: 'show', input: { a: 1 } }]);
  });

  it('falls back to one piece when the server answers with JSON', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        choices: [{ message: { content: 'Am Stück' } }],
        usage: { prompt_tokens: 1, completion_tokens: 2 },
      }),
    );
    const onToken = vi.fn();
    const res = await openai(fetchMock).complete({ ...base, onToken });
    expect(res.text).toBe('Am Stück');
    expect(onToken).not.toHaveBeenCalled();
  });

  it('asks the same server once more without streaming when it rejects stream (400)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ error: { message: 'stream not supported' } }, { status: 400 }),
      )
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'ok' } }] }));
    const res = await openai(fetchMock).complete({ ...base, onToken: () => {} });
    expect(res.text).toBe('ok');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const urls = fetchMock.mock.calls.map((c) => c[0] as string);
    expect(new Set(urls).size).toBe(1);
    expect(
      JSON.parse(String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body)).stream,
    ).toBeUndefined();
  });

  it('does not stream without onToken (assistant path)', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ choices: [{ message: { content: 'x' } }] }),
    );
    await openai(fetchMock).complete(base);
    const sent = JSON.parse(
      String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    );
    expect(sent.stream).toBeUndefined();
  });

  it('stops mid-stream as "aborted"', async () => {
    const ctl = new AbortController();
    const fetchMock = vi.fn(async (_u: string, init?: RequestInit) =>
      sseResponse(abortable(openAiChunks.slice(0, 1), init?.signal)),
    );
    const run = openai(fetchMock).complete({
      ...base,
      signal: ctl.signal,
      onToken: () => ctl.abort(),
    });
    await expect(run).rejects.toBeInstanceOf(AiError);
    await expect(run).rejects.toMatchObject({ code: 'aborted' });
  });
});

describe('Ollama streaming', () => {
  const lines = [
    `${JSON.stringify({ model: 'qwen', message: { content: 'Gu' }, done: false })}\n`,
    `${JSON.stringify({ message: { content: 'ten Tag' }, done: false })}\n`,
    JSON.stringify({ message: { content: '' }, done: true, prompt_eval_count: 9, eval_count: 4 }),
  ];

  it('parses NDJSON pieces and the counts of the last line', async () => {
    const fetchMock = vi.fn(async () => new Response(body(lines), { status: 200 }));
    const pieces: string[] = [];
    const res = await createOllamaProvider({
      fetch: fetchMock as unknown as typeof fetch,
    }).complete({
      ...base,
      onToken: (p) => pieces.push(p),
    });
    const sent = JSON.parse(
      String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    );
    expect(sent.stream).toBe(true);
    expect(pieces).toEqual(['Gu', 'ten Tag']);
    expect(res).toMatchObject({
      text: 'Guten Tag',
      usage: { inputTokens: 9, outputTokens: 4 },
      model: 'qwen',
    });
  });

  it('reads a server that ignores stream (one JSON object) the same way', async () => {
    const one = JSON.stringify({
      model: 'qwen',
      message: { content: 'Ganz' },
      prompt_eval_count: 1,
      eval_count: 1,
    });
    const res = await createOllamaProvider({
      fetch: vi.fn(async () => new Response(one)) as unknown as typeof fetch,
    }).complete({ ...base, onToken: () => {} });
    expect(res.text).toBe('Ganz');
  });

  it('stops mid-stream as "aborted"', async () => {
    const ctl = new AbortController();
    const fetchMock = vi.fn(
      async (_u: string, init?: RequestInit) =>
        new Response(abortable(lines.slice(0, 1), init?.signal)),
    );
    const run = createOllamaProvider({ fetch: fetchMock as unknown as typeof fetch }).complete({
      ...base,
      signal: ctl.signal,
      onToken: () => ctl.abort(),
    });
    await expect(run).rejects.toMatchObject({ code: 'aborted' });
  });
});

describe('cost with prompt cache', () => {
  it('bills Sonnet 5.5 cache reads at 5 % and writes at 125 % of the input price', () => {
    // 1000 input = 100 plain + 800 read + 100 write; price 2 $/MTok in, 10 $/MTok out.
    const price = { inputPerMTok: 2, outputPerMTok: 10 };
    const usd = estimateCostUsd('claude-sonnet-5-5', 1000, 42, price, {
      readTokens: 800,
      writeTokens: 100,
    });
    const expected = ((100 + 800 * 0.05 + 100 * 1.25) * 2 + 42 * 10) / 1_000_000;
    expect(usd).toBeCloseTo(expected, 12);
    expect(usd!).toBeLessThan(estimateCostUsd('claude-sonnet-5-5', 1000, 42, price)!);
  });
});

/** A body the test feeds piece by piece; a pending read fails with the signal's reason, like fetch. */
function fed(signal: AbortSignal | null | undefined) {
  let ctl!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      ctl = c;
      signal?.addEventListener('abort', () => c.error(signal.reason));
    },
  });
  return { stream, push: (s: string) => ctl.enqueue(enc.encode(s)), end: () => ctl.close() };
}

describe('timeouts', () => {
  const delta = (text: string) =>
    `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`;

  /** Starts a streamed request and hands back the body feeder once the request is made. */
  async function streaming(start: (fetchImpl: unknown) => Promise<unknown>) {
    let feeder: ReturnType<typeof fed> | undefined;
    const fetchMock = vi.fn(async (_u: string, init?: RequestInit) => {
      feeder = fed(init?.signal);
      return feeder.stream;
    });
    const run = start(fetchMock);
    run.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    return { run, feed: () => feeder! };
  }

  it('a stream may run past 30 s as long as pieces keep coming (idle timeout)', async () => {
    vi.useFakeTimers();
    try {
      const { run, feed } = await streaming((f) =>
        openai(
          vi.fn(async (u: string, i?: RequestInit) =>
            sseResponse((await (f as typeof fetch)(u, i)) as unknown as ReadableStream<Uint8Array>),
          ),
        ).complete({ ...base, onToken: () => {} }),
      );
      for (let i = 0; i < 5; i++) {
        feed().push(delta(`${i}`));
        await vi.advanceTimersByTimeAsync(20_000);
      }
      feed().push('data: [DONE]\n\n');
      feed().end();
      await expect(run).resolves.toMatchObject({ text: '01234' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a stream that goes quiet ends as "timeout", not as a network error', async () => {
    vi.useFakeTimers();
    try {
      const { run, feed } = await streaming((f) =>
        openai(
          vi.fn(async (u: string, i?: RequestInit) =>
            sseResponse((await (f as typeof fetch)(u, i)) as unknown as ReadableStream<Uint8Array>),
          ),
        ).complete({ ...base, onToken: () => {} }),
      );
      feed().push(delta('Hal'));
      await vi.advanceTimersByTimeAsync(31_000);
      await expect(run).rejects.toMatchObject({ code: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('Ollama: a quiet stream is "timeout" too', async () => {
    vi.useFakeTimers();
    try {
      const { run, feed } = await streaming((f) =>
        createOllamaProvider({
          fetch: vi.fn(
            async (u: string, i?: RequestInit) =>
              new Response(
                (await (f as typeof fetch)(u, i)) as unknown as ReadableStream<Uint8Array>,
              ),
          ) as unknown as typeof fetch,
        }).complete({ ...base, onToken: () => {} }),
      );
      feed().push(`${JSON.stringify({ message: { content: 'Gu' } })}\n`);
      await vi.advanceTimersByTimeAsync(121_000);
      await expect(run).rejects.toMatchObject({ code: 'timeout' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('a request in one piece that times out is "timeout" (OpenAI and Ollama)', async () => {
    const expired = () => AbortSignal.abort(new DOMException('timed out', 'TimeoutError'));
    const spy = vi.spyOn(AbortSignal, 'timeout').mockImplementation(expired);
    try {
      const rejecting = vi.fn(async (_u: string, init?: RequestInit) => {
        throw init?.signal?.reason;
      });
      await expect(openai(rejecting).complete(base)).rejects.toMatchObject({ code: 'timeout' });
      await expect(
        createOllamaProvider({ fetch: rejecting as unknown as typeof fetch }).complete(base),
      ).rejects.toMatchObject({ code: 'timeout' });
    } finally {
      spy.mockRestore();
    }
  });
});
