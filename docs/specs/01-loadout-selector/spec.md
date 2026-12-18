# Spec 01: Deck & Loadout Selector (`/app` & `/app/loadouts`)

- **Routes:** `/app` (Home Study Launcher) · `/app/loadouts` (Manage Presets) · `/app/decks` (Decks & Import)
- **APIs Consumed:** `GET /v1/loadouts/today`, `GET /v1/loadouts`, `GET /v1/loadouts/{id}/due` (counts/prefetch), `GET /v1/srs/stats`
- **Governing ADRs:** [ADR-0012](../../adr/0012-frontend-ui-library.md), [ADR-0013](../../adr/0013-touch-first-keyboard-layered-ux.md)

---

## 1. Visual Hierarchy & Layout Zones

1. **Primary Hero Zone — `"Today"` Auto-Loadout Card (`50%+` visual priority above the fold):**
   - Displays total due count broken down calmly into **`New`** and **`Due Reviews`** (never punitive red overdue alarms or streak flames).
   - Large, thumb-friendly primary CTA: **`Start Today's Session`** (`min-h-12`, navigates to `/app/study/today`).
2. **Secondary Zone — Pinned Loadouts Grid (`1 col` on `< 640px`, `2 cols` on `md:`+):**
   - Each `LoadoutCard` shows preset title (e.g., *"Morning French Verbs — Typed"*), active mode chips (`Typed`, `Flashcard`), language tag (`fr`), due count badge, and 1-tap **`Study`** button.
   - Includes a subtle `+ New Loadout` card/button opening the Loadout builder drawer/page.
3. **Navigation Chrome & Sync Indicator:**
   - **Mobile (`< 768px`):** Clean top bar with Qrim wordmark + `SyncStatusBadge`; fixed 4-tab bottom bar (`Today`, `Courses`, `Decks`, `Stats`).
   - **Desktop (`>= 768px`):** Left navigation rail (`220px`) with `Today`, `Courses`, `Decks`, `Loadouts`, `Stats`, `Settings`, and `SyncStatusBadge` anchored at rail footer.

```text
Mobile (<768px)                       Desktop (>=768px)
┌──────────────────────────┐          ┌──────────┬───────────────────────────────────┐
│ Qrim        [Synced ✓]   │          │ Qrim     │ Today's Study                     │
├──────────────────────────┤          │          │ ┌───────────────────────────────┐ │
│ ┌──────────────────────┐ │          │ • Today  │ │ 18 Reviews · 5 New            │ │
│ │ Today                │ │          │   Courses│ │ [ Start Today's Session  ⏎ ]  │ │
│ │ 18 Reviews · 5 New   │ │          │   Decks  │ └───────────────────────────────┘ │
│ │ [ Start Session ]    │ │          │   Loadout│ Pinned Loadouts                   │
│ └──────────────────────┘ │          │   Stats  │ ┌──────────────┐ ┌──────────────┐ │
│ Pinned Loadouts          │          │          │ │ French Verbs │ │ A1 Greetings │ │
│ ┌──────────────────────┐ │          │ ──────── │ │ [ Study  1 ] │ │ [ Study  2 ] │ │
│ │ French Verbs [Study] │ │          │ [Synced] │ └──────────────┘ └──────────────┘ │
│ └──────────────────────┘ │          └──────────┴───────────────────────────────────┘
├──────────────────────────┤
│ Today Courses Decks Stats│
└──────────────────────────┘
```

---

## 2. Touch & Keyboard Interactions

| Action | Mobile / Touch | Desktop Keyboard (`hidden md:inline-flex` hints) |
|---|---|---|
| Launch `"Today"` session | Tap `Start Today's Session` | `Enter` (when no input/modal focused) |
| Launch pinned loadout `1..9` | Tap `Study` on `LoadoutCard` | Press `1`–`9` |
| Flush offline review queue | Tap `SyncStatusBadge` when `pendingCount > 0` | `s` |
| Create new loadout | Tap `+ New Loadout` | `n` |

---

## 3. Screen Anti-Patterns

- **Never** show streak-loss warnings, red "842 OVERDUE!" shame banners, or XP progress bars.
- **Never** force learners to configure multi-column deck/tag checkboxes before starting daily study—`"Today"` must launch in 1 tap or 1 `Enter` press.
