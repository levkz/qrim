#!/usr/bin/env bash
set -euo pipefail

export PATH="/Users/lkuzan/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

REPO_DIR="/Users/lkuzan/dev/lev/qrim"
PROMPT_FILE="$REPO_DIR/scripts/automation/antigravity-prompt.txt"
LOG_DIR="/Users/lkuzan/.local/state/qrim-daily-runner"
LOCK_DIR="/tmp/qrim-runner.lock"
mkdir -p "$LOG_DIR"

LOG_FILE="$LOG_DIR/$(date '+%Y-%m-%d_%H-%M-%S').log"
exec > >(tee -a "$LOG_FILE") 2>&1

echo "=== Qrim daily runner (Antigravity) started at $(date -Iseconds) ==="

HAVE_LOCK=0
cleanup() {
  if [ "$HAVE_LOCK" -eq 1 ]; then
    rm -rf "$LOCK_DIR"
  fi
}
trap cleanup EXIT

# Acquire shared repo lock (wait up to 50 minutes)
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

# Wait up to 45s for network connectivity after wake
NET_OK=0
for _ in $(seq 1 15); do
  if nc -z -w 2 antigravity.google 443 >/dev/null 2>&1; then
    NET_OK=1
    break
  fi
  sleep 3
done

if [ "$NET_OK" -ne 1 ]; then
  echo "Network unavailable after wake; aborting run."
  exit 1
fi

cd "$REPO_DIR"

if [ ! -f "$PROMPT_FILE" ]; then
  echo "Prompt file not found at $PROMPT_FILE; aborting."
  exit 1
fi

# Skip calling the API if the PM queue reports idle for antigravity
if bun run pm:next --agent=antigravity --json 2>/dev/null | grep -q '"action": *"idle"'; then
  echo "pm:next reports idle for antigravity; skipping."
  AGY_EXIT=0
else
  PROMPT="$(cat "$PROMPT_FILE")"
  set +e
  /Users/lkuzan/.local/bin/agy -p "$PROMPT" \
    --model gemini-4-hydrogen \
    --effort medium \
    --sandbox \
    --dangerously-skip-permissions \
    --print-timeout 45m
  AGY_EXIT=$?
  set -e
  echo "=== agy exited with code $AGY_EXIT at $(date -Iseconds) ==="
fi

# Release lock before checking if OpenCode runner is waiting
rm -rf "$LOCK_DIR"
HAVE_LOCK=0

if pgrep -f "qrim-opencode-runner\.sh" >/dev/null 2>&1; then
  echo "OpenCode runner is active/waiting; skipping sleep."
  exit "$AGY_EXIT"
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

exit "$AGY_EXIT"
