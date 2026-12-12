// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SUBMIT_GESTURE_MS,
  asCommand,
  isThisOrigin,
  noteUserInput,
  userSubmitForm,
} from '../src/content/commands';

const ENTRY = { id: 'e1', title: 'Shop', username: 'alice@example.test', url: '', hasTotp: false };
const PASSWORD = 'pw-geheim'; // gitleaks:allow (invented fixture)

/** The service worker as the content script sees it: answers for this document's origin. */
const sendMessage = vi.fn(async (message: unknown): Promise<unknown> => {
  const m = message as { type: string };
  if (m.type === 'match') return { ok: true, data: [ENTRY] };
  if (m.type === 'secret') return { ok: true, data: PASSWORD };
  return { ok: true, data: null };
});
type Listener = (
  message: unknown,
  sender: { id?: string },
  respond: (r: unknown) => void,
) => unknown;
let listener: Listener | undefined;
vi.stubGlobal('chrome', {
  runtime: {
    id: 'nemo-ext',
    sendMessage,
    onMessage: { addListener: (cb: Listener) => (listener = cb) },
  },
});

beforeAll(async () => {
  await import('../src/content/main'); // registers the listeners, as on a real page
});

const LOGIN = `
  <form id="login">
    <input id="user" type="email" autocomplete="username">
    <input id="pw" type="password" autocomplete="current-password">
    <button id="show" type="button">Anzeigen</button>
    <button id="go" type="submit">Anmelden</button>
  </form>
  <form id="other"><input id="q" type="search"><button id="search">Suchen</button></form>`;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const types = () => sendMessage.mock.calls.map(([m]) => (m as { type: string }).type);

beforeEach(() => {
  document.body.innerHTML = LOGIN;
  sendMessage.mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe('asCommand: only an exact do-fill is a command', () => {
  const good = { type: 'do-fill', origin: 'https://a.test', entryId: 'e1' };
  it('accepts the exact shape', () => {
    expect(asCommand(good)).toEqual(good);
  });
  it.each([
    ['a missing origin', { type: 'do-fill', entryId: 'e1' }],
    ['a secret riding along', { ...good, password: 'p' }],
    ['another type', { ...good, type: 'do-copy' }],
    ['a non-string entry id', { ...good, entryId: 1 }],
    ['an empty entry id', { ...good, entryId: '' }],
    ['an overlong entry id', { ...good, entryId: 'e'.repeat(65) }],
    ['an overlong origin', { ...good, origin: `https://${'a'.repeat(2050)}.test` }],
    ['a non-string origin', { ...good, origin: { href: 'https://a.test' } }],
    ['null', null],
    ['a string', 'do-fill'],
    ['an array', [good]],
  ])('rejects %s', (_, message) => {
    expect(asCommand(message)).toBeUndefined();
  });
});

describe('isThisOrigin: the fill target is checked against the document', () => {
  it.each([
    ['https://shop.example.test', 'https://shop.example.test', true],
    ['https://Shop.Example.TEST', 'https://shop.example.test', true],
    ['https://shop.example.test', 'https://shop.example.test.', true],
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
    expect(isThisOrigin(expected, here)).toBe(result);
  });
});

describe('popup fill (do-fill)', () => {
  const run = async (origin: string, sender = { id: 'nemo-ext' }, extra = {}) => {
    let answer: unknown = 'no answer';
    const respond = (r: unknown) => void (answer = r);
    const kept = listener?.({ type: 'do-fill', origin, entryId: 'e1', ...extra }, sender, respond);
    await vi.waitFor(() => expect(answer === 'no answer' && kept === true).toBe(false));
    return answer;
  };
  it('on the checked origin it fetches user name and password itself and fills', async () => {
    expect(await run(location.origin)).toBe('filled');
    expect($<HTMLInputElement>('user').value).toBe('alice@example.test');
    expect($<HTMLInputElement>('pw').value).toBe(PASSWORD);
    expect(sendMessage.mock.calls.map(([m]) => m)).toEqual([
      { type: 'match' },
      { type: 'secret', entryId: 'e1', field: 'password' },
    ]);
  });
  it('a document of another origin (navigated meanwhile) asks for nothing and fills nothing', async () => {
    expect(await run('https://shop.example.test')).toBe('other-page');
    expect(types()).toEqual([]);
    expect($<HTMLInputElement>('pw').value).toBe('');
  });
  it('ignores commands from anyone but the extension, and anything that is not a command', () => {
    const respond = vi.fn();
    const cmd = { type: 'do-fill', origin: location.origin, entryId: 'e1' };
    expect(listener?.(cmd, { id: 'other-ext' }, respond)).toBe(false);
    expect(listener?.({ ...cmd, password: 'x' }, { id: 'nemo-ext' }, respond)).toBe(false);
    expect(respond).not.toHaveBeenCalled();
    expect(types()).toEqual([]);
  });
  it('says no-form when there is no login form, and asks for nothing', async () => {
    document.body.innerHTML = '<p>no form</p>';
    expect(await run(location.origin)).toBe('no-form');
    expect(types()).toEqual([]);
  });
  it('passes the service worker failure on (e.g. locked), and fills nothing', async () => {
    sendMessage.mockResolvedValueOnce({ ok: false, error: 'locked' });
    expect(await run(location.origin)).toBe('locked');
    expect($<HTMLInputElement>('pw').value).toBe('');
  });
  it('says no-entry when the entry is not offered for this document', async () => {
    sendMessage.mockResolvedValueOnce({ ok: true, data: [] });
    expect(await run(location.origin)).toBe('no-entry');
    expect(types()).toEqual(['match']);
    expect($<HTMLInputElement>('pw').value).toBe('');
  });
});

describe('a submit counts only after a user gesture for that form', () => {
  const trusted = (type: string, target: EventTarget, key?: string) =>
    ({ isTrusted: true, type, target, key }) as unknown as Event;
  const submit = (isTrusted = true) => userSubmitForm({ isTrusted, target: $('login') });

  it('a dispatched (untrusted) submit is ignored and nothing is sent', () => {
    $<HTMLInputElement>('pw').value = 'Bobs-Passwort'; // gitleaks:allow (invented fixture)
    noteUserInput(trusted('click', $('go')));
    $('login').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(types()).toEqual([]);
    expect(submit(false)).toBeNull();
  });
  it('a trusted submit without a gesture (requestSubmit, button.click from a script) is ignored', () => {
    // Chromium fires those submits as trusted; the scripted click itself is not.
    noteUserInput({ isTrusted: false, type: 'click', target: $('go') });
    expect(submit()).toBeNull();
  });
  it('a real click on the submit button arms exactly one submit of that form', () => {
    noteUserInput(trusted('click', $('go')));
    expect(submit()).toBe($('login'));
    expect(submit()).toBeNull(); // a script submitting again
  });
  it('a click into a field or on a non-submit button arms nothing', () => {
    noteUserInput(trusted('click', $('pw')));
    noteUserInput(trusted('click', $('show')));
    expect(submit()).toBeNull();
  });
  it('a submit button inside a web component arms the form it sits in', () => {
    const host = document.createElement('sl-button');
    host.setAttribute('type', 'submit');
    $('login').append(host);
    const inner = document.createElement('button'); // in the shadow root: no form of its own
    host.attachShadow({ mode: 'open' }).append(inner);
    const click = { ...trusted('click', host), composedPath: () => [inner, host, $('login')] };
    noteUserInput(click as unknown as Event);
    expect(submit()).toBe($('login'));
  });
  it('a plain element with type="submit" around the fields is no submit control', () => {
    const wrap = document.createElement('div');
    wrap.setAttribute('type', 'submit');
    $('login').prepend(wrap);
    wrap.append($('pw'));
    noteUserInput({
      ...trusted('click', $('pw')),
      composedPath: () => [$('pw'), wrap],
    } as unknown as Event);
    expect(submit()).toBeNull();
  });
  it('a custom element that is not a submit control arms nothing', () => {
    const host = document.createElement('sl-button');
    $('login').append(host);
    const inner = document.createElement('button');
    inner.type = 'button';
    host.attachShadow({ mode: 'open' }).append(inner);
    noteUserInput({
      ...trusted('click', host),
      composedPath: () => [inner, host],
    } as unknown as Event);
    expect(submit()).toBeNull();
  });
  it('Enter in a field of the form arms it, other keys do not', () => {
    noteUserInput(trusted('keydown', $('pw'), 'a'));
    expect(submit()).toBeNull();
    noteUserInput(trusted('keydown', $('pw'), 'Enter'));
    expect(submit()).toBe($('login'));
  });
  it('a gesture for another form or an old one arms nothing', () => {
    noteUserInput(trusted('click', $('search')));
    expect(submit()).toBeNull();
    const now = vi.spyOn(performance, 'now').mockReturnValue(10_000);
    noteUserInput(trusted('click', $('go')));
    now.mockReturnValue(10_000 + SUBMIT_GESTURE_MS + 1);
    expect(submit()).toBeNull();
  });
});
