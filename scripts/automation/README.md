# Daily Automation Runners

This directory is the **versioned source of truth** for Qrim's unattended macOS daily agent runners. Both runners use the GitHub Issues / GitHub Projects v2 workflow (`scripts/pm.ts`), never the legacy `docs/plan.md` checklist markers.

## Files

| File | Purpose |
| --- | --- |
| `qrim-daily-runner.sh` | Runs the Antigravity CLI (`agy`) for `tier:standard` and `tier:difficult` issues via `bun run pm:next --agent=antigravity --json`. Skips the API call when the queue reports `idle`. |
| `qrim-opencode-runner.sh` | Runs OpenCode (`opencode`) for `tier:minor` issues via `bun run pm:next --agent=opencode --json`. Skips the API call when the queue reports `idle`. |
| `antigravity-prompt.txt` | Prompt read directly by `qrim-daily-runner.sh`. |
| `opencode-prompt.txt` | Prompt read directly by `qrim-opencode-runner.sh`. |
| `com.qrim.daily-runner.plist` | macOS LaunchAgent (`09:00` daily) wrapping `qrim-daily-runner.sh` in `caffeinate -dimsu`. |
| `com.qrim.opencode-runner.plist` | macOS LaunchAgent (`09:00` daily) wrapping `qrim-opencode-runner.sh` in `caffeinate -dimsu`. |

## How It Works

1. **Wake schedule (`pmset`):** macOS wakes daily at `08:59:00` (`sudo pmset repeat wakeorpoweron MTWRFSU 08:59:00`).
2. **LaunchAgents (`launchd`):** Both `com.qrim.daily-runner` and `com.qrim.opencode-runner` fire at `09:00`.
3. **Serialized execution:** `qrim-opencode-runner.sh` sleeps 3 seconds so `qrim-daily-runner.sh` acquires `/tmp/qrim-runner.lock` first, then waits for the lock (up to 50 minutes) before running.
4. **Network check & idle skip:** Each script waits up to 45 seconds for network access, then checks `bun run pm:next --agent=<name> --json`. If `"action": "idle"`, it exits cleanly without calling the LLM API.
5. **Isolated worktree PR flow:** Prompts instruct each agent to:
   - Claim or resume an issue with `bun run pm:claim <N> --agent=<name>` inside `.worktrees/issue-<N>`.
   - Verify with `bun run verify` (OpenAPI codegen, Drizzle migrate, typecheck, Biome lint, all unit/integration/web tests).
   - Commit and land via `bun run pm:pr <N> --summary="..."` (CI-gated squash merge) or fail fast with `bun run pm:block <N> --reason="..."`.
6. **Return to sleep:** When a runner finishes and the other runner is not active, it calls `pmset sleepnow` only if user idle time (`HIDIdleTime`) is at least `180` seconds.

## Relationship to the Antigravity Desktop App Automation

The Antigravity desktop app's **Daily Qrim Plan Runner** automation (`13:00` `Europe/Kyiv`) is **separate and not linked** to these LaunchAgents:

- It cannot wake the Mac from sleep.
- It uses the same `antigravity` agent queue (`pm:next --agent=antigravity --json`), so running both gives you two `antigravity` runs per day (09:00 via `launchd` and 13:00 via the app).
- Because `pm:next` resumes open `status:in-progress` issues, they will not double-claim the same issue, but a second run can start the next issue while an earlier PR is waiting on CI.
- To keep only one daily `antigravity` run, either disable **Daily Qrim Plan Runner** in the Antigravity Automations dashboard, or unload the LaunchAgent:
  ```bash
  launchctl bootout "gui/$(id -u)/com.qrim.daily-runner"
  ```

## Install / Link to Repo Source

Symlinking `~/.local/bin/` and `~/.local/share/qrim-daily-runner/` to this directory ensures edits to scripts or prompts in the repo take effect immediately on the next run without reinstalling:

```bash
REPO_DIR="/Users/lkuzan/dev/lev/qrim"

mkdir -p ~/.local/bin ~/.local/share/qrim-daily-runner ~/Library/LaunchAgents \
  ~/.local/state/qrim-daily-runner ~/.local/state/qrim-opencode-runner

# Scripts & prompts (live symlinks: edit in repo, takes effect immediately)
ln -sf "$REPO_DIR/scripts/automation/qrim-daily-runner.sh" ~/.local/bin/qrim-daily-runner.sh
ln -sf "$REPO_DIR/scripts/automation/qrim-opencode-runner.sh" ~/.local/bin/qrim-opencode-runner.sh
ln -sf "$REPO_DIR/scripts/automation/antigravity-prompt.txt" ~/.local/share/qrim-daily-runner/antigravity-prompt.txt
ln -sf "$REPO_DIR/scripts/automation/opencode-prompt.txt" ~/.local/share/qrim-daily-runner/opencode-prompt.txt
ln -sf "$REPO_DIR/scripts/automation/com.qrim.daily-runner.plist" ~/.local/share/qrim-daily-runner/com.qrim.daily-runner.plist
ln -sf "$REPO_DIR/scripts/automation/com.qrim.opencode-runner.plist" ~/.local/share/qrim-daily-runner/com.qrim.opencode-runner.plist

# LaunchAgent plists (copied; re-copy and reload only when changing schedule/paths)
cp "$REPO_DIR/scripts/automation/com.qrim.daily-runner.plist" ~/Library/LaunchAgents/
cp "$REPO_DIR/scripts/automation/com.qrim.opencode-runner.plist" ~/Library/LaunchAgents/
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/com.qrim.daily-runner.plist
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/com.qrim.opencode-runner.plist

# macOS wake schedule (1 minute before 09:00)
sudo pmset repeat wakeorpoweron MTWRFSU 08:59:00
```

To reload a LaunchAgent after editing its `.plist`:

```bash
launchctl bootout "gui/$(id -u)/com.qrim.daily-runner"
cp "$REPO_DIR/scripts/automation/com.qrim.daily-runner.plist" ~/Library/LaunchAgents/
launchctl bootstrap "gui/$(id -u)" ~/Library/LaunchAgents/com.qrim.daily-runner.plist
```

## Logs & Troubleshooting

- **Antigravity logs:** `~/.local/state/qrim-daily-runner/`
- **OpenCode logs:** `~/.local/state/qrim-opencode-runner/`
- **Check loaded agents:** `launchctl list | grep qrim`
- **Check wake schedule:** `pmset -g sched`
- **OpenCode model / API key errors:** `qrim-opencode-runner.sh` defaults to `OPENCODE_MODEL=google/gemini-3.8-flash` and loads `GOOGLE_GENERATIVE_AI_API_KEY` or `GEMINI_API_KEY` from `~/.config/opencode/.env`, falling back to a login `zsh` and then `~/.zshrc`. If neither key is present under `launchd`, OpenCode prints a misleading `Error: Model unavailable: google/gemini-3.8-flash` — the runner now fails fast with a clear missing-key error. To override the model, set `OPENCODE_MODEL` in `~/.config/opencode/.env`:
  ```bash
  echo 'OPENCODE_MODEL=google/gemini-3.1-flash-lite' >> ~/.config/opencode/.env
  ```
- **API keys:** Never commit `.env` files to the repo.
