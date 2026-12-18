---
id: IDEA-001
title: Visual Course Builder (Hiding Markdown & YAML)
status: parked
risk: high
origin_phase: Phase 2–3
risk_factors:
  - Non-technical language teachers reject raw Markdown, directives, and YAML manifests
  - Building a WYSIWYG course IDE that round-trips losslessly to structured YAML/Markdown is a multi-month frontend project
  - Premature before proving at least one complete concierge course with learners
unlock_trigger: "3+ non-technical teachers actively commit to authoring a course module and hit friction with starter templates"
related_features:
  - F18
  - F20
---

# IDEA-001: Visual Course Builder (Hiding Markdown & YAML)

## Preserved Concept

"Content as code" (`qrim.yaml` + Extended Markdown directives `:word`, `:theory`, `::audio`, `:::exercise`) is a great underlying storage and compilation format, **provided non-technical educators and native-speaker contributors never have to see raw YAML or directive syntax**.

A visual studio would layer an intuitive form + block-editor authoring workspace over `@qrim/markdown`:
- Drag-and-drop unit/lesson/CEFR can-do outline editor generating `qrim.yaml`.
- Guided visual exercise cards (Cloze blank-selector by highlighting words in a sentence, multiple-choice distractor form, audio clip uploader) serializing cleanly to `:::exercise{...}` blocks.
- Live split-preview showing mobile and desktop learner views as the teacher types.

## Why It Is Parked for v1

In v1, the pilot A1 French course is authored by the founder (optionally co-authored concierge-style with 1 partner tutor where the founder handles formatting). Building a full visual course IDE before validating learner retention on Pilot Course #1 risks spending months on an authoring tool nobody uses yet.
