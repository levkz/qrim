# Qrim

A community-driven language learning platform where anyone can create, share, and complete interactive language courses.

## Tech Stack

### Backend

- Go
- ConnectRPC
- Protocol Buffers
- PostgreSQL
- sqlc
- pgx
- Goose
- Buf
- slog

### Frontend

- Nuxt 4
- TypeScript
- ConnectRPC TypeScript client
- Vue 3

## Project Structure

```text
.
├── cmd/
│   └── api/
│       └── main.go          # Application entrypoint
│
├── internal/
│   ├── app/                 # Application bootstrap
│   ├── platform/            # Shared infrastructure
│   │   ├── db/
│   │   ├── logger/
│   │   ├── auth/
│   │   └── storage/
│   │
│   ├── auth/
│   ├── users/
│   ├── courses/
│   ├── lessons/
│   ├── exercises/
│   └── progress/
│
├── proto/                   # API definitions
│   └── language/
│       └── v1/
│
├── sql/
│   ├── migrations/          # Goose migrations
│   ├── queries/             # sqlc queries
│   └── sqlc.yaml
│
├── gen/
│   ├── go/                  # Generated protobuf Go code
│   ├── ts/                  # Generated TypeScript client
│   └── sqlc/                # Generated database code
│
├── frontend/                # Nuxt application
│
├── buf.yaml
├── buf.gen.yaml
├── go.mod
└── README.md
```

## Architecture

The project follows a feature-oriented structure rather than organizing code by technical layers.

Instead of:

```text
handlers/
services/
repositories/
models/
```

each feature owns its own implementation:

```text
courses/
    handler.go
    service.go
    repository.go
    model.go

users/
    handler.go
    service.go
    repository.go
```

This keeps business logic localized and makes the codebase easier to navigate as it grows.

## API

The API is defined using Protocol Buffers.

Source files live in:

```text
proto/
```

Generated artifacts include:

- Go server types
- ConnectRPC handlers
- TypeScript client for the frontend

Generate code with:

```bash
buf generate
```

## Database

The project uses PostgreSQL.

### Migrations

Database schema changes are managed with Goose.

```text
sql/migrations/
```

Apply migrations:

```bash
goose -dir sql/migrations up
```

### Queries

Application queries are written by hand in SQL.

```text
sql/queries/
```

`sqlc` generates type-safe Go code from these queries.

Generate database code:

```bash
sqlc generate -f sql/sqlc.yaml
```

No ORM is used.

## Logging

Logging uses Go's standard `log/slog` package.

Logs should be structured and include useful contextual fields whenever possible.

Example:

```go
slog.Info(
    "course created",
    "course_id", course.ID,
    "author_id", course.AuthorID,
)
```

## Development

### Generate code

```bash
buf generate
sqlc generate -f sql/sqlc.yaml
```

### Run migrations

```bash
goose -dir sql/migrations up
```

### Run the backend

```bash
go run ./cmd/api
```

### Run the frontend

```bash
cd frontend
npm install
npm run dev
```

## Design Principles

- Feature-oriented project structure
- Contract-first API development
- SQL-first database access
- Type-safe generated clients
- Minimal dependencies
- Keep business logic in services
- Keep repositories focused on persistence
- Prefer composition over inheritance
- Use the Go standard library whenever practical

## Future Features

- User authentication
- Community-created courses
- Lesson editor
- Interactive exercises
- Flashcards
- Progress tracking
- Course ratings and reviews
- Discussions
- Search
- Course versioning
- Media uploads
- Notifications

## License

TBD
