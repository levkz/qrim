# Global TypeScript & Monorepo Conventions

> Applies to every workspace (`apps/*` and `packages/*`). Read alongside [Backend Conventions](./backend.md) or [Frontend Conventions](./frontend.md).

Related documents: [AGENTS.md](../../AGENTS.md) · [System Architecture](../architecture.md)

---

## 1. Strict TypeScript Only (Zero Raw JS)

- **No `.js`, `.mjs`, or `.cjs` files anywhere in the repository** — including tooling configs (`nuxt.config.ts`, `drizzle.config.ts`, `playwright.config.ts`).
- Every package inherits from a root `tsconfig.base.json` with strict compiler flags enforced:

```jsonc
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "allowJs": false,
    "checkJs": false,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "exactOptionalPropertyTypes": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "skipLibCheck": true
  }
}
```

> **Why `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`?** Language data involves heavy dictionary/array indexing and optional fields (dialects, notes, hints). Enabling both flags upfront prevents silent `undefined` runtime crashes and `undefined` vs. omitted key bugs in JSON PATCH updates.

---

## 2. Type Safety & Zod Single Source of Truth

1. **Ban `any`:** Use `unknown` for truly arbitrary inputs and narrow with type guards or Zod.
2. **Ban `!` non-null assertions in production code:** Handle missing values explicitly (`if (!item) throw new NotFoundError(...)`). (Allowed sparingly in tests after an `expect(...).toBeDefined()` guard.)
3. **Never suppress errors with `@ts-ignore`:** If an upstream library bug forces an escape hatch, use `@ts-expect-error` with a one-line explanation and link/TODO.
4. **Explicit boundary types:** All exported functions, service interfaces, and Vue composable return types must declare explicit return types so broken contracts fail at the definition site rather than deep inside callers.
5. **`type` vs. `interface`:**
   - Use `interface` for behavioral contracts (module services, repository interfaces, plugin bridges).
   - Use `type` for data shapes, unions, discriminated variants, and Zod inferences.
6. **Zod as single source of truth:** Define runtime schemas in `@qrim/shared` or module `schema.ts` and infer TypeScript types from them (`export type Deck = z.infer<typeof DeckSchema>`). Never hand-duplicate a DTO type separately from its validator.
7. **Discriminated unions over loose booleans:** Prefer `{ status: 'idle' } | { status: 'syncing'; pendingCount: number } | { status: 'error'; message: string }` over `{ isSyncing: boolean; error?: string }`.

---

## 3. Naming & Case Conventions

| Artifact | Convention | Example |
|---|---|---|
| TypeScript files & directories | `kebab-case.ts` | `review-log.ts`, `query-keys.ts` |
| Vue components | `PascalCase.vue` | `FlashcardPrompt.vue` |
| Vue composables | `useCamelCase.ts` | `useReviewSession.ts` |
| Pinia stores | `use<Name>Store` in `stores/<name>.ts` | `stores/workspace.ts` |
| Types, Interfaces, Classes, Enums | `PascalCase` | `DeckService`, `NotFoundError` |
| Variables, functions, JSON API fields | `camelCase` | `desiredRetention`, `nextCursor` |
| PostgreSQL tables & columns | `snake_case` (plural table names) | `review_logs`, `user_id` |
| Environment variables | `SCREAMING_SNAKE_CASE` | `DATABASE_URL`, `BETTER_AUTH_SECRET` |
| Workspace packages | `@qrim/<kebab-case>` | `@qrim/shared`, `@qrim/markdown` |

**Drizzle casing bridge:** Configure Drizzle with `casing: 'snake_case'` so TypeScript property names stay `camelCase` (`userId`, `createdAt`) while PostgreSQL columns stay `snake_case` (`user_id`, `created_at`) automatically.

---

## 4. Monorepo Packages & Dependency Direction

```text
apps/api  ──▶  packages/shared, packages/markdown, packages/input-mapping
apps/web  ──▶  packages/client, packages/shared, packages/markdown, packages/input-mapping
packages/client ──▶ (generated from OpenAPI 3.1 spec emitted by apps/api)
```

- **Shared packages (`packages/*`)** must have zero dependency on HTTP servers, PostgreSQL, or Vue/Nuxt.
- Keep functions small, cohesive, and pure wherever possible (especially SRS math wrappers, Levenshtein grading, compose trigger expansion, and Markdown AST transforms) so they are trivially unit-tested in `bun test`.

---

## 5. Linting, Formatting & Testing

- **Single formatter & linter — Biome:** Configured at the repo root (`biome.json`). Zero Prettier/ESLint conflicts.
  - Rules enforced: `noExplicitAny`, `noUnusedImports`, `noUnusedVariables`, `useImportType` (matching `verbatimModuleSyntax`), `noNonNullAssertion`.
- **Testing standards:**
  - **Unit tests (`*.test.ts`):** Colocated next to the module (`mapping.test.ts`, `service.test.ts`). Prefer **table-driven tests** (`test.each([...])`) for parsers, grading, compose triggers, and validation rules.
  - **Integration tests (`*.int.test.ts`):** Test Hono routes + Drizzle repositories against a real ephemeral PostgreSQL instance (`docker-compose.yml` test DB), never mocked SQL strings.
  - **Component & E2E tests:** Vitest + `@vue/test-utils` for Nuxt composables/components; Playwright for critical user flows (sign in, review card, offline queue flush, create note).

---

## 6. Comments, Docstrings & Error Discipline

- Add concise JSDoc comments (`/** ... */`) on exported package APIs, composable contracts, and non-obvious domain invariants (e.g., why sibling cards are buried or why FSRS same-day reviews skip day-increment).
- Comment **why**, not **what**.
- Never swallow errors silently (`catch {}`). Either handle with a typed fallback, enrich and rethrow, or log structured context and return an explicit error state.
