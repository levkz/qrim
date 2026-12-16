import { createApp } from './app';
import { loadConfig } from './config';
import { createDb } from './db/client';
import { createLogger } from './lib/logger';
import { createAuth } from './modules/identity';
import { DEFAULT_CAPABILITIES } from './modules/system';
import { createUsersRepository, createUsersService } from './modules/users';

const config = loadConfig();
const logger = createLogger(config.NODE_ENV);
const { db, pool } = createDb(config.DATABASE_URL);

const auth = createAuth({
  db,
  secret: config.BETTER_AUTH_SECRET,
  baseUrl: config.BETTER_AUTH_URL,
  trustedOrigins: [config.CORS_ORIGIN],
});

const usersRepo = createUsersRepository();
const usersService = createUsersService({ db, repo: usersRepo });

const app = createApp({
  corsOrigin: config.CORS_ORIGIN,
  logger,
  capabilities: DEFAULT_CAPABILITIES,
  auth,
  usersService,
});

const server = Bun.serve({
  port: config.PORT,
  fetch: app.fetch,
});

logger.info({ port: server.port, env: config.NODE_ENV }, 'Qrim API server started');

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  logger.info({ signal }, 'Shutting down Qrim API server');
  await server.stop();
  await pool.end();
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
