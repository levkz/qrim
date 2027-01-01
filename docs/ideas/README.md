# Parked Ideas & Risk Registry (`docs/ideas/`)

> **Rule for AI Agents (`AGENTS.md`):** Every document in `docs/ideas/` with `status: parked` is **strictly out of scope for v1**. Do **not** implement, scaffold tables/endpoints for, or add UI hooks for parked ideas until a human maintainer flips `status: promoted`, authors a screen/API spec in `docs/specs/`, and opens atomic GitHub Issues. Entries marked `status: promoted` are active roadmap tracks (tracked in [`docs/plan.md`](../plan.md)).

Qrim's long-term vision spans community curricula, plugins, open corpora, pronunciation tooling, and a creator marketplace. To ship a cohesive, mobile-ready **v1 MVP** (Core Study Loop + Bidirectional Theory ↔ Practice + Side-by-Side Personal Notes + 1 Pilot Course) without losing any long-term thinking, post-v1 features live here with explicit **Risk Factors** and **Unlock Triggers**.

## Viewing in GitHub, IDE, or Obsidian

- **GitHub / VS Code / AI Agents:** Browse the summary table below or grep YAML frontmatter across `docs/ideas/IDEA-*.md`.
- **Obsidian (Optional, 100% Free):** Open `docs/` as an Obsidian Vault (`.obsidian/` is gitignored). Open [`Ideas.base`](./Ideas.base) in Obsidian to filter and sort all parked ideas dynamically by `risk`, `status`, and `unlock_trigger`.

---

## Master Risk & Unlock-Trigger Matrix

| ID | Parked Idea | Priority | Risk | Key Risk Factors | Unlock Trigger (Earns the Right to Build) |
|---|---|---|---|---|---|
| [IDEA-001](./IDEA-001-visual-course-builder.md) | **Visual Course Builder** (hiding Markdown/YAML) | `—` | `high` | Non-tech teachers reject raw Markdown/YAML; building a lossless WYSIWYG course IDE is a multi-month frontend project. | ≥3 non-technical teachers commit to authoring a module and hit friction with starter templates. |
| [IDEA-002](./IDEA-002-inline-theory-overlays-3way-merge.md) | **Inline Local Theory Overlays & 3-Way Merge** | `—` | `high` | Upstream course rewrites cause confusing 3-way merge conflicts for learners; heavy UX/AST complexity vs. side-by-side notes. | v1 side-by-side personal notes prove insufficient for ≥20% of active daily learners. |
| [IDEA-003](./IDEA-003-github-style-course-prs-and-forks.md) | **GitHub-Style Forks, Diffs & In-App PRs** | `—` | `high` | Overwhelms non-developer educators; complex review/diff state machine; premature before an active contributor base exists. | Learners frequently submit corrections via a simple "Report / Suggest Fix" form on the pilot course. |
| [IDEA-004](./IDEA-004-public-api-self-hosting-and-third-party-clients.md) | **Public 3rd-Party Client Ecosystem & Self-Hosting** | `—` | `high` | Fragments course catalogs into isolated islands; low-quality 3rd-party clients hurt first impressions; freezes API schemas too early. | First-party web & mobile experience achieves strong retention and stable v1 data schemas. |
| [IDEA-005](./IDEA-005-sandboxed-plugin-runtime.md) | **Sandboxed Plugin Runtime & Verification Pipeline** | `—` | `very-high` | XSS/sandbox escape surface (`<iframe>` / WASM), manual plugin review/signing burden, and permanent plugin API maintenance tax. | ≥1,000 WAU and repeated creator demand for interactive drills core exercise templates cannot cover. |
| [IDEA-006](./IDEA-006-paid-course-and-plugin-marketplace.md) | **Paid Course & Plugin Marketplace** | `—` | `high` | Two-sided cold start; international VAT/GST, Merchant-of-Record, refund, and payout compliance overhead. | Free/pilot courses prove high learner completion and ≥5 independent teachers request paid listings. |
| [IDEA-007](./IDEA-007-community-lexicon-voting-trust-levels-and-care.md) | **Community Lexicon Voting, Trust Levels & CARE Spaces** | `—` | `medium` | Over-engineered moderation/reputation (`TL0–TL3`) before crowd activity exists; CARE governance requires real community co-design. | Active multi-author lexicon editing volume OR first formal partnership with a heritage/indigenous language group. |
| [IDEA-008](./IDEA-008-open-corpus-connectors.md) | **Open Corpus Connectors** (Wikidata, Wiktionary, Tatoeba, Common Voice) | `—` | `medium` | License-mixing edge cases (`CC BY-SA` vs `CC BY` vs `CC0`), noisy uncurated dictionary dumps polluting beginner UX. | Second language launch needs base lexicon/audio seeding beyond curated course vocabularies. |
| [IDEA-009](./IDEA-009-ai-assistant-mcp-and-gap-filling.md) | **AI Assistant, MCP Server & Lexicon Gap-Filling** | `—` | `medium` | LLM hallucinations in low-resource languages; BYOK UX friction vs. runaway hosted token costs; distraction from core SRS loop. | Core non-AI study loop retains learners on H4 and users explicitly request RAG search or MCP access. |
| [IDEA-010](./IDEA-010-pronunciation-lab-and-articulatory-tools.md) | **Pronunciation Lab** (IPA, Sagittal SVG, Formant Synthesis, HVPT, Pitch/DTW) | `—` | `high` | Audio DSP/WASM complexity; multi-speaker recording logistics (`≥4–6` voices); low empirical ROI on synthesis toys vs. core drills. | Core vocabulary/grammar retention validated and phonology-heavy course partnerships justify audio R&D. |
| [IDEA-011](./IDEA-011-extensive-input-reader-and-listening-player.md) | **Extensive Input Graded Reader & Listening Player** | `—` | `medium` | Requires large licensed story/audio libraries and language-specific tokenization (`95%/98%` known-word coverage) for agglutinative scripts. | Learners graduate A1–A2 pilot modules and need intermediate comprehensible-input workflows. |
| [IDEA-012](./IDEA-012-advanced-srs-optimizer-and-gentle-motivation.md) | **Per-User FSRS Optimizer, Easy Days, Error Journal & Shared Mems** | `—` | `medium` | FSRS-6 default parameters already perform strongly `<1,000` reviews; shared mnemonics add moderation surface early. | Cohort of v1 learners crosses `1,000+` logged scheduled reviews per user. |
| [IDEA-013](./IDEA-013-horizon-explorations.md) | **Horizon Explorations** (Browser Extension, Tandems, Live Rooms, Bots, Federation) | `—` | `very-high` | Real-time safety/moderation liability (tandems/rooms), cross-browser maintenance, and distributed federation complexity. | Post-v2 maturity with dedicated moderation and engineering bandwidth. |
| [IDEA-014](./IDEA-014-open-production-writing-studio.md) | **Open Production Writing Studio** (AI-Assisted & Peer-Reviewed Essays, Journals & Roleplay) | `medium` | `medium` | LLM hallucination/over-correction in low-resource languages; hosted inference costs unless BYOK/MCP/quota-gated. | Core v1 study loop proves retention (H4) and learners graduate beyond A1 single-sentence drills into free production. |
| [IDEA-015](./IDEA-015-extended-structured-exercise-formats.md) | **Extended Structured Exercise Formats** (Grammar Mechanics, Context Drills, Morphology & Voice Memos) | `low` | `low` | Expanding directive/template schemas too early complicates authoring, touch UX, and grading consistency. | Pilot A1 course succeeds with core recall/Cloze drills and learners/authors request richer deterministic variety. |
| [IDEA-016](./IDEA-016-zero-friction-ux-and-command-system.md) | **Zero-Friction UX, Command Palette & Inline Workspace Overhaul** *(status: `promoted` → Phase 2.5)* | `high` | `low` | Shortcut collisions with typing/IME, mobile touch-parity gaps, optimistic rollback with IndexedDB offline queue. | **Met** — promoted to active roadmap track ([`docs/plan.md` Phase 2.5](../plan.md#45-phase-25-zero-friction-ux--interaction-overhaul), [UX research](../research/zero-friction-ux-ui.md)). |

---

## Promotion Workflow (Parked → Active)

When an idea's **Unlock Trigger** is genuinely met:
1. Update its YAML frontmatter from `status: parked` to `status: promoted` and record an ADR in [`docs/adr/`](../adr/) if architectural trade-offs remain.
2. Create a touch-first + keyboard-enhanced UX specification in [`docs/specs/`](../specs/).
3. Break the work into atomic, single-PR GitHub Issues via [`.github/ISSUE_TEMPLATE/agent-task.yml`](../../.github/ISSUE_TEMPLATE/agent-task.yml) (`bun run pm:list`).
