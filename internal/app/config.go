package app

import (
	"fmt"
	"os"
)

func mustenv(key string) string {
	value := os.Getenv(key)
	if value == "" {
		panic(fmt.Sprintf("environment variable %s is required but not set", key))
	}
	return value
}

func getenv(key string, defVal string) string {
	value := os.Getenv(key)
	if value == "" {
		value = defVal
	}
	return value
}

type Config struct {
	Port string

	DatabaseURL string

	RedisURL string
}

func LoadConfig() Config {
	return Config{
		Port:        getenv("PORT", "8080"),
		DatabaseURL: mustenv("DATABASE_URL"),
		RedisURL:    getenv("REDIS_URL", ""),
	}
}
