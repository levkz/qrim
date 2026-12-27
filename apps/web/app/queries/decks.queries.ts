import type {
  AccountExportBundle,
  CrdsImportRequest,
  CrdsImportResponse,
  CreateDeckCardInput,
  CreateDeckInput,
  CreateSmartTagInput,
  CsvImportRequest,
  CsvImportResponse,
  DeckCard,
  DeckCardPage,
  DeckDetail,
  DeckExportBundle,
  DeckPage,
  EnrollDeckRequest,
  EnrollDeckResponse,
  SmartTag,
  SrsStats,
  UpdateDeckCardInput,
  UpdateDeckInput,
} from '@qrim/shared';
import type { QrimApiClient } from '~/lib/api';
import type { DeckCardListFilters, DeckListFilters } from './keys';

function createApiError(
  message: string,
  status: number,
  cause: unknown,
): Error & { status: number } {
  return Object.assign(new Error(message), { status, cause });
}

export async function fetchDecks(
  client: QrimApiClient,
  filters: DeckListFilters = {},
): Promise<DeckPage> {
  const result = await client.GET('/v1/decks', {
    params: {
      query: {
        cursor: filters.cursor,
        limit: filters.limit,
        languageCode: filters.languageCode,
        query: filters.query,
        isPublic: filters.isPublic,
      },
    },
  });
  if (result.data === undefined) {
    throw createApiError('Failed to fetch decks', result.response.status, result.error);
  }
  return result.data;
}

export async function fetchDeck(client: QrimApiClient, deckId: string): Promise<DeckDetail> {
  const result = await client.GET('/v1/decks/{id}', {
    params: { path: { id: deckId } },
  });
  if (result.data === undefined) {
    throw createApiError(`Failed to fetch deck "${deckId}"`, result.response.status, result.error);
  }
  return result.data;
}

export async function createDeck(
  client: QrimApiClient,
  input: CreateDeckInput,
): Promise<DeckDetail> {
  const result = await client.POST('/v1/decks', {
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError('Failed to create deck', result.response.status, result.error);
  }
  return result.data;
}

export async function updateDeck(
  client: QrimApiClient,
  deckId: string,
  input: UpdateDeckInput,
): Promise<DeckDetail> {
  const result = await client.PATCH('/v1/decks/{id}', {
    params: { path: { id: deckId } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(`Failed to update deck "${deckId}"`, result.response.status, result.error);
  }
  return result.data;
}

export async function deleteDeck(client: QrimApiClient, deckId: string): Promise<void> {
  const result = await client.DELETE('/v1/decks/{id}', {
    params: { path: { id: deckId } },
  });
  if (!result.response.ok) {
    throw createApiError(`Failed to delete deck "${deckId}"`, result.response.status, result.error);
  }
}

export async function fetchDeckCards(
  client: QrimApiClient,
  deckId: string,
  filters: DeckCardListFilters = {},
): Promise<DeckCardPage> {
  const result = await client.GET('/v1/decks/{id}/cards', {
    params: {
      path: { id: deckId },
      query: {
        cursor: filters.cursor,
        limit: filters.limit,
        facet: filters.facet,
        smartTagId: filters.smartTagId,
        smartTagQuery: filters.smartTagQuery,
      },
    },
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to fetch cards for deck "${deckId}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function createDeckCard(
  client: QrimApiClient,
  deckId: string,
  input: CreateDeckCardInput,
): Promise<DeckCard> {
  const result = await client.POST('/v1/decks/{id}/cards', {
    params: { path: { id: deckId } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to add card to deck "${deckId}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function updateDeckCard(
  client: QrimApiClient,
  deckId: string,
  cardId: string,
  input: UpdateDeckCardInput,
): Promise<DeckCard> {
  const result = await client.PATCH('/v1/decks/{id}/cards/{cardId}', {
    params: { path: { id: deckId, cardId } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(`Failed to update card "${cardId}"`, result.response.status, result.error);
  }
  return result.data;
}

export async function deleteDeckCard(
  client: QrimApiClient,
  deckId: string,
  cardId: string,
): Promise<void> {
  const result = await client.DELETE('/v1/decks/{id}/cards/{cardId}', {
    params: { path: { id: deckId, cardId } },
  });
  if (!result.response.ok) {
    throw createApiError(`Failed to delete card "${cardId}"`, result.response.status, result.error);
  }
}

export async function importCrdsDeck(
  client: QrimApiClient,
  input: CrdsImportRequest,
): Promise<CrdsImportResponse> {
  const result = await client.POST('/v1/decks/import/crds', {
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError('Failed to import CRDS YAML deck', result.response.status, result.error);
  }
  return result.data;
}

export async function importCsvDeck(
  client: QrimApiClient,
  input: CsvImportRequest,
): Promise<CsvImportResponse> {
  const result = await client.POST('/v1/decks/import/csv', {
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError('Failed to import CSV deck', result.response.status, result.error);
  }
  return result.data;
}

export async function enrollDeck(
  client: QrimApiClient,
  deckId: string,
  input?: EnrollDeckRequest,
): Promise<EnrollDeckResponse> {
  const result = await client.POST('/v1/decks/{id}/enroll', {
    params: { path: { id: deckId } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to enroll deck "${deckId}" in SRS`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function fetchSmartTags(client: QrimApiClient): Promise<ReadonlyArray<SmartTag>> {
  const result = await client.GET('/v1/smart-tags');
  if (result.data === undefined) {
    throw createApiError('Failed to fetch smart tags', result.response.status, result.error);
  }
  return result.data.items as unknown as ReadonlyArray<SmartTag>;
}

export async function createSmartTag(
  client: QrimApiClient,
  input: CreateSmartTagInput,
): Promise<SmartTag> {
  const result = await client.POST('/v1/smart-tags', {
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError('Failed to create smart tag', result.response.status, result.error);
  }
  return result.data as unknown as SmartTag;
}

export async function deleteSmartTag(client: QrimApiClient, id: string): Promise<void> {
  const result = await client.DELETE('/v1/smart-tags/{id}', {
    params: { path: { id } },
  });
  if (!result.response.ok) {
    throw createApiError(
      `Failed to delete smart tag "${id}"`,
      result.response.status,
      result.error,
    );
  }
}

export async function fetchSrsStats(client: QrimApiClient, asOf?: string): Promise<SrsStats> {
  const result = await client.GET('/v1/srs/stats', {
    params: {
      query: { asOf },
    },
  });
  if (result.data === undefined) {
    throw createApiError('Failed to fetch SRS stats', result.response.status, result.error);
  }
  return result.data;
}

export async function exportDeck(
  client: QrimApiClient,
  deckId: string,
  format: 'json' | 'markdown' | 'csv',
): Promise<DeckExportBundle | string> {
  if (format === 'json') {
    const result = await client.GET('/v1/decks/{id}/export', {
      params: {
        path: { id: deckId },
        query: { format },
      },
    });
    if (result.data === undefined) {
      throw createApiError(
        `Failed to export deck "${deckId}" as JSON`,
        result.response.status,
        result.error,
      );
    }
    return result.data as DeckExportBundle;
  }

  const result = await client.GET('/v1/decks/{id}/export', {
    params: {
      path: { id: deckId },
      query: { format },
    },
    parseAs: 'text',
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to export deck "${deckId}" as ${format}`,
      result.response.status,
      result.error,
    );
  }
  return result.data as string;
}

export async function exportReviews(
  client: QrimApiClient,
  format: 'csv' | 'jsonl',
): Promise<string> {
  const result = await client.GET('/v1/reviews/export', {
    params: {
      query: { format },
    },
    parseAs: 'text',
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to export reviews as ${format}`,
      result.response.status,
      result.error,
    );
  }
  return result.data as string;
}

export async function exportAccount(client: QrimApiClient): Promise<AccountExportBundle> {
  const result = await client.GET('/v1/me/export');
  if (result.data === undefined) {
    throw createApiError(
      'Failed to export account backup bundle',
      result.response.status,
      result.error,
    );
  }
  return result.data as unknown as AccountExportBundle;
}
