/** Builds the `ConnectorContext` a connector works with: platform fetch, tokens, secrets, redaction. */
import { getPlatform } from '@/core/platform';
import { fetchPublic as publicFetch, PublicFetchError } from '@/core/net/fetchPublic';
import { refreshTokens } from './oauth';
import { redactWith } from './redact';
import { ConnectorError, type ConnectorContext, type ConnectorDef } from './types';

export const secretName = (id: string, name: string) => `oauth:${id}:${name}`;
/**
 * Key of one login: the connector id for the first account (existing keystore entries stay valid),
 * `<id>#<accountId>` for additional ones. Client id/secret always belong to the connector itself.
 */
export const accountKey = (id: string, accountId?: string) =>
  accountId ? `${id}#${accountId}` : id;
export const connectorSecret = (id: string, name: string) => `connector:${id}:${name}`;

/** Access tokens live in memory only (they expire within an hour anyway). */
const tokenCache = new Map<string, { token: string; expiresAt: number }>();
/**
 * Refreshes in flight, per login. Parallel callers (several widgets, a sync, a 401 retry) share one
 * token request; providers that rotate refresh tokens would otherwise reject the second use.
 */
const refreshing = new Map<string, Promise<string>>();

export function forgetAccessToken(id: string): void {
  tokenCache.delete(id);
}

export async function loadClient(id: string, accountId?: string) {
  const { secrets } = getPlatform();
  return {
    clientId: await secrets.get(secretName(id, 'client-id')),
    clientSecret: await secrets.get(secretName(id, 'client-secret')),
    refreshToken: await secrets.get(secretName(accountKey(id, accountId), 'refresh')),
  };
}

export function createContext(
  def: ConnectorDef,
  now: () => number = Date.now,
  accountId?: string,
): ConnectorContext {
  const key = accountKey(def.id, accountId);
  const platform = getPlatform();
  const literals: (string | undefined)[] = [];
  const redact = (text: string) => redactWith(text, literals);

  async function accessToken(opts?: { refresh?: boolean }): Promise<string> {
    const cached = opts?.refresh ? undefined : tokenCache.get(key);
    if (cached && cached.expiresAt - 60_000 > now()) return cached.token;
    const running = refreshing.get(key);
    if (running) return running;
    const pending = refresh().finally(() => refreshing.delete(key));
    refreshing.set(key, pending);
    return pending;
  }

  async function refresh(): Promise<string> {
    if (!def.oauth) throw new ConnectorError('unsupported', 'no oauth');
    const { clientId, clientSecret, refreshToken } = await loadClient(def.id, accountId);
    literals.push(clientId, clientSecret, refreshToken);
    if (!clientId || !refreshToken) throw new ConnectorError('expired', 'not signed in');
    const tokens = await refreshTokens(
      { fetch: platform.fetch, endpoints: def.oauth, clientId, clientSecret },
      refreshToken,
    );
    tokenCache.set(key, {
      token: tokens.accessToken,
      expiresAt: now() + tokens.expiresIn * 1000,
    });
    // Google may rotate the refresh token; keep the newest one.
    if (tokens.refreshToken && tokens.refreshToken !== refreshToken)
      await platform.secrets.set(secretName(key, 'refresh'), tokens.refreshToken);
    return tokens.accessToken;
  }

  async function fetchPublic(url: string, init?: RequestInit): Promise<Response> {
    try {
      return await publicFetch(url, init);
    } catch (e) {
      if (e instanceof PublicFetchError)
        throw new ConnectorError(
          e.code === 'timeout' || e.code === 'aborted' ? 'network' : e.code,
          e.code === 'no-proxy' ? 'no sync server' : redact(e.message),
        );
      throw e;
    }
  }

  return {
    fetch: platform.fetch,
    accessToken,
    fetchPublic,
    secrets: {
      get: (name) => platform.secrets.get(connectorSecret(def.id, name)),
      has: (name) => platform.secrets.has(connectorSecret(def.id, name)),
      set: (name, value) => platform.secrets.set(connectorSecret(def.id, name), value),
      delete: (name) => platform.secrets.delete(connectorSecret(def.id, name)),
    },
    redact,
    accountId,
  };
}
