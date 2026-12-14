# Hosted web app (public PWA)

The PWA of the latest **stable** release, served by Cloudflare Pages at a public address, so people without Windows or Android (iPhone, Mac, Linux, Chromebook) can use Nemo and install it from the browser. Workflow: `.github/workflows/web-app.yml`; headers: `web/deploy/pages/`. A second address carries `develop` for testing (see "Dev web app").

## How it works
- **What is deployed:** always `releases/latest` (stable tag), built like any stable PWA (`npm run build`, no `VITE_RELEASE_CHANNEL`, so no seed data). Never `develop`: the web app keeps its data in the browser, and a Dexie version cannot be rolled back, so untested schema changes must not reach the public origin.
- **When:** after every successful `Release` run (the release itself is created with `GITHUB_TOKEN`, which fires no `release` event), on a push to `develop` that changes the workflow or `web/deploy/pages/**` (first deploy after merging), and by hand (Actions → "Web app (hosted PWA)" → Run; optional input: an older tag, which goes to the `preview` branch alias, not production). `workflow_run` and the button only work once the file is on `main` (next release merge); until then the `develop` push is the way in.
- **Headers:** `web/deploy/pages/_headers` = the desktop CSP (`tauri.conf.json`) without the IPC origins, plus `frame-ancestors 'none'`, HSTS, nosniff, no referrer; `connect-src` allows `https:` (AI providers, sync servers, connectors are user-chosen) and plain http only to loopback. `add-headers.mjs` appends the sha256 of each inline script (the theme script in `index.html`) at deploy time, as Tauri does. `sw.js` is never cached, `/assets/*` is immutable, everything else revalidates. `src/pwa/hostingHeaders.test.ts` pins all of this.
- **Routing:** Pages serves `index.html` for unknown paths as long as `dist/` has no top-level `404.html` (the workflow checks it), so deep links (`/todos`, share target, shortcuts) work.
- **Two jobs:** `build` resolves the tag to its commit SHA once (no TOCTOU), installs and builds without any secret; `deploy` (environment `web-app`) only downloads the files and runs `wrangler pages deploy`.
- **Without setup** the deploy job ends with a notice and uploads nothing.

## One-time setup (maintainer; assumptions marked)
1. Cloudflare → Workers & Pages → Create → Pages → **Direct Upload** (not "Connect to Git": the site project uses that, this one is filled by the workflow) → project name `nemo-app` (*assumption*; another name → repo variable `PAGES_PROJECT`), production branch `main`. Upload any placeholder folder once if the dashboard insists.
2. API token: My Profile → API Tokens → Create → custom token, permission **Account · Cloudflare Pages · Edit**, only this account. Account ID: dashboard sidebar.
3. GitHub → Settings → Environments → `web-app` (created by the first run, or create it) → secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. Optional: required reviewer on the environment = a click before each deploy.
4. Pages project → Custom domains → `app.nemo-adhd-helper.online` (chosen by the maintainer 2026-12-13; DNS at Cloudflare creates the CNAME, otherwise `CNAME app → <project>.pages.dev` as the dashboard shows it, which may carry a suffix).
5. Deploy: until the workflow is on `main`, re-run its last `develop` run (Actions → run → "Re-run all jobs"; secrets are read at re-run time), later the Run button. Open the address, check that "Installieren" works and the About page shows the release version.
6. Website button "Im Browser öffnen", the iPhone section on `/install` and the address in `docs/user/installation*.md` come with the follow-up PR (draft until the address answers; the site's link check fails on a dead address). `WEB_APP_URL` in `site/src/config.js`.

## Dev web app (`web-app-dev.yml`)
- Every push to `develop` that changes the app (`web/` without `src-tauri/`, `packages/`, change notes) is built with `VITE_RELEASE_CHANNEL=dev` (Dev badge, test data on an empty install, manifest name "Nemo Dev") and uploaded to the **`develop` branch** of the same Pages project: `https://develop.<project>.pages.dev`. No CI gate, newer pushes cancel older uploads; same headers plus `X-Robots-Tag: noindex`.
- Own address = own data: dev and stable never share storage, and a dev schema change cannot touch stable data. Moving data: backup or sync.
- Optional own name `dev.nemo-adhd-helper.online` (Cloudflare's "custom domain for a branch"): Pages project `nemo-app` → Custom domains → Set up a domain → `dev.nemo-adhd-helper.online` → Activate; then DNS → Records → edit the new `dev` CNAME → target `develop.nemo-app.pages.dev` (instead of `nemo-app.pages.dev`), proxied. Without the second step the name would show the stable app.

## Operate
- **Rollback:** Pages project → Deployments → an older production deployment → "Rollback". Or run the workflow with an older tag (lands on `preview`, then promote in the dashboard).
- **Never change the address** once people use it: storage is per origin, a new address starts empty (move via backup or sync).
- **Limits of the web app:** no automatic backups (`user/backup.md`), no local model, no desktop-only modules (`manifest.platforms`); some AI providers refuse browser requests (CORS, see STATUS); notifications on iPhone only for Home Screen web apps (iOS 16.4+). Safari may delete data of sites not opened for 7 days; Home Screen web apps are exempt. Installation guide for users: [user/installation.md](../user/installation.md).
