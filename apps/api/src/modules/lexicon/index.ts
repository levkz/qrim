export { createLexiconRepository, type LexiconRepository } from './repository';
export { createLexiconRoutes } from './routes';
export {
  concepts,
  exampleSenses,
  examples,
  forms,
  languages,
  lexemes,
  pronunciations,
  senses,
} from './schema';
export {
  type CreateLexiconServiceDeps,
  createLexiconService,
  type LexiconService,
} from './service';
