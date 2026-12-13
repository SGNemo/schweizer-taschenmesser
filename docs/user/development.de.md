[English](development.md) | **Deutsch**

# Entwicklung: App lokal starten

## App (`web/`)

Voraussetzung: Node.js ≥ 26 (siehe `.nvmrc`).

```bash
cd web
npm install
npm run dev          # http://localhost:5173
```

| Befehl | Zweck |
|---|---|
| `npm run build && npm run preview` | Produktionsbuild auf http://localhost:4173 |
| `npm run lint` / `npm run typecheck` | Statische Prüfungen |
| `npm test` | Unit- und Komponententests (Vitest) |
| `npm run e2e` | Das Pull-Request-Set: ein kurzer Smoke-Lauf der App, danach die Multi-Geräte-Sync-Tests mit echtem Server |
| `npm run e2e:full` | Alle Ende-zu-Ende-Tests: `e2e:app` (Playwright, Desktop + „Pixel 7“, inkl. Barrierefreiheits-Prüfung mit axe-core), danach `e2e:sync` |
| `npm run e2e:app` / `npm run e2e:sync` | Nur App-Tests / nur Sync-Tests |
| `npx playwright test e2e/<name>.spec.ts` | Eine einzelne Spec |
| `npm run gen:module -- <id> "<Name>"` | Neues Modul aus dem Template erzeugen |

Für die E2E-Tests braucht Playwright einen Chromium. Hast du schon einen (oder ist einer bereitgestellt, z. B. `/opt/pw-browsers/chromium`, der automatisch genutzt wird), setze `PW_CHROMIUM_PATH` darauf und spar dir den Download; sonst lädt `npx playwright install chromium` einen herunter.
Die Sync-Tests starten den Server aus `../server` selbst (Abhängigkeiten dort vorher mit `npm install` installieren).

Weiter: [`ARCHITECTURE-MAP.md`](../ARCHITECTURE-MAP.md), [`HOW-TO.md`](../HOW-TO.md), [`../CONTRIBUTING.md`](../../CONTRIBUTING.md).
