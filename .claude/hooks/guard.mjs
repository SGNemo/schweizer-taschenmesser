// PreToolUse: blocks actions that break CLAUDE.md rules; read guard for big files.
// Exit 2 + stderr = blocked, the text goes to Claude. Switch off: create .claude/nemo-guard.off
import fs from 'node:fs'
import path from 'node:path'
import { readInput, root, isGuardOff, loadState, saveState } from './lib.mjs'

const input = readInput()
const dir = root(input)
if (isGuardOff(dir)) process.exit(0)

const tool = input.tool_name
const ti = input.tool_input || {}
const BIG_FILE = 80_000
const NO_GUARD = /\.(pdf|png|jpe?g|gif|webp|ipynb)$/i

const BASH_RULES = [
  [/git\s+push\b[^|;&]*(--force|--force-with-lease|\s-f\b)/, 'Kein Force-Push.'],
  [/git\s+push\b[^|;&]*\b(origin\s+)?(main|master)\b/, 'Nie auf main pushen.'],
  [/git\s+tag\b/, 'Tags/Releases nur durch den Maintainer.'],
  [/git\s+rebase\b/, '`develop` per Merge reinholen, kein Rebase.'],
  [/playwright\s+install/, 'Nie `playwright install`; Chromium liegt in /opt/pw-browsers/chromium.'],
  [/gh\s+pr\s+merge\b/, 'PRs nicht selbst mergen.'],
]

function violation(p, text) {
  p = p.replace(/\\/g, '/')
  const isTest = /\.(test|spec)\.[tj]sx?$|\/e2e\/|\/tests?\//.test(p)
  const isSrc = /(^|\/)web\/src\//.test(p) && !isTest
  if (isSrc && !/\/core\/time\//.test(p) && /\bDate\.now\(\)/.test(text))
    return '`Date.now()` in Logik verboten: `now()`/`today()` aus core/time/now.ts nutzen.'
  if (/(^|\/)web\/src\/modules\//.test(p) && !isTest && /from\s+['"]@\/core\/db\/db['"]/.test(text))
    return 'Module importieren nie `@/core/db/db`: Schreiben nur über `createRepo`.'
  if (isSrc && !/\/i18n\//.test(p) && /['"]de-DE['"]/.test(text))
    return 'Kein festes `de-DE`: Format über `core/i18n/format`.'
  if (/\.module\.css$/.test(p) && /#[0-9a-fA-F]{3,8}\b/.test(text))
    return 'Keine Hex-Farben in CSS-Modules: Tokens aus `ui/tokens.css`.'
  return undefined
}

function deny(msg) {
  process.stderr.write(`nemo-guard: ${msg} (aus: Datei .claude/nemo-guard.off anlegen)\n`)
  process.exit(2)
}

if (tool === 'Bash') {
  const hit = BASH_RULES.find(([re]) => re.test(ti.command || ''))
  if (hit) deny(hit[1])
} else if (tool === 'Edit' || tool === 'Write') {
  const why = violation(ti.file_path || '', ti.new_string ?? ti.content ?? '')
  if (why) deny(why)
} else if (tool === 'Read') {
  const partial = ti.offset !== undefined || ti.limit !== undefined || ti.pages || ti.allow_large
  if (!partial && ti.file_path && !NO_GUARD.test(ti.file_path)) {
    const abs = path.isAbsolute(ti.file_path) ? ti.file_path : path.join(dir, ti.file_path)
    let size = 0
    try {
      size = fs.statSync(abs).size
    } catch {}
    const state = loadState(input)
    const warned = state.warned || []
    if (size > BIG_FILE && !warned.includes(abs)) {
      saveState(input, { ...state, warned: [...warned, abs] })
      deny(
        `${ti.file_path} ist ${Math.round(size / 1024)} KB (~${Math.round(size / 4000)}k Tokens). ` +
          'Nutze Grep oder Read mit offset/limit. Brauchst du wirklich alles, wiederhole denselben Aufruf.',
      )
    }
  }
}
process.exit(0)
