---
id: IDEA-004
title: Public 3rd-Party Client Ecosystem, crds Sync & Self-Hosting Federation
status: parked
risk: high
origin_phase: Phase 1 Stretch & Post-v1
risk_factors:
  - Fragmented self-hosted instances split course discovery and community network effects into isolated islands
  - Unpolished 3rd-party clients can damage learners' first impression of Qrim
  - Promising public external API stability too early slows down rapid v1 schema and UX iteration
unlock_trigger: "First-party hosted web & mobile app achieves strong daily learner retention (H4) and v1 API/DB contracts stabilize"
related_features:
  - F39
---

# IDEA-004: Public 3rd-Party Client Ecosystem, `crds` Sync & Self-Hosting

## Preserved Concept

- **Internal architecture kept in v1:** Qrim **keeps** its clean internal OpenAPI 3.1 boundary (`apps/api` ↔ `@qrim/client` ↔ `apps/web`) and `docker-compose.yml` developer ergonomics because strict separation keeps the codebase modular and makes shipping an **official Qrim mobile app** straightforward.
- **What is parked here:**
  1. Marketing/supporting a **public 3rd-party client ecosystem** (external mobile clients, `crds` Go TUI `oapi-codegen` sync mode, public developer portal).
  2. Supporting **independent self-hosted community servers** and cross-instance course syncing / **ActivityPub / ForgeFed federation** (`docs/architecture.md` §21).
  3. Finalizing long-term **open-source vs. open-core / hosted distribution** once real traction and creator course distribution dynamics are clear.

## Why It Is Parked for v1

Opening a fragmented multi-client/self-hosted ecosystem before achieving product-market fit creates support overhead, freezes API contracts prematurely, and splinters shared courses across disconnected servers. Focusing v1 strictly on one polished **first-party touch + keyboard web/PWA experience** protects UX quality while keeping the option to open external clients later.
