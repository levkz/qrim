import { createApp } from './app';
import { loadConfig } from './config';
import { createDb } from './db/client';
import { createLogger } from './lib/logger';
import { createAnnotationsRepository, createAnnotationsService } from './modules/annotations';
import { createCoursesRepository, createCoursesService } from './modules/courses';
import { createDecksRepository, createDecksService } from './modules/decks';
import {
  buildSocialProvidersConfig,
  createAuth,
  createIdentityService,
  createPatRepository,
  getEnabledOAuthProviders,
} from './modules/identity';
import { createInputService } from './modules/input';
import { createLexiconRepository, createLexiconService } from './modules/lexicon';
import { createLoadoutsRepository, createLoadoutsService } from './modules/loadouts';
import { createFsrs6Scheduler, createSrsRepository, createSrsService } from './modules/srs';
import { DEFAULT_CAPABILITIES } from './modules/system';
import { createUsersRepository, createUsersService } from './modules/users';

const config = loadConfig();
const logger = createLogger(config.NODE_ENV);
const { db, pool } = createDb(config.DATABASE_URL);

const socialProviders = buildSocialProvidersConfig(config);
const oauthProviders = getEnabledOAuthProviders(socialProviders);

const auth = createAuth({
  db,
  secret: config.BETTER_AUTH_SECRET,
  baseUrl: config.BETTER_AUTH_URL,
  trustedOrigins: [config.CORS_ORIGIN],
  socialProviders,
});

const identityService = createIdentityService({
  db,
  repo: createPatRepository(),
});

const usersRepo = createUsersRepository();
const usersService = createUsersService({
  db,
  repo: usersRepo,
  decksService: () => decksService,
  srsService: () => srsService,
  loadoutsService: () => loadoutsService,
  annotationsService: () => annotationsService,
});
const inputService = createInputService();
const lexiconService = createLexiconService({ db, repo: createLexiconRepository() });
const srsService = createSrsService({
  db,
  repo: createSrsRepository(),
  scheduler: createFsrs6Scheduler(),
  usersService,
});
const decksService = createDecksService({
  db,
  repo: createDecksRepository(),
  srsService,
});
const loadoutsService = createLoadoutsService({
  db,
  repo: createLoadoutsRepository(),
  srsService,
  decksService,
  lexiconService,
});
const coursesService = createCoursesService({
  db,
  repo: createCoursesRepository(),
  srsService,
});
const annotationsService = createAnnotationsService({
  db,
  repo: createAnnotationsRepository(),
});

const app = createApp({
  corsOrigin: config.CORS_ORIGIN,
  logger,
  capabilities: DEFAULT_CAPABILITIES,
  auth,
  identityService,
  oauthProviders,
  usersService,
  inputService,
  lexiconService,
  decksService,
  srsService,
  loadoutsService,
  coursesService,
  annotationsService,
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
