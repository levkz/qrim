package main

import (
	"context"
	"log"
	"log/slog"
	"os/signal"
	"qrim/internal/app"
	"qrim/internal/platform/logger"
	"syscall"
)

func main() {
	logger := logger.New()
	slog.SetDefault(logger)
	ctx, stop := signal.NotifyContext(
		context.Background(),
		syscall.SIGINT,
		syscall.SIGTERM,
	)
	defer stop()

	app, err := app.New(ctx)
	if err != nil {
		log.Fatal(err)
	}

	if err := app.Run(ctx); err != nil {
		log.Fatal(err)
	}
}
