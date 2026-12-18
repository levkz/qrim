---
id: IDEA-012
title: Per-User FSRS-6 Optimizer Jobs, Easy Days, Error Journal & Shared Mems
status: parked
risk: medium
origin_phase: Phase 3
risk_factors:
  - FSRS-6 default 21-parameter weights already perform near-optimally until a user logs >=1,000 scheduled reviews
  - Shared community mnemonics ('mems') introduce spam/moderation surface if opened before community tooling
  - Easy-day load balancing and interleaved contrast sets add scheduler knobs that can clutter v1 onboarding
unlock_trigger: "First v1 user cohort crosses 1,000+ logged scheduled reviews in review_log"
related_features:
  - F07
  - F08
  - F14
  - F24
  - F38
---

# IDEA-012: Advanced SRS Optimization, Error Journal & Gentle Motivation

## Preserved Concept

- **Automated `fsrs-rs` WASM Parameter Fitting (`F08`):** Background `pg-boss` worker triggered once a learner reaches `≥ 1,000` scheduled reviews (note: the immutable `review_log` schema and WASM adapter hook are **already present in v1** so zero historical data is lost!).
- **Easy Days & Backlog Load Balancing (`F08`):** Reduced weekend/travel targets avoiding demoralizing 800-card review walls.
- **Interleaved Confusable Contrast Sets (`F07`):** Author-tagged contrast drills (e.g., *passé composé* vs. *imparfait*, *ser* vs. *estar*).
- **Error Journal (`F24`):** Optional post-mistake reflection prompt (*"Why did I miss this?"*) grouping recurring errors into targeted review queues.
- **Shared Mnemonics & Cognate Flags (`F14`):** Upvoted community "mems" and L1 cognate / false-friend warnings (personal notes already cover private mnemonics in v1).
- **Gentle Weekly Competence Goals (`F38`):** Implementation-intention onboarding and automatic grace-day streaks (strictly zero punitive streak freezes).
