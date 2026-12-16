import { createApp } from '../app';
import { createLogger } from '../lib/logger';
import { DEFAULT_CAPABILITIES } from '../modules/system';

const logger = createLogger('test');
const app = createApp({
  corsOrigin: 'http://localhost:3000',
  logger,
  capabilities: DEFAULT_CAPABILITIES,
});

const document = app.getOpenAPI31Document({
  openapi: '3.1.0',
  info: {
    title: 'Qrim API',
    version: '0.1.0',
  },
});

const outputUrl = new URL('../../openapi.json', import.meta.url);
await Bun.write(outputUrl, `${JSON.stringify(document, null, 2)}\n`);
