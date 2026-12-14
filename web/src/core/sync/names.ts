/**
 * Secret-store name of the sync server token. The token lives in `getPlatform().secrets` and the
 * `_secrets.syncConfig` record keeps the rest (the service worker reads only the key from it): in the
 * apps the OS keystore (Windows Credential Manager, Android Keystore; S5), in the browser the
 * device-key store (AES-GCM with a non-extractable key; package B), so the token is never plain text
 * in IndexedDB.
 */
export const SYNC_TOKEN_SECRET = 'sync.token';
