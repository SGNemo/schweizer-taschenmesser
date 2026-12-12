// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Main from '../src/content/main';

const sendMessage = vi.fn(async (_message: unknown) => ({ ok: true, data: null }));
let listener:
  | ((message: unknown, sender: { id?: string }, respond: (r: unknown) => void) => unknown)
  | undefined;
vi.stubGlobal('chrome', {
  runtime: {
    id: 'nemo-ext',
    sendMessage,
    onMessage: { addListener: (cb: typeof listener) => (listener = cb) },
  },
});

let main: typeof Main;
beforeAll(async () => {
  main = await import('../src/content/main');
});

const LOGIN = `
  <form id="login">
    <input id="user" type="email" autocomplete="username">
    <input id="pw" type="password" autocomplete="current-password">
    <button id="go" type="submit">Anmelden</button>
  </form>
  <form id="other"><input id="q" type="search"><button id="search">Suchen</button></form>`;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const fill = (command: Record<string, unknown>, sender = { id: 'nemo-ext' }) => {
  const respond = vi.fn();
  listener?.(command, sender, respond);
  return respond;
};
const submitted = () =>
  sendMessage.mock.calls.filter(([m]) => (m as { type?: string }).type === 'submitted');

beforeEach(() => {
  document.body.innerHTML = LOGIN;
  sendMessage.mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe('asCommand: only an exact do-fill is a command', () => {
  const good = { type: 'do-fill', origin: 'https://a.test', username: 'u', password: 'p' };
  it('accepts the exact shape', () => {
    expect(main.asCommand(good)).toEqual(good);
  });
  it.each([
    ['a missing origin', { type: 'do-fill', username: 'u', password: 'p' }],
    ['an extra field', { ...good, entryId: 'e1' }],
    ['another type', { ...good, type: 'do-copy' }],
    ['a non-string value', { ...good, password: 42 }],
    ['a non-string origin', { ...good, origin: { href: 'https://a.test' } }],
    ['null', null],
    ['a string', 'do-fill'],
    ['an array', [good]],
  ])('rejects %s', (_, message) => {
    expect(main.asCommand(message)).toBeUndefined();
  });
  it('caps the lengths', () => {
    const c = main.asCommand({ ...good, username: 'u'.repeat(600), password: 'p'.repeat(2000) });
    expect(c?.username).toHaveLength(500);
    expect(c?.password).toHaveLength(1024);
  });
});

describe('isThisOrigin: the fill target is checked against the document', () => {
  it.each([
    ['https://shop.example.test', 'https://shop.example.test', true],
    ['https://Shop.Example.TEST', 'https://shop.example.test', true],
    ['https://shop.example.test.', 'https://shop.example.test', true],
    ['https://shop.example.test:443', 'https://shop.example.test', true],
    ['https://xn--bcher-kva.example', 'https://bücher.example', true],
    ['https://shop.example.test', 'https://evil.test', false],
    ['https://shop.example.test', 'https://shop.example.test.evil.test', false],
    ['https://shop.example.test', 'https://login.shop.example.test', false],
    ['https://shop.example.test', 'http://shop.example.test', false],
    ['https://shop.example.test', 'https://shop.example.test:8443', false],
    ['https://shop.example.test', 'null', false],
    ['null', 'null', false],
    ['', 'https://shop.example.test', false],
    ['javascript:alert(1)', 'https://shop.example.test', false],
    ['file:///etc', 'file:///etc', false],
  ])('%s on %s → %s', (expected, here, result) => {
    expect(main.isThisOrigin(expected, here)).toBe(result);
  });
});

describe('popup fill (onCommand)', () => {
  const command = (origin: string) => ({
    type: 'do-fill',
    origin,
    username: 'alice@example.test',
    password: 'pw-geheim', // gitleaks:allow (invented fixture)
  });
  it('fills the login form when the document has the checked origin', () => {
    const respond = fill(command(location.origin));
    expect($<HTMLInputElement>('user').value).toBe('alice@example.test');
    expect($<HTMLInputElement>('pw').value).toBe('pw-geheim');
    expect(respond).toHaveBeenCalledWith(true);
  });
  it('a document of another origin (navigated meanwhile) gets nothing and says so', () => {
    const respond = fill(command('https://shop.example.test'));
    expect($<HTMLInputElement>('user').value).toBe('');
    expect($<HTMLInputElement>('pw').value).toBe('');
    expect(respond).toHaveBeenCalledWith(false);
  });
  it('ignores commands from anyone but the extension, and anything that is not a command', () => {
    expect(fill(command(location.origin), { id: 'other-ext' })).not.toHaveBeenCalled();
    expect(fill({ ...command(location.origin), extra: 1 })).not.toHaveBeenCalled();
    expect($<HTMLInputElement>('pw').value).toBe('');
  });
  it('answers false when there is no login form', () => {
    document.body.innerHTML = '<p>no form</p>';
    expect(fill(command(location.origin))).toHaveBeenCalledWith(false);
  });
});

describe('onSubmit: only a submit the user caused is reported', () => {
  const trusted = (type: string, target: EventTarget, key?: string) =>
    ({ isTrusted: true, type, target, key }) as unknown as Event;
  const typeLogin = () => {
    $<HTMLInputElement>('user').value = 'bob@example.test';
    $<HTMLInputElement>('pw').value = 'Bobs-Passwort'; // gitleaks:allow (invented fixture)
  };

  it('a dispatched (untrusted) submit is ignored', () => {
    typeLogin();
    $('login').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    main.onSubmit({ isTrusted: false, target: $('login') });
    expect(submitted()).toEqual([]);
  });
  it('a trusted submit without a user gesture (requestSubmit, button.click from a script) is ignored', () => {
    typeLogin();
    // Chromium fires the submit of requestSubmit() and of a scripted button.click() as trusted
    // (checked by hand); the scripted click itself is not trusted.
    main.onUserInput({ isTrusted: false, type: 'click', target: $('go') });
    main.onSubmit({ isTrusted: true, target: $('login') });
    expect(submitted()).toEqual([]);
  });
  it('a real click on the submit button arms exactly one submit of that form', () => {
    typeLogin();
    main.onUserInput(trusted('click', $('go')));
    main.onSubmit({ isTrusted: true, target: $('login') });
    expect(submitted()).toEqual([
      [{ type: 'submitted', username: 'bob@example.test', password: 'Bobs-Passwort' }],
    ]);
    main.onSubmit({ isTrusted: true, target: $('login') }); // a script submitting again
    expect(submitted()).toHaveLength(1);
  });
  it('Enter in a field of the form arms it, other keys do not', () => {
    typeLogin();
    main.onUserInput(trusted('keydown', $('pw'), 'a'));
    main.onSubmit({ isTrusted: true, target: $('login') });
    expect(submitted()).toEqual([]);
    main.onUserInput(trusted('keydown', $('pw'), 'Enter'));
    main.onSubmit({ isTrusted: true, target: $('login') });
    expect(submitted()).toHaveLength(1);
  });
  it('a gesture in another form, an untrusted gesture or an old one arms nothing', () => {
    typeLogin();
    main.onUserInput(trusted('click', $('search')));
    main.onSubmit({ isTrusted: true, target: $('login') });
    main.onUserInput({ isTrusted: false, type: 'click', target: $('go') });
    main.onSubmit({ isTrusted: true, target: $('login') });
    const now = vi.spyOn(performance, 'now').mockReturnValue(10_000);
    main.onUserInput(trusted('click', $('go')));
    now.mockReturnValue(10_000 + main.SUBMIT_GESTURE_MS + 1);
    main.onSubmit({ isTrusted: true, target: $('login') });
    expect(submitted()).toEqual([]);
  });
  it('an empty password is not reported', () => {
    main.onUserInput(trusted('click', $('go')));
    main.onSubmit({ isTrusted: true, target: $('login') });
    expect(submitted()).toEqual([]);
  });
});
