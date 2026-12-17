export { createDecksRepository, type DecksRepository } from './repository';
export { createDecksRoutes } from './routes';
export { deckCards, deckFacets, decks, smartTags } from './schema';
export {
  type CreateDecksServiceDeps,
  createDecksService,
  type DecksService,
} from './service';
