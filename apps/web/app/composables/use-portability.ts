import type { Ref } from 'vue';
import { ref } from 'vue';
import { useApiClient } from '~/lib/api';
import {
  exportAccount as apiExportAccount,
  exportDeck as apiExportDeck,
  exportReviews as apiExportReviews,
} from '~/queries/decks.queries';

function triggerDownload(filename: string, data: string | Blob, mimeType: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  const blob = typeof data === 'string' ? new Blob([data], { type: mimeType }) : data;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'export'
  );
}

export type UsePortabilityReturn = {
  isExporting: Ref<boolean>;
  exportDeck: (
    deckId: string,
    format: 'json' | 'markdown' | 'csv',
    deckTitle?: string,
  ) => Promise<void>;
  exportReviews: (format: 'csv' | 'jsonl') => Promise<void>;
  exportAccount: () => Promise<void>;
};

export function usePortability(): UsePortabilityReturn {
  const client = useApiClient();
  const isExporting = ref(false);

  async function exportDeck(
    deckId: string,
    format: 'json' | 'markdown' | 'csv',
    deckTitle?: string,
  ): Promise<void> {
    isExporting.value = true;
    try {
      const result = await apiExportDeck(client, deckId, format);
      const baseName = sanitizeFilename(deckTitle ?? `deck-${deckId}`);
      if (format === 'json') {
        const jsonText = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
        triggerDownload(`${baseName}.json`, jsonText, 'application/json');
      } else if (format === 'markdown') {
        triggerDownload(`${baseName}.md`, result as string, 'text/markdown;charset=utf-8');
      } else {
        triggerDownload(`${baseName}.csv`, result as string, 'text/csv;charset=utf-8');
      }
    } finally {
      isExporting.value = false;
    }
  }

  async function exportReviews(format: 'csv' | 'jsonl'): Promise<void> {
    isExporting.value = true;
    try {
      const text = await apiExportReviews(client, format);
      const timestamp = new Date().toISOString().slice(0, 10);
      if (format === 'csv') {
        triggerDownload(`qrim-reviews-${timestamp}.csv`, text, 'text/csv;charset=utf-8');
      } else {
        triggerDownload(
          `qrim-reviews-${timestamp}.jsonl`,
          text,
          'application/x-ndjson;charset=utf-8',
        );
      }
    } finally {
      isExporting.value = false;
    }
  }

  async function exportAccount(): Promise<void> {
    isExporting.value = true;
    try {
      const bundle = await apiExportAccount(client);
      const timestamp = new Date().toISOString().slice(0, 10);
      const jsonText = JSON.stringify(bundle, null, 2);
      triggerDownload(`qrim-account-backup-${timestamp}.json`, jsonText, 'application/json');
    } finally {
      isExporting.value = false;
    }
  }

  return {
    isExporting,
    exportDeck,
    exportReviews,
    exportAccount,
  };
}
