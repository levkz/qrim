package app

import (
	"context"
	"database/sql"
)

type App struct {
	Config Config
	DB     *sql.DB
	Server *Server
}

func New(ctx context.Context) (*App, error) {
	cfg := LoadConfig()

	db, err := sql.Open("pgx", cfg.DatabaseURL)
	if err != nil {
		return nil, err
	}

	server := NewServer(cfg, db)

	return &App{
		Config: cfg,
		DB:     db,
		Server: server,
	}, nil
}

func (a *App) Run(ctx context.Context) error {

	return a.Server.Run(ctx)
}
