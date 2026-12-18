# Qrim Product Vision

> An open-source, community-built platform combining structured language courses, spaced-repetition mastery, personal study notes, and GitHub-style collaboration—with first-class support for less-taught languages and their communities.

Related documents: [System Architecture](./architecture.md) · [Design System](./design-system.md) · [Screen Specs](./specs/README.md) · [Execution & Validation Plan](./plan.md) · [Parked Ideas & Risk Registry](./ideas/README.md) · [Feature Catalog](./features.md) · [Evidence-Based Research](./research/language-learning-techniques.md)

> **v1 Focus vs. Long-Term Horizon:** This document captures Qrim's full north-star vision. For **v1**, Qrim ships a ruthlessly focused, **mobile-ready single-player & pilot-course experience**:
> 1. **Core Study Loop:** Touch-first + keyboard-enhanced FSRS-6 reviews, synonym/typo-aware typed recall, quick-tap mobile fallbacks, and accent compose (`e/` → `é`).
> 2. **Bidirectional Theory ↔ Practice:** Jump from any missed exercise straight to the explaining grammar rule (`"Why?"` split-pane / bottom sheet), and launch targeted drills from any chapter (`"Practice this"`).
> 3. **Conflict-Free Personal Workspace:** Bookmarks, personal notes sitting **beside** canonical text (`ADR-0014`), saved Loadouts, and full JSON/CSV/Markdown export.
> 4. **One Curated Pilot Course (French A1):** Authored as clean Markdown + YAML under the hood, rendered in an effortless editorial web UI with zero Git/YAML complexity exposed to learners.
>
> High-complexity post-v1 bets (visual course IDE, inline 3-way overlays, Git PR workflows, public 3rd-party/self-hosted ecosystems, sandboxed plugins, paid marketplace, community moderation/CARE spaces, AI/MCP, and pronunciation DSP) are preserved with explicit risk factors and unlock triggers in **[`docs/ideas/`](./ideas/README.md)**.

---

## 1. The Problem

Modern language learning tools split into disconnected silos, forcing learners to stitch together three or four apps and still lose control of their own study materials:

- **Duolingo is shallow and increasingly closed.** It excels at daily habit hooks, yet offers minimal explicit grammar structure, removed its sentence discussions and community forums in 2022, ended its volunteer contributor program, and optimizes for streak/XP volume rather than demonstrable CEFR competence.
- **Babbel is structured but locked down.** Its dialogue-based progression and grammar explanations work well, but learners cannot jump fluidly between an exercise and the underlying theory, cannot annotate lessons, cannot write their own chapters or personal corrections, and are limited to ~14 commercially viable languages.
- **Anki is powerful SRS without a curriculum.** Spaced repetition (especially FSRS) is unmatched for retention, yet Anki provides no structured grammar graph, no guided progression, no native theory layer, and no versioned collaboration—shared decks rot without pull requests, diffs, or provenance.
- **Less-taught and minority languages are stranded.** Commercial apps prioritize high-margin markets. After Duolingo retired volunteer courses and Memrise shut down its community course catalog in 2024, speakers, teachers, and learners of smaller, regional, heritage, and indigenous languages lost their main collaborative homes—alongside tooling gaps in orthography, dialects, and corpora.

Learners should not have to choose between pedagogical structure, spaced-repetition rigor, personal ownership of notes, and community collaboration.

---

## 2. Vision Statement

Qrim is an **all-in-one, open-source language learning platform** where:

1. **Structured courses and spaced repetition live in one graph.** Every exercise links bidirectionally to grammar/phonology theory nodes and a shared community lexicon.
2. **Courses are developed like open-source software.** Public projects support forks, issues, diffs, pull requests, maintainers, and licensing—alongside an optional marketplace where creators can offer courses for free or sell paid courses.
3. **Learners own their workspace and data.** Study sessions allow bookmarks, personal notes anchored beside canonical blocks (`ADR-0014`), custom notebook pages, one-click deck **loadouts**, and complete export of cards and review logs.
4. **Clean contract-first architecture.** The backend maintains a strict internal OpenAPI 3.1 boundary powering the first-party responsive web/PWA and future official mobile app (while public 3rd-party clients, self-hosting federation, and sandboxed plugins remain parked in [`IDEA-004`](./ideas/IDEA-004-public-api-self-hosting-and-third-party-clients.md) & [`IDEA-005`](./ideas/IDEA-005-sandboxed-plugin-runtime.md) until core UX retention is proven).
5. **Less-popular languages are first-class citizens.** Varieties, scripts, custom keyboard compose mappings, and cultural stewardship are modeled natively rather than treated as edge cases.

---

## 3. Target Personas

- **Self-directed learner of a less-common language.** Wants structured A1–B2 progression for a language ignored by commercial apps (e.g., Georgian, Breton, Quechua, regional dialects), prefers explicit grammar paired with typed recall, and relies on community-verified examples rather than unvetted AI translations.
- **Heritage or diaspora learner.** Understands spoken family speech or fragments, wants to build literacy, script fluency, and formal registers while connecting with cultural notes curated by community speakers.
- **Course creator or independent teacher.** Wants to publish structured courses (free or paid) using clean markdown + YAML workflows, embed custom interactive exercises via plugins, accept community typo fixes via pull requests, and earn sustainable income without building an LMS from scratch.
- **Native-speaker contributor and reviewer.** Enjoys refining definitions, recording multi-speaker pronunciation clips, reviewing AI-drafted gap fills, and earning language-scoped credibility for keeping resources accurate.
- **Developer or tinkerer.** Wants to build custom clients against a typed OpenAPI 3.1 REST API, expose study data to an AI agent via MCP, or write sandboxed exercise plugins, schedulers, or morphological tools.
- **`crds` power user.** Already practices daily via keyboard-first flashcards and typing drills with accent compose triggers (`e/` → `é`), fast deck/tag selection via saved loadouts, and local YAML/CLI workflows; wants those workflows preserved and upgraded with web sync, theory linking, and synonym-aware grading.

---

## 4. Core Principles

1. **Learners own their data.** Full export of personal decks, notes, overlays, and append-only SRS review logs (`review_log`) in open formats from day one.
2. **Structure plus freedom.** Guided CEFR-aligned courses coexist with personal edits, local theory overlays, custom chapters, and ad-hoc deck loadouts.
3. **Theory and practice linked both ways.** From any exercise, jump directly to the explaining theory node ("Why?"); from any theory chapter, launch targeted practice ("Practice this").
4. **Evidence-based pedagogy.** Product defaults follow second-language acquisition and cognitive science research—recall over recognition, FSRS scheduling, prompt-first corrective feedback, and comprehensible input thresholds (see [Research Report](./research/language-learning-techniques.md)).
5. **Strict API/client separation.** The official web client uses only public APIs. Any third-party client (including a terminal UI) can pick and choose capabilities without reverse-engineering.
6. **Content as code.** Courses are versioned repositories with explicit licenses, attribution, diffs, and reproducible builds; lexicon entries maintain field-level provenance.
7. **AI as assistant, never unverified authority.** AI drafts, searches, and generates exercises only with clear provenance badges and schema validation—never auto-published into low-resource language canons without human review.
8. **Respectful motivation.** Weekly competence goals, implementation intentions, and genuine retention metrics replace streak-shaming, XP farming, and loss-aversion dark patterns.
9. **Dialect and script are data, not noise.** Language varieties, scripts, Unicode normalization, and custom keystroke mappings are foundational schema fields.
10. **Community governance and cultural care.** Indigenous and minority communities can govern access levels (public, community-only, private) in alignment with CARE data sovereignty principles.

---

## 5. What Qrim Is — and Is Not

| Qrim Is | Qrim Is Not |
|---|---|
| A structured learning workspace unifying courses, SRS, and personal notes | A Duolingo clone chasing daily streak anxiety and passive tap-to-match XP |
| A GitHub-style collaboration hub for open and paid language curricula | A general-purpose social network or unmoderated chat app first |
| An open API and plugin runtime for diverse clients and exercise formats | An "AI tutor wrapper" that claims LLMs alone replace real curricula or native speakers |

---

## 6. Competitive Differentiation

| Dimension | Duolingo | Babbel | Anki | Memrise | LingQ | Clozemaster | Busuu | **Qrim** |
|---|---|---|---|---|---|---|---|---|
| **Structured CEFR courses** | Partial (weak grammar) | Strong | None | Weak (official) | None | None | Strong | **Yes (can-do graph)** |
| **Theory ↔ practice links** | Shallow tips | Separate | None | None | None | Minimal | Moderate | **Bidirectional** |
| **SRS quality** | Proprietary HLR | Basic | Best (FSRS) | Basic | Weak | Basic | Basic | **FSRS-6 + open revlog** |
| **Personal notes & edits** | None | None | Card fields only | None | Word notes | None | None | **Anchored notes, overlays, own chapters** |
| **Community PRs / versioning** | Ended volunteers | Closed | Unversioned decks | Archived 2024 | Shared lessons | Flagging only | Peer corrections | **GitHub-style forks, diffs, PRs** |
| **Low-resource / dialect focus** | Shrinking | ~14 langs | User decks | Shrinking | ~40+ langs | 50+ (Tatoeba) | ~14 langs | **First-class variety/script/IME** |
| **Open API & plugins** | Closed | Closed | Desktop add-ons | Closed | Closed | Closed | Closed | **OpenAPI 3.1 REST API + sandboxed plugins** |

---

## 7. Core Hypotheses to Validate

Before building the full platform, Qrim must test five core hypotheses (experiment designs and kill criteria live in [Execution & Validation Plan](./plan.md#2-phase-0-validation--foundations-46-weeks)):

| ID | Hypothesis | Falsification Signal |
|---|---|---|
| **H1 (Learner pull)** | Learners of less-popular languages and structured self-studiers lack integrated theory + SRS + notes and will switch from Anki/Duolingo/spreadsheets. | <40% of interviewed target learners express acute pain around missing structure/notes, or waitlist conversion for non-tier-1 languages is negligible. |
| **H2 (Creator supply — riskiest)** | Independent teachers, polyglots, and native enthusiasts will author structured markdown/YAML courses if given GitHub-style workflows and optional monetization. | Fewer than 3 creators commit to co-authoring a pilot A1 module during concierge outreach, or markdown/YAML tooling proves too steep without heavy hand-holding. |
| **H3 (Community review)** | Native speakers will review, vote on, and correct lexicon entries and AI-drafted examples at reliable accuracy when reputation is scoped per language. | Submitted edits stagnate unreviewed for weeks, or review quality collapses without paid moderation. |
| **H4 (Single-player hook)** | Qrim is immediately valuable to an individual learner ("come for the tool, stay for the network") using personal decks, loadouts, typing drills, and notes alone. | Beta users churn within 2 weeks unless pre-built courses and social features already exist. |
| **H5 (Sustainability)** | Users or institutions will pay for convenience (hosted sync, AI quotas, storage), marketplace courses, or fund development via grants/donations. | Zero willingness to pay on fake-door tests and no alignment with open-source/language-preservation grant criteria. |

---

## 8. Sustainability & Funding Options

### Open Question: How should Qrim fund infrastructure, moderation, and ongoing development?

| Option | Pros | Cons |
|---|---|---|
| **Donations** (Open Collective, GitHub Sponsors, Liberapay) | Preserves total independence; zero lock-in | Rarely funds full-time development or cloud/AI bills alone |
| **Public & preservation grants** (NLnet/NGI Zero, Prototype Fund, Mozilla, ELDP/Endangered Language Fund, UNESCO IDIL 2022–2032 initiatives) | Ideal fit for open-source infrastructure and minority-language preservation; non-dilutive | Application overhead; time-bounded milestones |
| **Hosted SaaS tier** (managed cloud sync, media storage, hosted AI quota) | Clean open-core alignment while keeping core platform self-hostable | Must avoid crippling self-hosted UX; support burden |
| **Marketplace revenue share** (platform fee on paid courses/plugins) | Scales with creator success; aligns incentives | Two-sided cold start; VAT/payout compliance overhead |
| **Institutional licenses** (universities, diaspora schools, libraries) | High ACV; values CEFR alignment and CARE access controls | Longer sales cycles and procurement requirements |
| **Venture capital** | Fast capital injection | **Severe misalignment:** pushes toward growth-hacked streaks, AI-slop scaling, and closed monetization |

**Recommendation:** Pursue **grants + donations** during Phases 0–2, launch an optional **hosted SaaS tier** once sync and AI quotas create real hosting costs, and introduce **marketplace revenue share** only after open courses prove demand. Avoid VC.

---

## 9. Licensing

### Decided (`ADR-0001`): Code, SDK, and Community Content Licenses

| Layer | Options Considered | Trade-offs |
|---|---|---|
| **Backend server & web app** | **AGPL-3.0** vs Apache-2.0 / MIT | AGPL prevents a third party from taking Qrim, wrapping it in a closed proprietary SaaS, and contributing nothing back; Apache/MIT maximize corporate adoption but invite closed forks. |
| **Client SDKs, OpenAPI spec, plugin contracts** | **MIT** / Apache-2.0 vs AGPL-3.0 | Permissive licenses are essential so third-party client authors and commercial course/plugin creators can build freely without copyleft contamination. |
| **Default community content & lexicon** | **CC BY-SA 4.0** vs CC0 | CC BY-SA preserves attribution and keeps community forks open; CC0 allows frictionless reuse (like Common Voice) but risks unattributed commercial scraping. Paid marketplace courses retain creator-chosen proprietary licenses. |

**Decision:** **AGPL-3.0** for the server and core web platform, **MIT** for the OpenAPI 3.1 specs, TypeScript/multi-language SDKs, and plugin API, and **CC BY-SA 4.0** as the default for community courses and the shared lexicon (with explicit per-asset provenance so CC0/CC-BY imports remain compatible).

---

## 10. Success Metrics

Qrim avoids vanity metrics like raw signups or uncontextualized XP. Success is measured by learning efficacy and healthy ecosystem output:

1. **Retention with genuine learning:** Weekly active learners who complete ≥70% of their scheduled FSRS due reviews (not cramming).
2. **FSRS true retention:** Actual pass rate on scheduled reviews matching users' configured desired retention (e.g., 88–92% when targeting 90%).
3. **Long-tail curriculum coverage:** Number of distinct languages (especially non-tier-1) with at least one maintained, community-reviewed A1 course.
4. **Community health:** Accepted community pull requests / lexicon edits per month and median time-to-review for suggested edits.
5. **Creator sustainability:** Active independent creators earning recurring payouts (once the marketplace launches) without degrading free open-course quality.
