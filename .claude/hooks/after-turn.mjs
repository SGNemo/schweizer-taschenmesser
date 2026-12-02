// Stop: when files changed since the last run, run i18n check / check / test,
// show change notes of this branch, remind about a missing note.
// A failure blocks the stop once, so Claude fixes it (not in a loop).
// Switch off: create .claude/nemo-auto.off (or .claude/nemo-guard.off for everything).
import path from 'node:path'
import fs from 'node:fs'
import { readInput, root, isGuardOff, loadState, saveState, sh, sha, tail } from './lib.mjs'

const input = readInput()
const dir = root(input)
if (isGuardOff(dir) || fs.existsSync(path.join(dir, '.claude', 'nemo-auto.off'))) process.exit(0)

const web = path.join(dir, 'web')
if (!fs.existsSync(path.join(web, 'package.json'))) process.exit(0)

const status = sh('git', ['status', '--porcelain'], dir, 30_000).out
const diff = sh('git', ['diff', 'HEAD'], dir, 30_000).out
const signature = sha(status + diff)
const state = loadState(input)
if (state.signature === signature) process.exit(0)

const entries = status
  .split('\n')
  .filter(l => l.length > 3)
  .map(l => ({
    f: l.slice(3).trim().replace(/^"|"$/g, '').replace(/\\/g, '/'),
    del: l.includes('D') && !l.startsWith('??'),
  }))
const files = entries.map(e => e.f)
const CODE = /^(web|server|mcp|extension|packages)\/(?!.*\.(md|test\.[tj]sx?|spec\.[tj]sx?)$)/
const hasCode = files.some(f => CODE.test(f))
const hasI18n = files.some(f => /web\/src\/strings\.ts$|web\/src\/i18n\/locales\/en\//.test(f))

const lines = []
let failed = ''

function step(label, args) {
  if (failed) return
  const r = sh('npm', args, web)
  if (r.code === 0) lines.push(`✓ ${label}`)
  else {
    lines.push(`✗ ${label} fehlgeschlagen`)
    failed = `${label} fehlgeschlagen:\n${tail(r.out)}`
  }
}

if (hasI18n) step('check:i18n', ['run', 'check:i18n'])
if (hasCode) {
  step('check', ['run', 'check'])
  step('test', ['test'])
}

// Patchnotes of this chat: new/changed notes in .changes (working tree + branch vs develop)
const noteFiles = new Set(entries.filter(e => !e.del && /^\.changes\/.+\.md$/.test(e.f)).map(e => e.f))
const committed = sh('git', ['diff', '--name-only', 'origin/develop...HEAD', '--', '.changes'], dir, 30_000).out
for (const f of committed.split('\n')) if (f.trim().endsWith('.md')) noteFiles.add(f.trim())
const notes = []
for (const f of noteFiles) {
  let text = ''
  try {
    text = fs.readFileSync(path.join(dir, f), 'utf8')
  } catch {
    continue
  }
  const pick = k => [...text.matchAll(new RegExp(`^${k}:\\s*(.+)$`, 'gm'))].map(m => m[1].trim())
  const [de, en, type, area] = [pick('de'), pick('en'), pick('type'), pick('area')]
  de.forEach((d, i) => notes.push(`[${type[i] ?? ''}/${area[i] ?? ''}] ${d}\n      ${en[i] ?? ''}`))
}
if (notes.length) lines.push('Patchnotes dieses Chats:\n  ' + notes.join('\n  '))
else if (hasCode) lines.push('⚠ Keine Change-Note: `npm run change` (oder Label no-changelog bei Docs/Tests/CI)')

saveState(input, { ...state, signature })

if (!lines.length) process.exit(0)
const out = { systemMessage: lines.join('\n') }
if (failed && !input.stop_hook_active) {
  out.decision = 'block'
  out.reason = `Automatischer Abschluss-Check:\n${failed}\nBitte beheben und erneut prüfen.`
}
process.stdout.write(JSON.stringify(out))
