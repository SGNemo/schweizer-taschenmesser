**English** | [Deutsch](development.de.md)

# Development: running the app locally

## App (`web/`)

Requirement: Node.js ≥ 26 (see `.nvmrc`).

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

| Command | Purpose |
|---|---|
| `npm run build && npm run preview` | production build on http://localhost:4173 |
| `npm run lint` / `npm run typecheck` | static checks |
| `npm test` | unit and component tests (Vitest) |
| `npm run e2e` | the pull-request set: a quick smoke run of the app, then the multi-device sync tests with a real server |
| `npm run e2e:full` | all end-to-end tests: `e2e:app` (Playwright, desktop + "Pixel 7", including an accessibility check with axe-core), then `e2e:sync` |
| `npm run e2e:app` / `npm run e2e:sync` | app tests only / sync tests only |
| `npx playwright test e2e/<name>.spec.ts` | one spec |
| `npm run gen:module -- <id> "<Name>"` | create a new module from the template |

For the E2E tests Playwright needs a Chromium. If you already have one (or one is provided, e.g. `/opt/pw-browsers/chromium`, which is used automatically), point `PW_CHROMIUM_PATH` at it and skip the download; otherwise `npx playwright install chromium` fetches one.
The sync tests start the server from `../server` themselves (install its dependencies there first with `npm install`).

More: [`ARCHITECTURE-MAP.md`](../ARCHITECTURE-MAP.md), [`HOW-TO.md`](../HOW-TO.md), [`../CONTRIBUTING.md`](../../CONTRIBUTING.md).
