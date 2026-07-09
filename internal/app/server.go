package app

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"net/http"
	"time"
)

type Server struct {
	http *http.Server
}

func NewServer(
	cfg Config,
	db *sql.DB,
) *Server {
	mux := http.NewServeMux()

	courseRepo := courses.NewRepository(db)
	courseSvc := courses.NewService(courseRepo)

	courses.RegisterHandlers(
		mux,
		courseSvc,
	)

	return &Server{
		http: &http.Server{
			Addr:    ":" + cfg.Port,
			Handler: mux,
		},
	}
}

func (s *Server) Run(ctx context.Context) error {
	errCh := make(chan error, 1)

	go func() {
		slog.Info("starting http server",
			"addr", s.http.Addr)

		if err := s.http.ListenAndServe(); err != nil &&
			!errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	select {
	case <-ctx.Done():
		slog.Info("context cancelled")

	case err := <-errCh:
		return err
	}

	shutdownCtx, cancel := context.WithTimeout(
		context.Background(),
		10*time.Second,
	)
	defer cancel()

	slog.Info("shutting down http server")

	return s.http.Shutdown(shutdownCtx)
}
