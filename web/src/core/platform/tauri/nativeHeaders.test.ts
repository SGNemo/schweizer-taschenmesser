import { describe, expect, it } from 'vitest';
import { isLoopbackUrl, nativeHeaders } from './nativeHeaders';

describe('isLoopbackUrl', () => {
  it('knows this device and nothing else', () => {
    expect(isLoopbackUrl('http://localhost:11434/api/tags')).toBe(true);
    expect(isLoopbackUrl('http://127.0.0.1:11434')).toBe(true);
    expect(isLoopbackUrl('http://127.1.2.3')).toBe(true);
    expect(isLoopbackUrl('http://[::1]:11434')).toBe(true);
    expect(isLoopbackUrl('http://192.168.1.20:11434')).toBe(false);
    expect(isLoopbackUrl('https://localhost.example.com')).toBe(false);
    expect(isLoopbackUrl('https://api.anthropic.com')).toBe(false);
    expect(isLoopbackUrl('not a url')).toBe(false);
  });
});

describe('nativeHeaders', () => {
  it('a loopback request goes without Origin (empty = the plugin sends none)', () => {
    const init = nativeHeaders('http://localhost:11434/api/tags', {
      headers: { 'Content-Type': 'application/json' },
    });
    const h = new Headers(init?.headers);
    expect(h.get('origin')).toBe('');
    expect(h.get('content-type')).toBe('application/json');
  });

  it('leaves any other request as it was', () => {
    const init = { method: 'POST', headers: { 'x-api-key': 'k' } };
    expect(nativeHeaders('https://api.example.com/v1', init)).toBe(init);
    expect(nativeHeaders('https://api.example.com/v1')).toBeUndefined();
  });

  it('drops forbidden headers a caller set, as the plugin did before', () => {
    const h = new Headers(
      nativeHeaders('https://api.example.com', {
        headers: { Host: 'evil', Cookie: 'a=b', 'Sec-Fetch-Site': 'x', 'X-Ok': '1' },
      })?.headers,
    );
    expect([...h.keys()]).toEqual(['x-ok']);
    const loop = new Headers(
      nativeHeaders('http://127.0.0.1:11434', { headers: { Origin: 'https://evil' } })?.headers,
    );
    expect(loop.get('origin')).toBe('');
  });

  it('keeps the headers of a Request input', () => {
    const req = new Request('http://localhost:11434/api/chat', { headers: { 'X-A': '1' } });
    const h = new Headers(nativeHeaders(req)?.headers);
    expect(h.get('x-a')).toBe('1');
    expect(h.get('origin')).toBe('');
  });
});
