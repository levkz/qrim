import type { SrsCardPreview, SrsIntervalPreviewItem } from '@qrim/shared';
import type { GradePreviewOption } from './GradeBar.vue';

/**
 * Formats an FSRS-6 preview item into a compact human-readable interval label
 * (e.g. `<10m`, `1d`, `4d`, `2mo`, `1y`).
 */
export function formatIntervalLabel(
  item: SrsIntervalPreviewItem,
  nowMs: number = Date.now(),
): string {
  if (item.scheduledDays <= 0) {
    const dueMs = Date.parse(item.dueAt);
    if (!Number.isNaN(dueMs)) {
      const diffMins = Math.max(1, Math.round((dueMs - nowMs) / 60_000));
      if (diffMins < 60) {
        return `<${diffMins}m`;
      }
      const diffHours = Math.round(diffMins / 60);
      if (diffHours < 24) {
        return `${diffHours}h`;
      }
    }
    return '<10m';
  }
  if (item.scheduledDays < 30) {
    return `${item.scheduledDays}d`;
  }
  if (item.scheduledDays < 365) {
    return `${Math.round(item.scheduledDays / 30)}mo`;
  }
  return `${Math.round(item.scheduledDays / 365)}y`;
}

/**
 * Maps an `SrsCardPreview` from `LoadoutDueCard` or `ts-fsrs` into the 4-button `GradeBar` options.
 */
export function buildGradePreviews(
  preview: SrsCardPreview,
  nowMs: number = Date.now(),
): ReadonlyArray<GradePreviewOption> {
  return [
    { rating: 1, label: 'Again', intervalLabel: formatIntervalLabel(preview.again, nowMs) },
    { rating: 2, label: 'Hard', intervalLabel: formatIntervalLabel(preview.hard, nowMs) },
    { rating: 3, label: 'Good', intervalLabel: formatIntervalLabel(preview.good, nowMs) },
    { rating: 4, label: 'Easy', intervalLabel: formatIntervalLabel(preview.easy, nowMs) },
  ];
}
