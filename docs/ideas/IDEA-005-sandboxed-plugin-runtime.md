---
id: IDEA-005
title: Sandboxed Plugin Runtime & Official Verification Pipeline
status: parked
risk: very-high
origin_phase: Phase 5
risk_factors:
  - High security surface (XSS, iframe postMessage spoofing, CPU/memory DoS in server WASM)
  - Requires an ongoing human + automated verification/signing pipeline before granting official plugin status
  - Versioned plugin contracts create permanent backward-compatibility maintenance tax
unlock_trigger: "1,000+ WAU and repeated creator demand for interactive drills or language NLP hooks that core exercise templates cannot cover"
related_features:
  - F37
---

# IDEA-005: Sandboxed Plugin Runtime & Official Verification Pipeline

## Preserved Concept

Four-tier extensibility model from `docs/architecture.md` §13:
1. **Tier 1 — Declarative Content Blocks:** Zero-code JSON Schema validated blocks (conjugation tables, callouts, dialogue cards).
2. **Tier 2 — Sandboxed UI / Exercise Plugins:** Framework-agnostic Web Components running inside `<iframe sandbox="allow-scripts">` with strict CSP (`no allow-same-origin`) communicating via versioned `postMessage` JSON-RPC (`ExercisePlugin` v1). Only the host app writes `review_log` and updates FSRS state.
3. **Tier 3 — Server-Side WASM Plugins (WebAssembly / Extism):** Capability-gated tokenizers, lemmatizers, script transliterators (`sr-Cyrl` ↔ `sr-Latn`), custom answer graders, and legacy SRS schedulers (`SM-2`, `Leitner`) with strict CPU/memory caps and zero ambient network/FS access.
4. **Verification & Trust Gating:** Static analysis, manifest capability review, cryptographic signing, and manual review before a plugin receives **"Official / Verified"** badge status.

## Why It Is Parked for v1

Built-in schema-validated exercises (`flashcard`, `typed`, `cloze`, `multiple_choice`, `word_bank`) cover v1 pedagogy cleanly without exposing untrusted code execution or moderation overhead before Qrim has an active creator ecosystem.
