#!/usr/bin/env bash
set -euo pipefail

export PATH="/Users/lkuzan/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

REPO_DIR="/Users/lkuzan/dev/lev/qrim"
PROMPT_FILE="$REPO_DIR/scripts/automation/opencode-prompt.txt"
LOG_DIR="/Users/lkuzan/.local/state/qrim-opencode-runner"
LOCK_DIR="/tmp/qrim-runner.lock"
OPENCODE_ENV="/Users/lkuzan/.config/opencode/.env"
mkdir -p "$LOG_DIR"

LOG_FILE="$LOG_DIR/$(date '+%Y-%m-%d_%H-%M-%S').log"
exec > >(tee -a "$LOG_FILE") 2>&1

echo "=== Qrim OpenCode runner started at $(date -Iseconds) ==="

# Let qrim-daily-runner.sh acquire the lock first when both fire at 09:00
sleep 3

if [ -f "$OPENCODE_ENV" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$OPENCODE_ENV"
  set +a
fi

if [ -z "${GOOGLE_GENERATIVE_AI_API_KEY:-}" ] && [ -z "${GEMINI_API_KEY:-}" ]; then
  LOADED_KEY="$(/bin/zsh -lc 'printf %s "${GOOGLE_GENERATIVE_AI_API_KEY:-${GEMINI_API_KEY:-}}"' 2>/dev/null || true)"
  if [ -z "$LOADED_KEY" ]; then
    LOADED_KEY="$(/bin/zsh -c 'source "$HOME/.zshrc" >/dev/null 2>&1 || true; printf %s "${GOOGLE_GENERATIVE_AI_API_KEY:-${GEMINI_API_KEY:-}}"' 2>/dev/null || true)"
  fi
  if [ -n "$LOADED_KEY" ]; then
    export GEMINI_API_KEY="$LOADED_KEY"
    export GOOGLE_GENERATIVE_AI_API_KEY="$LOADED_KEY"
  fi
fi

if [ -z "${GOOGLE_GENERATIVE_AI_API_KEY:-}" ] && [ -n "${GEMINI_API_KEY:-}" ]; then
  export GOOGLE_GENERATIVE_AI_API_KEY="$GEMINI_API_KEY"
fi
if [ -z "${GEMINI_API_KEY:-}" ] && [ -n "${GOOGLE_GENERATIVE_AI_API_KEY:-}" ]; then
  export GEMINI_API_KEY="$GOOGLE_GENERATIVE_AI_API_KEY"
fi

if [ -z "${GEMINI_API_KEY:-}" ] && [ -z "${GOOGLE_GENERATIVE_AI_API_KEY:-}" ]; then
  echo "Missing GEMINI_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY (set in ~/.config/opencode/.env or ~/.zshrc); aborting OpenCode run."
  exit 1
fi

HAVE_LOCK=0
cleanup() {
  if [ "$HAVE_LOCK" -eq 1 ]; then
    rm -rf "$LOCK_DIR"
  fi
}
trap cleanup EXIT

# Wait up to 50 minutes for qrim-daily-runner.sh to finish
WAITED=0
while ! mkdir "$LOCK_DIR" 2>/dev/null; do
  LOCK_PID=""
  if [ -f "$LOCK_DIR/pid" ]; then
    LOCK_PID=$(cat "$LOCK_DIR/pid" 2>/dev/null || true)
  fi
  if [ -n "$LOCK_PID" ] && ! kill -0 "$LOCK_PID" 2>/dev/null; then
    echo "Removing stale lock held by dead PID $LOCK_PID."
    rm -rf "$LOCK_DIR"
    continue
  fi
  if [ "$WAITED" -ge 3000 ]; then
    echo "Timed out waiting for repo lock; aborting."
    exit 1
  fi
  sleep 5
  WAITED=$((WAITED + 5))
done
echo $$ > "$LOCK_DIR/pid"
HAVE_LOCK=1

# Wait up to 45s for network connectivity
NET_OK=0
for _ in $(seq 1 15); do
  if nc -z -w 2 generativelanguage.googleapis.com 443 >/dev/null 2>&1; then
    NET_OK=1
    break
  fi
  sleep 3
done

if [ "$NET_OK" -ne 1 ]; then
  echo "Network unavailable; aborting OpenCode run."
  exit 1
fi

cd "$REPO_DIR"

if [ ! -f "$PROMPT_FILE" ]; then
  echo "Prompt file not found at $PROMPT_FILE; aborting."
  exit 1
fi

# Skip calling the API if the PM queue has no work for opencode
if bun run pm:next --agent=opencode --json 2>/dev/null | grep -q '"action": *"idle"'; then
  echo "pm:next reports idle for opencode; skipping."
  OC_EXIT=0
else
  MODEL="${OPENCODE_MODEL:-google/gemini-3.8-flash}"
  PROMPT="$(cat "$PROMPT_FILE")"

  set +e
  /opt/homebrew/bin/opencode run \
    --standalone \
    --auto \
    --model "$MODEL" \
    --title "Qrim minor task runner" \
    "$PROMPT"
  OC_EXIT=$?
  set -e
  echo "=== opencode exited with code $OC_EXIT at $(date -Iseconds) ==="
fi

rm -rf "$LOCK_DIR"
HAVE_LOCK=0

if pgrep -f "qrim-daily-runner\.sh" >/dev/null 2>&1; then
  echo "Antigravity runner is active; skipping sleep."
  exit "$OC_EXIT"
fi

# Sleep back only if user has been idle for >= 180s (unattended wake)
IDLE_NS=$(ioreg -c IOHIDSystem | awk '/HIDIdleTime/ {print $NF; exit}')
IDLE_SEC=$(( ${IDLE_NS:-0} / 1000000000 ))

if [ "$IDLE_SEC" -ge 180 ]; then
  echo "User idle (${IDLE_SEC}s >= 180s); putting Mac back to sleep."
  pmset sleepnow
else
  echo "User active (idle ${IDLE_SEC}s < 180s); skipping sleep."
fi

exit "$OC_EXIT"
