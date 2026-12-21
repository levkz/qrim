# Backend Conventions (`apps/api` — Bun + Hono + Drizzle + Better Auth + `pg-boss`)

> Guide to idiomatic server-side TypeScript in Qrim. Designed so every module stays modular, strictly typed, and easy to test.

Related documents: [AGENTS.md](../../AGENTS.md) · [Global TypeScript Conventions](./typescript.md) · [System Architecture](../architecture.md)

---

## 1. Feature-Oriented Module Layout

Backend code lives under `apps/api/src/` using a strict **feature-oriented modular monolith** layout (no global `controllers/` + `services/` + `repositories/` buckets):

```text
apps/api/src/
├── config.ts                 # Zod-validated env config (read once at startup)
├── app.ts                    # Hono app assembly, middleware pipeline, error handler
├── server.ts                 # Bun entrypoint + graceful shutdown
├── db/
│   ├── client.ts             # pg/Bun pool + Drizzle instance (casing: 'snake_case')
│   ├── migrations/           # Committed drizzle-kit SQL migrations
│   ├── outbox.ts             # Shared transactional outbox table & helper
│   └── schema.ts             # Re-exports module schemas for drizzle-kit ONLY
├── lib/
│   ├── errors.ts             # AppError hierarchy -> RFC 9457 Problem Details
│   ├── logger.ts             # Structured JSON logger (pino)
│   ├── auth.ts               # Better Auth configuration & request resolver
│   ├── jobs.ts               # pg-boss setup & worker registration
│   └── ids.ts                # UUIDv7 generator
└── modules/
    ├── decks/
    │   ├── schema.ts         # Drizzle pgTable definitions + Zod API DTOs
    │   ├── repository.ts     # SQL queries ONLY for decks tables
    │   ├── service.ts        # Business logic, authz, transactions, outbox
    │   ├── routes.ts         # @hono/zod-openapi route definitions & handlers
    │   ├── service.test.ts   # Unit tests (fake repository)
    │   ├── routes.int.test.ts# Integration tests (app.request + test Postgres)
    │   └── index.ts          # Public barrel: router + Service interface ONLY
    ├── srs/
    ├── lexicon/
    └── ...
```

### Strict Layer Responsibilities

| File | Allowed | Forbidden |
|---|---|---|
| `schema.ts` | Drizzle `pgTable` tables, Zod request/response schemas, inferred types | DB queries, HTTP logic, side effects |
| `repository.ts` | Drizzle queries scoped strictly to this module's tables; accepts `db \| tx` | Auth checks, business rules, importing other modules' tables |
| `service.ts` | Domain rules, ownership/permission checks, `db.transaction`, writing `outbox_events` | Importing Hono (`Context`), parsing raw HTTP headers/cookies |
| `routes.ts` | `createRoute(...)`, reading `c.get('user')`, `c.req.valid(...)`, calling `service` | Raw SQL / Drizzle calls, business logic, `try/catch` boilerplate |
| `index.ts` | Exporting `create<Feature>Module()` factory, `<Feature>Service` interface, public types | Exporting `repository.ts` or internal Drizzle tables to other modules |

**Cross-module rule:** Module `A` may import only `modules/B/index.ts` (specifically `BService` interface and public DTOs)—never `modules/B/repository.ts` or `modules/B/schema.ts` tables directly.

---

## 2. Environment & Dependency Injection

- **Never read `process.env` or `Bun.env` inside modules.** Parse and validate all environment variables once at boot in `apps/api/src/config.ts` using Zod:

```ts
// apps/api/src/config.ts
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  S3_ENDPOINT: z.string().url().optional(),
});

export type AppConfig = z.infer<typeof EnvSchema>;

export function loadConfig(env: Record<string, string | undefined> = Bun.env): AppConfig {
  return EnvSchema.parse(env);
}
```

- **Explicit dependency wiring (composition root):** Modules receive dependencies (`db`, `config`, sibling service interfaces) via factory functions (`createDecksService({ repo, lexiconService })`) instead of importing global singletons. This keeps unit tests fast and free of global mocks.

---

## 3. Error Handling (RFC 9457 Problem Details)

Services throw typed `AppError` subclasses; routes never catch errors manually—one global `app.onError()` handler translates them into standard `application/problem+json` responses.

```ts
// apps/api/src/lib/errors.ts
export class AppError extends Error {
  constructor(
    public readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super(404, 'RESOURCE_NOT_FOUND', `${resource} (${id}) not found`);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(403, 'FORBIDDEN', message);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, 'CONFLICT', message);
  }
}
```

**Global Hono error mapper:**
- `AppError` → returns `status` + `{ type: "https://qrim.org/errors/" + err.code, title: err.code, status: err.status, detail: err.message, code: err.code, requestId, details: err.details }` with `Content-Type: application/problem+json`.
- Zod validation failure → returns `422` with structured field errors.
- Unknown / unexpected `Error` → logs full stack trace + `requestId` via `pino` and returns `500` **without** leaking SQL errors, table names, or stack traces to clients.

---

## 4. Middleware Pipeline Order

Register global middleware in `apps/api/src/app.ts` in this exact order:

1. **Request ID (`requestId()`):** Attaches `X-Request-Id` for tracing across logs and error responses.
2. **Structured Logger (`pino`):** Logs `method`, `path`, `status`, `durationMs`, `requestId`, and `userId` (never log passwords, tokens, or API keys).
3. **Security & CORS (`secureHeaders()`, `cors()`):** Strict allowlisted origins in production.
4. **Rate Limiter:** Per-IP / per-token sliding window (in-memory LRU for single-node MVP).
5. **Auth Context Resolver (`Better Auth`):** Resolves session cookie or `Authorization: Bearer <pat>` into `c.set('auth', sessionOrNull)` without rejecting public routes; protected routes enforce `requireAuth()` / `requireScope(...)` middleware.
6. **OpenAPI Route Handlers** (`app.route('/v1/...', ...)`).
7. **Centralized `app.onError()` & `app.notFound()`**.

---

## 5. Database, Drizzle & Transactions

1. **UUIDv7 everywhere:** Generate primary keys in TypeScript via `uuidv7()` before inserting (`id: uuid('id').primaryKey()`). Never rely on `SERIAL` integers—offline clients generate IDs (`reviewId`, `noteId`) ahead of sync.
2. **Standard user-owned columns:** Include `userId`, `createdAt`, `updatedAt`, and `deletedAt` (soft delete for syncable user content; `review_logs` are immutable and never soft-deleted).
3. **`db | tx` repository pattern:** Every repository method accepts `db: Database | Transaction` so services compose multi-step operations atomically:

```ts
// Inside service.ts
await this.db.transaction(async (tx) => {
  const deck = await this.repo.create(tx, { id, userId, title });
  await writeOutboxEvent(tx, {
    eventType: 'deck.created',
    aggregateId: deck.id,
    payload: { deckId: deck.id, userId },
  });
  return deck;
});
```

4. **Migrations discipline:**
   - Generate SQL migrations with `bun run db:generate` (`drizzle-kit generate`) and commit them.
   - Review generated SQL before committing (especially indexes on `pg_trgm`, `pgvector`, and composite keys).
   - **Never** use `drizzle-kit push` against staging or production.

---

## 6. Background Jobs (`pg-boss`) & Transactional Outbox

- **Never block HTTP requests** on slow or fallible work: AI inference, FSRS-6 WASM parameter optimization, course Markdown compilation, corpus imports, and `deck_facets` recomputation run asynchronously.
- **Transactional Outbox → `pg-boss`:** Services write an `outbox_events` row inside the same DB transaction as the domain mutation; a lightweight dispatcher enqueues jobs to `pg-boss` so state and async work never drift.
- **Job handler rules:**
  - Define every job's payload with a Zod schema and `.parse()` on entry.
  - Make every job handler **idempotent** (safe if `pg-boss` delivers a job more than once).

---

## 7. OpenAPI 3.1 & HTTP Conventions

- **Every endpoint uses `createRoute(...)` (`@hono/zod-openapi`)**—this guarantees `/openapi.json`, the interactive **Scalar** API reference at `/docs` (`@scalar/hono-api-reference`), and generated `@qrim/client` SDKs never drift from the server.
- **Cursor pagination:** List endpoints accept `?cursor=<opaque>&limit=50` (clamped `1..100`) and return `{ items: T[], nextCursor: string | null }`.
- **Idempotency:** Mutations like `POST /v1/reviews/batch` deduplicate on `reviewId` (`ON CONFLICT (review_id) DO NOTHING`) and general write endpoints respect `Idempotency-Key`.
- **HTTP Caching:** Public read endpoints (`GET /v1/courses/:id`, `GET /v1/lexicon/senses/:id`, `GET /v1/input-mappings`) emit `ETag` and `Cache-Control` headers so CDNs and clients skip redundant transfers.
- **SSE Streaming:** AI chat endpoints use Hono's `streamSSE(...)` with typed JSON event frames (`delta`, `tool_call`, `done`, `error`).

---

## 8. Testing Backend Code

1. **Service unit tests (`service.test.ts`):** Pass an in-memory fake repository implementing the repository interface—tests run in milliseconds and verify authorization, edge cases, and business rules.
2. **Route + DB integration tests (`routes.int.test.ts`):** Call `app.request('/v1/decks', { method: 'POST', ... })` directly against a real test PostgreSQL database (isolated per test via transaction rollback or schema truncation). Always test:
   - Validation failures (`422`)
   - Unauthenticated (`401`) and cross-user forbidden access (`403`)
   - Happy path + DB persistence + idempotency on retries
