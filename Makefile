generate:
	buf generate
	sqlc generate -f sql/sqlc.yaml

migrate:
	goose -dir sql/migrations up

migrate-down:
	goose -dir sql/migrations down

dev:
	go run ./cmd/api
