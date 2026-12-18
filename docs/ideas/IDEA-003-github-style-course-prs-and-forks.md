---
id: IDEA-003
title: GitHub-Style Course Forks, Diffs & In-App Pull Requests
status: parked
risk: high
origin_phase: Phase 3
risk_factors:
  - Git concepts (forks, branches, line diffs, pull requests) intimidate non-developer teachers and native speakers
  - High engineering scope to build or embed a Git hosting/PR workflow (webhooks, bot bridges, or embedded Forgejo)
  - Premature before an active community contributor base exists
unlock_trigger: "Learners submit frequent corrections (20+/month) through a simple 'Report / Suggest Fix' button on live courses"
related_features:
  - F23
  - F33
---

# IDEA-003: GitHub-Style Course Forks, Diffs & In-App Pull Requests

## Preserved Concept

From `docs/architecture.md` §11:
- **External Git + Webhooks first (`Option C`):** Import public/private Git course repositories via URL + push webhooks triggering `pg-boss` course compilation.
- **In-app "Suggest Edit" / Change Request bridge:** Package a learner's or reviewer's suggested typo/example fix into an upstream PR with human-friendly side-by-side diffs (hiding Git plumbing behind plain language like *"Suggest a Correction"*).
- **Future evaluation (`Option B`):** Embedded/SSO-linked Forgejo instance if private paid repositories and ForgeFed federation eventually demand first-party Git storage.
- **Per-lesson discussions:** Scoped Q&A threads anchored to units, lessons, or exercises (replacing Duolingo's retired sentence discussions).

## Why It Is Parked for v1

In v1, courses live in standard Git/bundle files under the hood (`POST /v1/courses/bundles`), so technical collaborators can already use real GitHub directly if needed without Qrim rebuilding GitHub's PR/diff UI inside the product.
