#!/usr/bin/env bash
# PreToolUse(Bash) hook: wrap noisy commands (installs, builds, test runs) so
# only errors, failures and the final summary reach the context. The full log
# is kept on disk. Short output and every other command are left untouched.
set -u
input=$(cat)
command -v jq >/dev/null || exit 0

cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
bg=$(jq -r '.tool_input.run_in_background // false' <<<"$input")
[ -n "$cmd" ] || exit 0
[ "$bg" = "true" ] && exit 0

# Leave alone: pipes, redirects, chains beyond a leading "cd x &&", multi-line,
# already-filtered or already-quiet commands.
rest=$cmd
rest=$(sed -E 's/^cd +[^ ;&|]+ *&& *//' <<<"$rest")
case $rest in *$'\n'*|*'|'*|*'>'*|*'<'*|*';'*|*'&'*|*'$('*|*'`'*) exit 0 ;; esac
case $rest in *--silent*|*" -q "*|*--quiet*|*quiet-output*) exit 0 ;; esac

# Noisy command families (matched at the start of the simple command).
noisy='(npm|pnpm|yarn|bun) +(install|i|ci|add|update|run +(build|test|e2e|check|lint|typecheck|tauri)[^ ]*|test|build|exec +playwright +test)'
noisy+='|npx +(playwright +test|vitest|tsc|vite +build|tauri +build)'
noisy+='|(vitest|playwright +test|jest|tsc|vite +build)'
noisy+='|cargo +(build|test|check|clippy|install|fetch)'
noisy+='|(pip3?|python3? +-m +pip) +install|uv +(pip +install|sync)|poetry +install'
noisy+='|(apt|apt-get) +(install|update|upgrade)|brew +(install|upgrade)'
noisy+='|go +(build|test|install)|mvn |gradle |\./gradlew|make( |$)|docker +(build|pull)'
grep -Eq "^($noisy)" <<<"$rest" || exit 0

b64=$(printf '%s' "$cmd" | base64 -w0)
wrapped='__f=$(mktemp /tmp/quiet-output.XXXXXX.log); '
wrapped+="bash -c \"\$(printf %s $b64 | base64 -d)\" </dev/null >\"\$__f\" 2>&1; __rc=\$?; "
wrapped+="tr '\\r' '\\n' <\"\$__f\" | sed -E 's/\\x1b\\[[0-9;?]*[A-Za-z]//g' >\"\$__f.txt\"; "
wrapped+='__n=$(wc -l <"$__f.txt"); '
wrapped+='if [ "$__n" -le 40 ]; then cat "$__f.txt"; else '
wrapped+='if [ "$__rc" -ne 0 ]; then echo "--- errors/failures (first 60) ---"; '
wrapped+="grep -Eai '(^|[^a-z])(error|fail(ed|ure|ing)?|panic|fatal|✗|✘|×|cannot|not found|ERR!|assert)' \"\$__f.txt\" | head -60; fi; "
wrapped+='echo "--- last 15 lines of $__n ---"; tail -n 15 "$__f.txt"; fi; '
wrapped+='echo "[quiet-output] exit=$__rc; full log: $__f.txt"; exit $__rc'

jq -n --argjson ti "$(jq '.tool_input' <<<"$input")" --arg c "$wrapped" \
  '{hookSpecificOutput:{hookEventName:"PreToolUse",updatedInput:($ti + {command:$c})}}'
