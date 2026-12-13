**English** | [Deutsch](sync.de.md)

# Sync

## On your home network with your PC (no server needed)

The Windows app can be the sync point itself. Phone and PC sync as soon as both are on the same Wi-Fi and Nemo runs on the PC.

1. **PC:** _Settings → Sync & backup → Pair a device_. A QR code appears (the first time Windows asks whether Nemo may be reachable on private networks: choose _Allow_). If Windows treats your network as public, Nemo shows no code but the way to switch it to _Private_; the code then appears by itself.
2. **Phone:** _Settings → Sync & backup → Pair with PC_, allow the camera, scan the code.
3. Both show the same 6-digit code. On the PC: _Pair_.

Nothing is typed. The data stays end-to-end encrypted; the PC only accepts connections on your home network (never on public networks) and only paired devices get in. On the PC you see the paired devices and can unpair each one; _More settings_ has _Renew key_ and _Turn off home-network sync_. The phone syncs when the app is opened or comes to the front; syncing with the app fully closed is not built yet. If the PC gets a new address on your home network (for example after a new router), the phone keeps waiting: unpair on the phone and pair again.

Your own server (below) still works: on the desktop and the phone it sits folded under _Own server (advanced)_. One way per device: disconnect one before using the other. A device on your own server offers _Switch from server to home network_: it saves a backup first, lists the devices the server still knows (each can be locked there – they keep syncing through the server until you switch them too), then disconnects; your data stays on the device, and you pair as usual.

## Your own sync server

A small Node server (Fastify + SQLite) with token authentication. Per field it only stores the value with the
greatest timestamp ("last change wins"); merging happens in the app. Run it in your LAN or via
Tailscale.

## With Docker (recommended, also for a NAS)

```bash
cd server
cp .env.example .env            # set SYNC_TOKEN (at least 16 characters)
docker compose up -d --build
```

The image also builds the PWA and serves it: the app is then reachable at `http://<host>:8787`. The
data lives in the volume `sync-data`.

Generate a token:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

## Without Docker (for example on a Windows PC)

```bash
cd web && npm install && npm run build          # optional: serve the PWA as well
cd ../server && npm install && npm run build
# PowerShell:
$env:SYNC_TOKEN = "<your-token>"; $env:WEB_DIR = "../web/dist"; npm start
# bash:
SYNC_TOKEN=<your-token> WEB_DIR=../web/dist npm start
```

## Configuration (environment variables)

| Variable                     | Meaning                                                                                                                                                                      | Default                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `SYNC_TOKEN` / `SYNC_TOKENS` | access token(s), at least 16 characters, several comma-separated. **Required**                                                                                               | –                                          |
| `PORT`, `HOST`               | server address                                                                                                                                                               | `8787`, `0.0.0.0`                          |
| `DB_PATH`                    | SQLite file                                                                                                                                                                  | `./data/sync.db` (Docker: `/data/sync.db`) |
| `WEB_DIR`                    | built PWA (`web/dist`), served with SPA fallback                                                                                                                             | off                                        |
| `CORS_ORIGINS`               | allowed origins, comma-separated (`*` = all). Needed only when the PWA is opened from another address than the server; the bundled PWA and the Windows/Android app need none | off                                        |
| `RATE_LIMIT`                 | requests per minute and address (whole number ≥ 1, else the server does not start)                                                                                           | `600`                                      |
| `AUTH_FAILURE_LIMIT`         | failed logins per address and minute before it is blocked (whole number ≥ 1)                                                                                                 | `20`                                       |
| `TRUST_PROXY`                | `true` only behind your own reverse proxy: limits then count the real client address from `X-Forwarded-For`                                                                  | `false`                                    |
| `BIND_ADDRESS`               | Docker only: address the port is published on (`127.0.0.1` = only this machine)                                                                                              | all addresses                              |
| `BACKUP_DIR`                 | backup only (`node dist/backup-cli.js`): folder for the copies                                                                                                               | `./data/backups`                           |
| `BACKUP_KEEP`                | backup only: how many copies are kept                                                                                                                                        | `7`                                        |

`PORT` must be a whole number from 1 to 65535. A wrong number (for example `RATE_LIMIT=6OO`) stops the
start with a message that names the variable.

Behind your own reverse proxy (nginx, Caddy …), allow request bodies of at least 8 MB (nginx:
`client_max_body_size 8m;`, its default is 1 MB). With a lower limit, a large entry stays only on its
device, and in the browser app a refused request can look like a network error that holds up syncing.

## On the go: Tailscale and HTTPS

A PWA opened via **HTTPS** may not talk to a plain `http://` server (mixed content), and service
worker/installation need HTTPS. Easiest: share the server (which serves the PWA too) via Tailscale,
so phone and PC use the same HTTPS address:

```bash
tailscale serve --bg 8787       # depending on your Tailscale version; enable HTTPS certificates in the tailnet
# → https://<device>.<tailnet>.ts.net
```

With Docker, set `BIND_ADDRESS=127.0.0.1` in `.env` as well: the server then answers only on this
machine (and through Tailscale), not unencrypted in the LAN; connect only through the Tailscale address then.

Open this address on your phone and PC, install the PWA from there and connect in the settings under
**Sync** (the address is suggested automatically). In the LAN without HTTPS, sync works
if the app itself was opened via `http://` (or `localhost`).

## Push notifications (optional)

Without push, reminders only appear while the app is open. With **Web Push** your sync server sends them even when the app
is closed (Windows/Android Chrome/Edge; needs HTTPS, for example via Tailscale, and a browser with a push service). Turn it on:
_Settings → Notifications → Enable push_ (the app must be connected to the sync server).

- The app uploads the upcoming notifications of the next 14 days (time, title, text) to the server and keeps them current;
  the server sends them on time through the browser's push service (Google/Mozilla/Microsoft only see encrypted messages).
- With **end-to-end encryption**, title and text are encrypted for the server as well (the service worker decrypts them).
- The server generates the VAPID keys on first start and stores them in the database; optionally `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (see `server/.env.example`). The button "Send test via server" checks the whole chain.
- A device that has the app open shows the notification only once (same day as the local reminder).

## Connecting in the app

_Settings → Sync & backup_: enter server address and token, optionally turn on **end-to-end encryption** with
a passphrase (at least 12 characters, ideally several words); encryption is preselected on the first
connection. The app then syncs on start, every minute, after local
changes and when it comes back online/visible; the status is shown in the settings and as an icon at the top.

- **Encryption:** values are encrypted on the device with AES-256-GCM (key derived from the passphrase with
  Argon2id, 64 MiB memory, 3 passes; the parameters are stored with the salt on the server). The server sees collection, record ID, field name and timestamp, **not** the content.
  Further devices join with the same passphrase. Without the passphrase the data **cannot** be recovered.
  When encryption is set up on a current server, it also binds each value to its timestamp, so the server
  cannot play back old values; every device then needs the current app version – an older one only reports
  a server error until it is updated.
  Encryption can only be turned on for an empty server; if the server already holds plain-text data,
  the app offers to reset it (this deletes all server data; the devices then upload their data again).
  The app versions each device reports when it connects do not count as data here; they stay readable on the server.
- **Credentials** (token, keys) stay local in the browser's database, are never synced and never
  written into a backup. One exception: when you pair a device for home-network sync, the data key goes
  once, encrypted, to that device.
- **New or reset server:** the app detects this and uploads all local data.
- **Disconnect** only stops sync on this device; local data stays.
- **Devices:** every device gets its own token. Under _Devices_ any connected device can **block** another one
  (for example a lost phone). **Allow again** undoes it and needs the server token (`SYNC_TOKEN`), which is
  used once and not stored; a blocked device that connects again with the server token is allowed again too.
  The allowed device syncs again at its next start or with _Sync now_.

Backups (file, encrypted, automatic): [Backup](backup.md).
