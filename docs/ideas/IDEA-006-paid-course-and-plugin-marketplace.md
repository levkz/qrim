---
id: IDEA-006
title: Paid Course & Plugin Marketplace
status: parked
risk: high
origin_phase: Phase 6
risk_factors:
  - Classic two-sided marketplace cold-start problem
  - International VAT/GST tax compliance, refunds, chargebacks, and KYC payout regulations
  - Entitlement gating for private course bundles adds distribution complexity
unlock_trigger: "Free/pilot courses demonstrate strong learner completion and >=5 independent teachers actively request paid course listings"
related_features:
  - F36
---

# IDEA-006: Paid Course & Plugin Marketplace

## Preserved Concept

From `docs/features.md` §12 (`F36`) & `docs/plan.md` §8:
- Free, pay-what-you-want, and fixed-price courselistings with free Unit 1 previews and verified-learner ratings/reviews.
- Private repository / compiled bundle entitlement gating (issuing entitlement-scoped lesson data without exposing raw full-course source unless permitted by the author).
- **Payment & Tax Options:** Merchant of Record (**Paddle / Lemon Squeezy**) to offload global VAT/GST compliance for a solo operator vs. **Stripe Connect + Stripe Tax** for lower processing fees, targeting a transparent ~10% platform share (and 0% platform fee on `CC BY-SA` donations).

## Why It Is Parked for v1

Monetization infrastructure creates zero value until learners love studying on Qrim every day (**H4**) and creators want to publish on it (**H2**).
