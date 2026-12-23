# Qrim Diagrams — Mermaid Pack (Excalidraw-Ready)

> Ready-to-paste **Mermaid** diagrams built to convert cleanly into editable shapes via Excalidraw's **"More Tools → Mermaid to Excalidraw"** (in Obsidian Excalidraw or excalidraw.com).
>
> Companion pre-built interactive Excalidraw canvases live in this same folder:
> - `01-Big-Picture-Product-Map.excalidraw.md`
> - `02-App-Screen-Flow.excalidraw.md`
> - `03-Wireframes-4-Core-Screens.excalidraw.md`
> - `04-Roadmap-And-Unlock-Triggers.excalidraw.md`
> - `05-Feature-Catalog-F01-F40.excalidraw.md`
> - `06-Architecture-And-Data-Flow.excalidraw.md`

---

## 1. Big-Picture Product Map (v1 Scope vs. Parked Ideas)

```mermaid
flowchart TB
    Q["Qrim: Structured Courses + FSRS-6 SRS + Personal Notes + Low-Resource Languages"]

    subgraph V1["IN v1 (P1 + P2) — Ship This First"]
        C1["Core Study Loop (P1): 4-grade FSRS-6, typing + synonym/accent grading, compose e/ -> é, loadouts, offline IndexedDB queue"]
        C2["Bidirectional Theory <-> Practice (P2): Why? split-pane/sheet from quiz & Practice This from theory"]
        C3["Conflict-Free Personal Workspace (P2): Bookmarks, SideNoteCard beside canonical blocks, personal chapters, full export"]
        C4["Pilot Course (P2): 1 curated French A1 course (Markdown+YAML under hood, clean editorial UI)"]
    end

    subgraph OPEN["OPEN QUESTIONS"]
        O1["Funding: Grants/Donations -> Hosted SaaS -> Marketplace"]
        O2["Course Git Backend: External Git + webhooks vs Forgejo"]
        O3["AI Routing: MCP + BYOK + Ollama vs Hosted"]
        O4["Marketplace Payments: MoR (Paddle/LemonSqueezy) vs Stripe Connect"]
    end

    subgraph PARKED["PARKED POST-v1 (docs/ideas/ IDEA-001..013)"]
        PA["Authoring & Collab: IDEA-001 Visual Builder | IDEA-002 Inline 3-Way Overlays | IDEA-003 GitHub-Style PRs & Forks"]
        PB["Ecosystem & Revenue: IDEA-004 Public 3P Clients & Self-Hosting | IDEA-005 WASM/Iframe Plugins | IDEA-006 Paid Marketplace"]
        PC["Pedagogy & Tools: IDEA-009 AI/MCP Gap-Fill | IDEA-010 Pronunciation Lab & HVPT | IDEA-011 Graded Reader i+1 | IDEA-012 FSRS Optimizer & Mems"]
        PD["Community & Horizon: IDEA-007 Voting/TL0-TL3/CARE | IDEA-008 Open Corpora (Wiktionary/Tatoeba) | IDEA-013 Extension/Tandems/Federation"]
    end

    Q --> V1
    V1 -.->|"Validate H1-H5 & Unlock Triggers"| PARKED
    V1 -.-> OPEN
```

---

## 2. App Screen Flow & Navigation (Mobile + Desktop)

```mermaid
flowchart LR
    PUB["Public SSR: /courses & /courses/[slug]"]
    AUTH["/login (Email + OAuth)"]

    subgraph APP["Authenticated App Shell (Mobile 4-Tab Bar / Desktop 220px Rail)"]
        HOME["/app — Today Dashboard & Pinned Loadouts (Spec 01)"]
        LOADOUTS["/app/loadouts — Manage Presets"]
        STUDY["/app/study/[loadoutId] — Active Study Session (Spec 02)"]
        COURSES["/app/courses/[slug] — CEFR Can-Do Tree (Spec 04)"]
        LESSON["/lessons/[lessonSlug] — Clean Editorial Lesson + Inline Exercises"]
        THEORY["/theory/[theorySlug] — Standalone Theory Page"]
        DECKS["/app/decks & /app/decks/[id] — Cards, Facets, Smart Tags, Import/Export"]
        STATS["/app/stats — True Retention, Queue & Exports"]
        SETTINGS["/app/settings — Profile, Timezone, Compose, PATs"]
    end

    DRAWER["TheorySplitPane (Spec 03): Right 42% on Desktop / 75vh Bottom Sheet on Mobile + SideNoteCard"]

    PUB --> AUTH
    AUTH --> HOME
    PUB --> COURSES
    HOME -->|"1 tap / Enter"| STUDY
    HOME -->|"1-9"| STUDY
    HOME --> LOADOUTS
    LOADOUTS --> STUDY
    COURSES --> LESSON
    COURSES --> THEORY
    LESSON -->|"Complete Lesson -> Enroll SRS"| HOME
    THEORY -->|"Practice This"| STUDY
    STUDY <-->|"Why? (Ctrl+/) keeps input state"| DRAWER
    LESSON <-->|"Tap :theory / block note"| DRAWER
    DECKS -->|"Study Deck"| STUDY
    HOME --> DECKS
    HOME --> STATS
    HOME --> SETTINGS
```

---

## 3. Active Study Session State Flow (Typed Mode & No Auto-Advance)

```mermaid
flowchart TD
    START["Load /app/study/[loadoutId] (API or IndexedDB fallback)"]
    MODE{"Card Mode?"}

    FLASH_Q["receptive_recall: Show L2 prompt"]
    FLASH_A["Show Answer (Space/Enter): Reveal gloss, examples, 4 FSRS intervals"]

    TYPE_Q["productive_typed: Show L1 gloss + Compose (e/->é) + AccentScriptBar + Switch to Flip"]
    CHECK["Grade via @qrim/shared: Synonyms + Levenshtein + strict/approximate accent"]

    EXACT["Exact Match -> suggest Good (3)"]
    WARN["Accent Mismatch or Typo >=0.7 -> FREEZE on DiffFeedback, suggest Hard (2)"]
    WRONG["Incorrect <0.7 -> FREEZE on DiffFeedback, suggest Again (1)"]

    WHY["Open TheorySplitPane (Why? / Ctrl+/) — preserves typed text & diff!"]
    GRADE["Explicit Grade Tap / 1-4 / Enter: Local ts-fsrs + IndexedDB pending_reviews"]
    REQUEUE{"Next interval < 1 day?"}
    TAIL["Re-queue card at tail of session"]
    SYNC["Flush POST /v1/reviews/batch (every 5, end, online/focus)"]
    DONE["Session Complete Summary"]

    START --> MODE
    MODE --> FLASH_Q --> FLASH_A --> GRADE
    MODE --> TYPE_Q --> CHECK
    CHECK --> EXACT --> GRADE
    CHECK --> WARN --> GRADE
    CHECK --> WRONG --> GRADE
    FLASH_A -.-> WHY
    WARN -.-> WHY
    WRONG -.-> WHY
    GRADE --> REQUEUE
    REQUEUE -->|"Yes"| TAIL --> MODE
    REQUEUE -->|"No"| SYNC --> DONE
```

---

## 4. Roadmap, Current Progress & Hypothesis Gates

```mermaid
flowchart LR
    subgraph P0["Phase 0: Foundations (DONE)"]
        P0A["Bun monorepo, strict TS, Biome, CI + oasdiff"]
        P0B["Postgres 17 pgvector, Hono OpenAPI, @qrim/client"]
        P0C["AGPL-3.0 / MIT / CC BY-SA 4.0 licensing"]
    end

    subgraph P1["Phase 1: Core Study Loop (IN PROGRESS)"]
        P1D["DONE: identity/OAuth/PATs, lexicon-lite, decks/facets, crds YAML, FSRS-6 srs, loadouts, input"]
        P1W["DONE: #1 auto-enroll & hydrated due, #3 Nuxt UI v4 + Vitest, #4 IndexedDB offline queue"]
        P1N["NEXT: #2 CSV/JSON/MD/revlog export | #18 /dev/ui-preview | #5-#7 Study, Typing, Decks, Stats"]
    end

    subgraph P2["Phase 2: Courses & Notes (v1 COMPLETE)"]
        P2A["#8 @qrim/markdown {#block-id} + qrim.yaml + mdast<->ProseMirror"]
        P2B["#9 courses backend + Covered vs Demonstrated CEFR"]
        P2C["#10 annotations backend (side-by-side notes & backlinks)"]
        P2D["#11-#12 TipTap editor, TheorySplitPane & SideNoteCard"]
        P2E["HUMAN: French A1 Pilot Course + Discovery Interviews"]
    end

    subgraph GATES["Validation Gates"]
        H["H1 Learner pull | H2 Creator supply | H3 Native review | H4 Single-player retention | H5 Sustainability"]
    end

    subgraph POST["Parked Horizon (IDEA-001..013)"]
        IM["Medium: IDEA-007 Community/CARE, IDEA-008 Corpora, IDEA-009 AI/MCP, IDEA-011 Reader, IDEA-012 FSRS Opt"]
        IH["High: IDEA-001 Visual IDE, IDEA-002 3-Way Overlays, IDEA-003 Course PRs, IDEA-004 3P Clients, IDEA-006 Marketplace, IDEA-010 Pronun Lab"]
        IV["Very High: IDEA-005 WASM Plugins, IDEA-013 Tandems/Federation/Extension"]
    end

    P0 --> P1 --> P2 --> GATES
    GATES -.->|"Unlock triggers met"| POST
```

---

## 5. Content Layers & Core Data Model

```mermaid
flowchart TB
    L1["Layer 1: Global Community Lexicon (Language/Variety/Script -> Lexeme -> Form -> Sense -> Concept + Examples + Pronunciations)"]
    L2["Layer 2: Course Repositories (qrim.yaml + Extended Markdown {#block-id} + Pinned Lexicon Rev + Theory <-> Exercise Links)"]
    L3["Layer 3: Decks & Smart Tags (Sense Refs + Chunks + Typed Facets: pos/cefr/topic/grammar/user + Boolean Queries)"]
    L4["Layer 4: User Workspace (Loadouts + Cards + FSRS-6 + Append-Only review_log + SideNoteCard + Bookmarks + Personal Chapters)"]

    L1 -->|"pinned rev + optional course override"| L2
    L1 -->|"sense references"| L3
    L2 -->|"ships curated decks & enrolls vocab"| L3
    L2 -->|"anchored beside blocks (ADR-0014)"| L4
    L3 -->|"grouped by Loadouts into sessions"| L4
```

---

## 6. System & Backend Module Architecture

```mermaid
flowchart LR
    subgraph CLIENTS["Clients"]
        WEB["apps/web (Nuxt 4 SSR/SPA + Nuxt UI v4 + TanStack Query)"]
        IDB["IndexedDB (active_cards + pending_reviews)"]
        FUT["Future: Mobile App / crds TUI (IDEA-004)"]
    end

    subgraph PACKAGES["Shared Packages (MIT)"]
        SDK["@qrim/client (OpenAPI TS SDK)"]
        SHARED["@qrim/shared (typing grader, smart tags, schemas)"]
        MD["@qrim/markdown (AST, {#block-id}, ProseMirror)"]
        IMP["@qrim/input-mapping (e/ -> é compose)"]
    end

    subgraph API["apps/api (Hono + Zod OpenAPI 3.1)"]
        MOD1["LIVE: identity | users | lexicon | decks | srs | loadouts | input"]
        MOD2["P2: courses | annotations | media"]
        MOD3["PARKED: repos | community | marketplace | plugins | ai | search | notifications"]
    end

    subgraph INFRA["Infrastructure"]
        PG["PostgreSQL 17 + pgvector + pg_trgm"]
        OUT["outbox_events -> pg-boss job queue"]
        S3["S3 / RustFS Object Storage (Audio & Media)"]
    end

    WEB <--> IDB
    WEB --> SDK
    WEB --> SHARED
    WEB --> MD
    WEB --> IMP
    FUT -.-> SDK
    SDK --> API
    MOD1 --> PG
    MOD2 --> PG
    MOD1 --> OUT
    MOD2 --> S3
    OUT --> PG
```

---

## 7. Feature Catalog Snapshot (`F01–F40`) by Domain & Status

```mermaid
flowchart LR
    subgraph P1_NOW["MVP Phase 1 (Single-Player Core)"]
        F1["Practice: F01 4-grade cards, F02 typing/synonym/accent, F03 FSRS-6 + revlog, F04 direction/burying"]
        F2["Lexicon/Org: F09 relational lexicon, F10 decks/chunks, F11 crds YAML + CSV/JSON/MD export, F15 typed facets, F16 smart tags, F17 loadouts"]
        F3["Input/Platform: F25 compose e/->é, F39 offline sync + export + themes, F40 variety/script/NFC"]
    end

    subgraph P2_V1["MVP Phase 2 (Courses & Workspace = v1)"]
        F4["Practice+: F05 prompt-first hints & scaffolding, F06 cloze exercises"]
        F5["Courses: F12 course-pinned defs, F18 CEFR Covered vs Demonstrated, F19 bidirectional Theory<->Practice, F20 scaffolded lessons & culture"]
        F6["Workspace/Input: F21 bookmarks & SideNoteCard, F22 personal notebook chapters, F26 accent/script bar"]
    end

    subgraph POST_V1["Post-v1 / Parked Ideas"]
        F7["Practice/SRS: F07 interleaved contrasts, F08 easy days & FSRS optimizer, F14 shared mems, F24 error journal"]
        F8["Input & Pronun: F27 graded reader 95/98%, F28 listening i+1, F29 IPA/sagittal SVG, F30 HVPT, F31 pitch/DTW"]
        F9["Community/Ext: F13 voting/AI gap-fill, F23 PR bridge, F32 AI/MCP, F33 Git PRs, F34 TL0-3, F35 open corpora, F36 marketplace, F37 plugins, F38 gentle goals"]
    end

    P1_NOW --> P2_V1 -.->|"Unlock Triggers"| POST_V1
```
