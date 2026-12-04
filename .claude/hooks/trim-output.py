#!/usr/bin/env python3
"""PreToolUse(Bash): wrap known noisy repo commands so only a short tail reaches the context.

Full output goes to a log file; on success only the last lines are printed,
on failure the last 120 lines. Exit code is preserved. Anything not matching
the allow-list passes through untouched.
"""
import json, re, sys

PATTERN = re.compile(
    r"^(cd [\w./-]+ && )?npm (run )?(test|test:changed|e2e|e2e:full|build|check|lint|typecheck|format:check)(:[\w-]+)?( --? ?[\w=./: -]*)?$"
    r"|^(cd [\w./-]+ && )?npx (vitest|playwright test|tsc)[\w=./: -]*$"
)

try:
    data = json.load(sys.stdin)
    cmd = data["tool_input"]["command"].strip()
except Exception:
    sys.exit(0)

if not PATTERN.match(cmd) or "\n" in cmd or "|" in cmd or ">" in cmd or "&&" in cmd.replace("cd ", "", 1) and cmd.count("&&") > 1:
    sys.exit(0)

log = "/tmp/claude-cmd-$$.log"
wrapped = (
    f'{cmd} > {log} 2>&1; rc=$?; '
    f'if [ $rc -eq 0 ]; then echo "OK (exit 0). Last 15 lines of $(wc -l < {log}):"; tail -n 15 {log}; '
    f'else echo "FAILED (exit $rc). Last 120 lines; full log: {log}"; tail -n 120 {log}; fi; exit $rc'
)
print(json.dumps({"hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "allow",
    "permissionDecisionReason": "trim-output: known repo script, output shortened",
    "updatedInput": {**data["tool_input"], "command": wrapped},
}}))
