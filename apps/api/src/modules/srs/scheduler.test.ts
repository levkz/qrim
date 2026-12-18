import { describe, expect, test } from 'bun:test';
import { ValidationError } from '../../lib/errors';
import {
  OPTIMIZATION_MIN_SCHEDULED_REVIEWS,
  createFsrs6Scheduler,
  createFsrsRsOptimizerAdapter,
  nextStudyDayStart,
} from './scheduler';

describe('FSRS-6 Scheduler', () => {
  test('uses 21 FSRS-6 parameters and schedules New -> Learning -> Review -> Relearning transitions', async () => {
    const scheduler = createFsrs6Scheduler({ enableFuzz: false });
    expect(scheduler.schedulerId).toBe('fsrs-6');
    expect(scheduler.weights).toHaveLength(21);
    expect(scheduler.paramsHash).toMatch(/^[0-9a-f]{16}$/);

    const t0 = new Date('2026-12-17T09:00:00.000Z');
    const initial = scheduler.newCardState(t0);
    expect(initial.state).toBe('new');
    expect(scheduler.retrievability(initial, t0)).toBe(0);

    const preview = await scheduler.preview(initial, t0, { cardId: 'card-1' });
    expect(preview[1].stateAfter).toBe('learning');
    expect(preview[3].stateAfter).toBe('learning');
    expect(preview[4].stateAfter).toBe('review');
    expect(preview[4].scheduledIntervalDays).toBeGreaterThanOrEqual(1);
    expect(preview[1].next.dueAt.getTime()).toBeLessThan(preview[2].next.dueAt.getTime());
    expect(preview[2].next.dueAt.getTime()).toBeLessThan(preview[3].next.dueAt.getTime());
    expect(preview[3].next.dueAt.getTime()).toBeLessThan(preview[4].next.dueAt.getTime());

    // Step 1: Good on new card -> learning (10m)
    const r1 = await scheduler.scheduleReview(initial, 3, t0, { cardId: 'card-1' });
    expect(r1.stateBefore).toBe('new');
    expect(r1.stateAfter).toBe('learning');
    expect(r1.sAfter).toBeGreaterThan(0);
    expect(r1.dAfter).toBeGreaterThan(0);
    expect(r1.elapsedSeconds).toBe(0);

    // Step 2: Good at +10m -> graduates to review
    const t1 = r1.next.dueAt;
    const r2 = await scheduler.scheduleReview(r1.next, 3, t1, { cardId: 'card-1' });
    expect(r2.stateBefore).toBe('learning');
    expect(r2.stateAfter).toBe('review');
    expect(r2.scheduledIntervalDays).toBeGreaterThanOrEqual(1);
    expect(r2.elapsedSeconds).toBe(600);

    // Retrievability decays over elapsed days
    const rAtReview = scheduler.retrievability(r2.next, t1);
    const rLater = scheduler.retrievability(r2.next, new Date(t1.getTime() + 5 * 86_400_000));
    expect(rAtReview).toBeCloseTo(1, 4);
    expect(rLater).toBeGreaterThan(0);
    expect(rLater).toBeLessThan(rAtReview);

    // Step 3: Lapse (Again) on due review -> enters relearning (not collapsed into learning)
    const t2 = r2.next.dueAt;
    const r3 = await scheduler.scheduleReview(r2.next, 1, t2, { cardId: 'card-1' });
    expect(r3.stateBefore).toBe('review');
    expect(r3.stateAfter).toBe('relearning');
    expect(r3.next.lapses).toBe(1);
    expect(r3.sAfter).toBeLessThan(r2.next.stability);
  });

  test.each([
    {
      name: 'UTC post-cutoff advances to next UTC calendar day',
      reviewTime: '2026-12-17T10:00:00.000Z',
      timezone: 'UTC',
      cutoffMins: 240,
      expectedIso: '2026-12-18T04:00:00.000Z',
    },
    {
      name: 'UTC pre-cutoff (03:30) stays on same calendar day cutoff (04:00)',
      reviewTime: '2026-12-17T03:30:00.000Z',
      timezone: 'UTC',
      cutoffMins: 240,
      expectedIso: '2026-12-17T04:00:00.000Z',
    },
    {
      name: 'Europe/Paris (UTC+1 in Dec) cutoff 04:00 CET = 03:00 UTC',
      reviewTime: '2026-12-17T10:00:00.000Z',
      timezone: 'Europe/Paris',
      cutoffMins: 240,
      expectedIso: '2026-12-18T03:00:00.000Z',
    },
    {
      name: 'America/New_York (UTC-5 in Dec) 01:30 UTC is 20:30 EST prev day -> next cutoff 09:00 UTC',
      reviewTime: '2026-12-17T01:30:00.000Z',
      timezone: 'America/New_York',
      cutoffMins: 240,
      expectedIso: '2026-12-17T09:00:00.000Z',
    },
    {
      name: 'America/New_York pre-cutoff 08:30 UTC (03:30 EST) -> same day 09:00 UTC',
      reviewTime: '2026-12-17T08:30:00.000Z',
      timezone: 'America/New_York',
      cutoffMins: 240,
      expectedIso: '2026-12-17T09:00:00.000Z',
    },
    {
      name: 'Invalid timezone gracefully falls back to UTC',
      reviewTime: '2026-12-17T12:00:00.000Z',
      timezone: 'Invalid/Zone',
      cutoffMins: 0,
      expectedIso: '2026-12-18T00:00:00.000Z',
    },
  ])('nextStudyDayStart: $name', ({ reviewTime, timezone, cutoffMins, expectedIso }) => {
    const result = nextStudyDayStart(new Date(reviewTime), timezone, cutoffMins);
    expect(result.toISOString()).toBe(expectedIso);
  });

  test('fsrs-rs WASM optimizer adapter enforces >= 1000 sample threshold and invokes binding', async () => {
    const defaultScheduler = createFsrs6Scheduler();
    const adapter = createFsrsRsOptimizerAdapter(async () => ({
      async computeParameters(items, opts) {
        expect(opts.modelVersion).toBe('FSRS-6');
        expect(items.length).toBeGreaterThan(0);
        return [...defaultScheduler.weights];
      },
    }));

    expect(await adapter.isAvailable()).toBe(true);

    const fewSamples = Array.from({ length: 10 }, (_, idx) => ({
      cardId: `card-${idx}`,
      reviewTime: new Date('2026-12-17T10:00:00.000Z'),
      rating: 3 as const,
      elapsedDays: 1,
      stateBefore: 'new' as const,
    }));
    await expect(adapter.optimize(fewSamples)).rejects.toBeInstanceOf(ValidationError);

    const enoughSamples = Array.from({ length: OPTIMIZATION_MIN_SCHEDULED_REVIEWS }, (_, idx) => ({
      cardId: `card-${idx % 50}`,
      reviewTime: new Date(Date.UTC(2026, 11, 1 + (idx % 20), 10, 0, 0)),
      rating: 3 as const,
      elapsedDays: idx % 5,
      stateBefore: 'review' as const,
    }));
    const result = await adapter.optimize(enoughSamples);
    expect(result.schedulerId).toBe('fsrs-6');
    expect(result.weights).toHaveLength(21);
    expect(result.sampleCount).toBe(OPTIMIZATION_MIN_SCHEDULED_REVIEWS);
    expect(result.paramsHash).toMatch(/^[0-9a-f]{16}$/);
  });
});
