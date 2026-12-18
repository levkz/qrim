# States 02: Active Study Session

| State | Trigger | Exact UI Behavior |
|---|---|---|
| **`loading`** | Fetching due cards & IndexedDB empty | Centered card skeleton inside `StudyCardShell`. |
| **`prompt_flashcard`** | Active card `skillTemplate === 'receptive_recall'` | Shows prompt side + bottom `Show Answer` CTA (`GradeBar` hidden until flipped). |
| **`revealed_flashcard`** | Learner flips flashcard | Reveals target translation, accepted synonyms, example sentence (if present), and 4-button `GradeBar` with FSRS-6 intervals. |
| **`prompt_typed`** | Active card `skillTemplate === 'productive_typed'` | Focuses compose input (desktop) or shows ready input + `AccentScriptBar` + `Check Answer` CTA. |
| **`feedback_exact`** | `outcome === 'exact'` | Emerald confirmation banner, lists other accepted synonyms (if any), pre-focuses `3 Good` (`Enter` advances). |
| **`feedback_accent_warning`** | `outcome === 'accent_mismatch'` (`approximate` mode) | Amber callout highlighting missing/wrong diacritics (`cafe` → `café`), pre-focuses `3 Good` while allowing `2 Hard` / `1 Again` override; waits for explicit confirm. |
| **`feedback_close_or_wrong`** | `outcome === 'close'` (`>=0.7`) or `'incorrect'` (`<0.7`) | Shows character/word `DiffFeedback` comparing learner input against closest accepted answer, pre-focuses `2 Hard` (`close`) or `1 Again` (`incorrect`), and highlights `Why?` button if theory exists. **Never auto-advances.** |
| **`requeued_learning`** | Card graded `Again`/`Hard` with `scheduledDays < 1` | Card is updated locally via `ts-fsrs` and re-appended to tail of active session queue; subtle badge `"Re-visiting"` shown when it returns. |
| **`session_complete`** | Active session queue reaches `0` | Calm completion summary (`Cards reviewed`, `Accuracy`, `Synced ✓` status) + **`Back to Today`** (`Enter`) CTA. Zero confetti or XP popups. |
