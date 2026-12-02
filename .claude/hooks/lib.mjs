// Shared helpers for the Nemo hooks. Plain Node, no dependencies, cross-platform.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'

export function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}')
  } catch {
    return {}
  }
}

export function root(input) {
  return process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd()
}

export function isGuardOff(dir) {
  return fs.existsSync(path.join(dir, '.claude', 'nemo-guard.off'))
}

export function statePath(input) {
  const id = String(input.session_id || 'x').replace(/[^\w-]/g, '')
  return path.join(os.tmpdir(), `nemo-hooks-${id}.json`)
}

export function loadState(input) {
  try {
    return JSON.parse(fs.readFileSync(statePath(input), 'utf8'))
  } catch {
    return {}
  }
}

export function saveState(input, state) {
  try {
    fs.writeFileSync(statePath(input), JSON.stringify(state))
  } catch {}
}

export function sh(cmd, args, cwd, timeoutMs = 600_000) {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    timeout: timeoutMs,
    shell: process.platform === 'win32', // npm.cmd on Windows
    maxBuffer: 32 * 1024 * 1024,
  })
  return { code: r.status ?? -1, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

export const sha = s => createHash('sha1').update(s).digest('hex')
export const tail = (s, n = 25) => s.trim().split('\n').slice(-n).join('\n')
