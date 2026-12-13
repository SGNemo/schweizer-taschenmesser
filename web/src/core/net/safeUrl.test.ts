import { describe, expect, it } from 'vitest';
import { hostOf, safeHttpUrl, SAFE_URL_MAX } from './safeUrl';

describe('safeHttpUrl', () => {
  it('keeps http(s), resolves relative links and refuses everything else', () => {
    expect(safeHttpUrl('https://a.example.test/x')).toBe('https://a.example.test/x');
    expect(safeHttpUrl('/x', 'https://a.example.test/feed')).toBe('https://a.example.test/x');
    expect(safeHttpUrl('/x', { base: 'https://a.example.test/feed' })).toBe(
      'https://a.example.test/x',
    );
    for (const bad of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,x',
      'file:///etc/passwd',
      'ftp://x.org',
      'mailto:a@b.de',
      'https://u:p@a.example.test/',
      'https://bank.example@evil.example/',
      'example.org/x',
      'http://',
      '',
      '   ',
      null,
      undefined,
    ])
      expect(safeHttpUrl(bad)).toBeUndefined();
  });

  it('refuses addresses longer than the cap', () => {
    const base = 'https://a.example.test/';
    expect(safeHttpUrl(base + 'a'.repeat(SAFE_URL_MAX - base.length))).toBeDefined();
    expect(safeHttpUrl(base + 'a'.repeat(SAFE_URL_MAX))).toBeUndefined();
  });

  it('completes typed input with https when asked', () => {
    const typed = { guessScheme: true };
    expect(safeHttpUrl('example.org/buch', typed)).toBe('https://example.org/buch');
    expect(safeHttpUrl(' http://example.org ', typed)).toBe('http://example.org/');
    expect(safeHttpUrl('example.com/a b', typed)).toBe('https://example.com/a%20b');
    expect(safeHttpUrl('localhost:3000/x', typed)).toBe('https://localhost:3000/x');
    for (const bad of [
      'tel:12345',
      'javascript:alert(1)',
      'data:text/html,x',
      'mailto:a@b.de',
      'ftp://x.org',
      'http://',
      '',
    ])
      expect(safeHttpUrl(bad, typed)).toBeUndefined();
  });

  it('keeps mailto only when asked', () => {
    expect(safeHttpUrl('mailto:a@b.de', { allowMailto: true })).toBe('mailto:a@b.de');
    expect(safeHttpUrl('javascript:alert(1)', { allowMailto: true })).toBeUndefined();
  });
});

describe('hostOf', () => {
  it('reads the host without www and port unless asked', () => {
    expect(hostOf('https://www.example.com:8080/x')).toBe('example.com');
    expect(hostOf('https://www.example.com:8080/x', { keepWww: true })).toBe('www.example.com');
    expect(hostOf('https://www.example.com:8080/x', { keepPort: true })).toBe('example.com:8080');
    expect(hostOf('not a url')).toBeUndefined();
    expect(hostOf('mailto:a@b.de')).toBeUndefined();
    expect(hostOf(undefined)).toBeUndefined();
    expect(hostOf('')).toBeUndefined();
  });
});
