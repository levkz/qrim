import type { AccountExportBundle, DeckExportBundle } from '@qrim/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QrimApiClient } from '~/lib/api';
import { usePortability } from './use-portability';

const mockGet = vi.fn();

const mockClient = {
  GET: mockGet,
} as unknown as QrimApiClient;

vi.mock('~/lib/api', () => ({
  useApiClient: () => mockClient,
}));

describe('usePortability composable', () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  const deckId = '01941234-0000-7000-8000-000000000001';

  it('exports decks in csv, markdown, and json formats', async () => {
    mockGet.mockResolvedValueOnce({
      data: 'front,back\nbonjour,hello',
      response: { ok: true, status: 200 },
    });
    mockGet.mockResolvedValueOnce({
      data: '# Deck\n| Front | Back |\n|---|---|\n| bonjour | hello |',
      response: { ok: true, status: 200 },
    });
    const mockJsonBundle: DeckExportBundle = {
      deck: {
        id: deckId,
        userId: 'user-1',
        languageCode: 'fra',
        title: 'French Core',
        description: '',
        isPublic: false,
        createdAt: '2026-12-28T00:00:00.000Z',
        updatedAt: '2026-12-28T00:00:00.000Z',
      },
      cards: [],
      facets: [],
      exportedAt: '2026-12-28T00:00:00.000Z',
    };
    mockGet.mockResolvedValueOnce({
      data: mockJsonBundle,
      response: { ok: true, status: 200 },
    });

    const { exportDeck, isExporting } = usePortability();

    await exportDeck(deckId, 'csv', 'French Core');
    expect(mockGet).toHaveBeenCalledWith(
      '/v1/decks/{id}/export',
      expect.objectContaining({
        params: { path: { id: deckId }, query: { format: 'csv' } },
        parseAs: 'text',
      }),
    );

    await exportDeck(deckId, 'markdown', 'French Core');
    expect(mockGet).toHaveBeenCalledWith(
      '/v1/decks/{id}/export',
      expect.objectContaining({
        params: { path: { id: deckId }, query: { format: 'markdown' } },
        parseAs: 'text',
      }),
    );

    await exportDeck(deckId, 'json', 'French Core');
    expect(mockGet).toHaveBeenCalledWith(
      '/v1/decks/{id}/export',
      expect.objectContaining({
        params: { path: { id: deckId }, query: { format: 'json' } },
      }),
    );

    expect(isExporting.value).toBe(false);
  });

  it('exports reviews and full account bundle', async () => {
    mockGet.mockResolvedValueOnce({
      data: 'reviewId,cardId,rating\n1,1,3',
      response: { ok: true, status: 200 },
    });
    const mockAccount: Partial<AccountExportBundle> = {
      version: '1.0',
      exportedAt: '2026-12-28T00:00:00.000Z',
      user: { id: 'user-1', email: 'test@example.com', name: 'Tester' },
    };
    mockGet.mockResolvedValueOnce({
      data: mockAccount,
      response: { ok: true, status: 200 },
    });

    const { exportReviews, exportAccount } = usePortability();

    await exportReviews('csv');
    expect(mockGet).toHaveBeenCalledWith(
      '/v1/reviews/export',
      expect.objectContaining({
        params: { query: { format: 'csv' } },
        parseAs: 'text',
      }),
    );

    await exportAccount();
    expect(mockGet).toHaveBeenCalledWith('/v1/me/export');
  });
});
