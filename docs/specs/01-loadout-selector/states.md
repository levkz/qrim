# States 01: Deck & Loadout Selector

| State | Trigger | Exact UI Behavior |
|---|---|---|
| **`loading`** | Initial query fetch with empty cache | Skeleton placeholders matching `Today` hero card and 2 `LoadoutCard` slots (no layout jump on resolve). |
| **`empty_no_decks`** | User has `0` decks and `0` enrolled courses | Calm onboarding card offering two clear 1-tap paths: **`Start Pilot French A1 Course`** (when published) or **`Import / Create Your First Deck`** (`crds` YAML / CSV / manual). |
| **`all_caught_up`** | Decks exist, `today.due === 0` | Calm confirmation (*"You're caught up for today."*), optional secondary link **`Practice Custom Loadout`** or **`Read Next Course Lesson`** (never pushy cramming). |
| **`ready_with_due`** | `today.due > 0` | Hero card highlights `reviewCount` + `newCount` and enables `Start Today's Session`; prefetches `today` cards into IndexedDB on hover/idle. |
| **`offline_cached`** | `navigator.onLine === false`, IndexedDB has prefetched cards | `SyncStatusBadge` shows `Offline · Ready (N pending)`; `Start Session` launches seamlessly from IndexedDB `active_cards`. |
| **`sync_error`** | Last `POST /v1/reviews/batch` failed | Non-blocking amber pill in `SyncStatusBadge` (`N unsynced · Tap to retry`)—never blocks launching a new study session. |
