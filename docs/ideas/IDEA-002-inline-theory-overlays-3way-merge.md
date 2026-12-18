---
id: IDEA-002
title: Inline Local Theory Overlays & 3-Way Merge
status: parked
risk: high
origin_phase: Phase 2
risk_factors:
  - Upstream course rewrites create confusing 3-way merge conflict UIs for everyday language learners
  - Complex block-ID diffing and AST reconciliation across course revisions
  - Side-by-side personal notes solve 90% of learner personalization with zero conflict states
unlock_trigger: "v1 side-by-side personal notes prove insufficient for >=20% of active daily learners who specifically ask to rewrite canonical lesson text inline"
related_features:
  - F22
  - F23
---

# IDEA-002: Inline Local Theory Overlays & 3-Way Merge

## Preserved Concept

Allow learners to directly edit a course's canonical theory prose locally—storing a private user patch/overlay against the course's base revision SHA—and perform a block-level **3-way merge** keyed by `{#block-id}` (`baseMarkdown`, `upstreamMarkdown`, `userOverlayMarkdown`) whenever the course author publishes an update, surfacing conflict banners only when both edited the exact same block. Paired later with a one-click **"Propose Upstream"** bridge (`IDEA-003`).

## Why It Is Parked for v1

Letting learners mutate canonical text inline while upstream courses evolve is a notorious UX trap: when a teacher restructures a grammar chapter, non-technical learners get hit with software-style merge conflicts.

**v1 Replacement (`ADR-0014`):** Personal notes, mnemonics, and custom notebook chapters sit **beside** canonical blocks (anchored to `{#block-id}` + `TextQuoteSelector` fallback). Canonical theory updates cleanly in place while personal notes stay intact beside it with zero merge conflicts.
