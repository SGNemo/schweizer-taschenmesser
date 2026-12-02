# Nemo Claude-Code-Mods

Zwei Mods: `limit-guard` (Limit/Token-Wächter) und `nemo-helper` (Projekt-Pane, Regel-Wächter, Befehle).

## Wohin packen

Entpacke das Zip und lege den Ordner `claude-mods` an einen festen Ort außerhalb des Repos oder, für den späteren Branch, ins Repo:

    schweizer-taschenmesser/tools/claude-mods/        <- dieser Ordner
        .claude-plugin/marketplace.json
        limit-guard/
        nemo-helper/

(`tools/claude-mods/` ist nur ein Vorschlag; im Repo gibt es bereits `tools`-Ordner unter `web/src`, prüfe vorher, dass der Pfad frei ist. Nicht in `.claude/` legen, wenn du sie nicht automatisch für alle laden willst.)

## Variante A: nur für eine Session testen (empfohlen zum Start)

    claude --plugin-dir /PFAD/claude-mods/limit-guard --plugin-dir /PFAD/claude-mods/nemo-helper

Wirkt nur für diese Session. Änderungen an den Dateien lädt Claude Code live nach.
Wenn du Claude Code aus der Desktop-App startest (kein Flag möglich): Umgebungsvariable setzen, Pfade mit `;` (Windows) oder `:` (Mac/Linux) trennen:

    CLAUDE_CODE_PLUGIN_DIRS=/PFAD/claude-mods/limit-guard:/PFAD/claude-mods/nemo-helper

## Variante B: dauerhaft installieren

Im Claude-Code-Prompt:

    /plugin marketplace add /PFAD/claude-mods
    /plugin install limit-guard@nemo-mods
    /plugin install nemo-helper@nemo-mods

Danach `/reload-plugins`. Nach Änderungen an den Mod-Dateien ebenfalls `/reload-plugins`.

## Prüfen

    claude plugin validate /PFAD/claude-mods/limit-guard
    claude plugin validate /PFAD/claude-mods/nemo-helper

Dann im Chat: `/limit-guard`, `/nemo`, `/nemo-helper:nemo-start`. Das Band über dem Prompt gehört zu limit-guard.

## Später in einen Branch

    git switch -c chore/claude-mods develop
    # Ordner nach tools/claude-mods/ kopieren
    git add tools/claude-mods && git commit -m "chore: add Claude Code mods"

Keine Secrets in den Mods; sie enthalten keine. Docs/Tooling-only: PR-Label `no-changelog`.

## Hinweise

- `nemo-helper` führt nach Code-Änderungen automatisch `npm run check` und `npm test` in `web/` aus (Schalter im Pane). Es braucht ein Repo mit `web/package.json`.
- Der Regel-Wächter blockiert u. a. Force-Push, Push auf main, Tags, Rebase; Schalter `/nemo-guard`.
- Beide Mods sind nur lokal validiert, nicht in deiner Umgebung getestet.
