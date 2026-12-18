import type { CardState, ReviewRating, SchedulerId } from '@qrim/shared';
import {
  DefaultScheduler,
  type DefaultSchedulerCardInput,
  type Grade,
  Rating,
  State,
  type StepUnit,
  defaultLearningSteps,
  defaultRelearningSteps,
} from 'ts-fsrs';
import {
  FSRS6_DEFAULT_WEIGHTS,
  checkFSRS6Parameters,
  forgettingCurve,
  migrateFSRS6Parameters,
} from 'ts-fsrs/models/fsrs-6';
import { AppError, ValidationError } from '../../lib/errors';

export const OPTIMIZATION_MIN_SCHEDULED_REVIEWS = 1000;
const MS_PER_DAY = 86_400_000;

export type SrsMemorySnapshot = {
  state: CardState;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  scheduledDays: number;
  learningStep: number;
  dueAt: Date;
  lastReviewAt: Date | null;
};

export type SrsScheduleOptions = {
  cardId?: string;
  desiredRetention?: number;
  enableFuzz?: boolean;
};

export type SrsScheduleOutcome = {
  next: SrsMemorySnapshot;
  stateBefore: CardState;
  stateAfter: CardState;
  dBefore: number;
  sBefore: number;
  dAfter: number;
  sAfter: number;
  elapsedDays: number;
  elapsedSeconds: number;
  scheduledIntervalDays: number;
  schedulerId: SchedulerId;
  paramsHash: string;
};

/**
 * Pluggable spaced-repetition scheduler contract (FSRS-6 default; leaves room for SM-2 / Leitner).
 */
export interface SrsScheduler {
  readonly schedulerId: SchedulerId;
  readonly paramsHash: string;
  readonly weights: readonly number[];
  newCardState(now: Date): SrsMemorySnapshot;
  scheduleReview(
    card: SrsMemorySnapshot,
    rating: ReviewRating,
    reviewedAt: Date,
    options?: SrsScheduleOptions,
  ): Promise<SrsScheduleOutcome>;
  preview(
    card: SrsMemorySnapshot,
    now: Date,
    options?: SrsScheduleOptions,
  ): Promise<Record<ReviewRating, SrsScheduleOutcome>>;
  retrievability(card: SrsMemorySnapshot, at: Date): number;
}

export type CreateFsrs6SchedulerOptions = {
  weights?: readonly number[];
  desiredRetention?: number;
  enableShortTerm?: boolean;
  learningSteps?: readonly StepUnit[];
  relearningSteps?: readonly StepUnit[];
  enableFuzz?: boolean;
  maximumInterval?: number;
};

export type OptimizationReviewSample = {
  cardId: string;
  reviewTime: Date;
  rating: ReviewRating;
  elapsedDays: number;
  stateBefore: CardState;
};

export type OptimizationResult = {
  schedulerId: 'fsrs-6';
  weights: readonly number[];
  paramsHash: string;
  sampleCount: number;
};

export type FsrsRsTrainingItem = {
  reviews: ReadonlyArray<{
    rating: ReviewRating;
    deltaT: number;
  }>;
};

export interface FsrsRsBinding {
  computeParameters(
    items: readonly FsrsRsTrainingItem[],
    options: {
      enableShortTerm: boolean;
      modelVersion: 'FSRS-6';
      numRelearningSteps: number;
    },
  ): Promise<readonly number[]>;
}

/**
 * Adapter interface for fitting personalized FSRS-6 parameters from `review_log` history
 * via `fsrs-rs` (WASM / `@open-spaced-repetition/binding`) in background optimization jobs.
 */
export interface FsrsParameterOptimizer {
  readonly engineId: string;
  isAvailable(): Promise<boolean>;
  optimize(
    samples: readonly OptimizationReviewSample[],
    options?: {
      enableShortTerm?: boolean;
      numRelearningSteps?: number;
    },
  ): Promise<OptimizationResult>;
}

function toTsFsrsGrade(rating: ReviewRating): Grade {
  switch (rating) {
    case 1:
      return Rating.Again;
    case 2:
      return Rating.Hard;
    case 3:
      return Rating.Good;
    case 4:
      return Rating.Easy;
  }
}

function toTsFsrsState(state: CardState): State {
  switch (state) {
    case 'new':
      return State.New;
    case 'learning':
      return State.Learning;
    case 'review':
      return State.Review;
    case 'relearning':
      return State.Relearning;
  }
}

function fromTsFsrsState(state: State): CardState {
  switch (state) {
    case State.New:
      return 'new';
    case State.Learning:
      return 'learning';
    case State.Review:
      return 'review';
    case State.Relearning:
      return 'relearning';
  }
}

function toScheduleStatus(state: CardState): 'new' | 'learning' | 'review' {
  switch (state) {
    case 'new':
      return 'new';
    case 'learning':
    case 'relearning':
      return 'learning';
    case 'review':
      return 'review';
  }
}

/** Computes a deterministic hash identifying an FSRS-6 weight vector and step configuration. */
export function computeFsrsParamsHash(config: {
  schedulerId: SchedulerId;
  weights: readonly number[];
  learningSteps: readonly StepUnit[];
  relearningSteps: readonly StepUnit[];
  enableShortTerm: boolean;
  maximumInterval: number;
}): string {
  const hasher = new Bun.CryptoHasher('sha256');
  hasher.update(JSON.stringify(config));
  return hasher.digest('hex').slice(0, 16);
}

function computeElapsedDays(lastReviewAt: Date | null, at: Date): number {
  if (!lastReviewAt) {
    return 0;
  }
  const diffDays = (at.getTime() - lastReviewAt.getTime()) / MS_PER_DAY;
  return diffDays > 0 ? diffDays : 0;
}

function computeElapsedSeconds(lastReviewAt: Date | null, at: Date): number {
  if (!lastReviewAt) {
    return 0;
  }
  const diffSeconds = Math.round((at.getTime() - lastReviewAt.getTime()) / 1000);
  return diffSeconds > 0 ? diffSeconds : 0;
}

/**
 * Creates an FSRS-6 (21-parameter DSR) scheduler backed by `ts-fsrs`.
 *
 * Preserves full 4-state transitions (`new`, `learning`, `review`, `relearning`) and
 * guarantees finite retrievability (`0` for unreviewed cards).
 */
export function createFsrs6Scheduler(options: CreateFsrs6SchedulerOptions = {}): SrsScheduler {
  const learningSteps = options.learningSteps ?? defaultLearningSteps;
  const relearningSteps = options.relearningSteps ?? defaultRelearningSteps;
  const enableShortTerm = options.enableShortTerm ?? true;
  const defaultDesiredRetention = options.desiredRetention ?? 0.9;
  const defaultEnableFuzz = options.enableFuzz ?? false;
  const maximumInterval = options.maximumInterval ?? 36500;

  const normalizedWeights = options.weights
    ? Array.from(
        checkFSRS6Parameters(
          migrateFSRS6Parameters(options.weights),
          relearningSteps.length,
          enableShortTerm,
        ),
      )
    : [...FSRS6_DEFAULT_WEIGHTS];

  const paramsHash = computeFsrsParamsHash({
    schedulerId: 'fsrs-6',
    weights: normalizedWeights,
    learningSteps,
    relearningSteps,
    enableShortTerm,
    maximumInterval,
  });

  const instanceCache = new Map<string, Promise<DefaultScheduler<'FSRS-6'>>>();

  function getEngine(
    desiredRetention: number,
    enableFuzz: boolean,
  ): Promise<DefaultScheduler<'FSRS-6'>> {
    const key = `${desiredRetention.toFixed(4)}:${enableFuzz ? '1' : '0'}`;
    let cached = instanceCache.get(key);
    if (!cached) {
      cached = DefaultScheduler({
        version: 'FSRS-6',
        weights: normalizedWeights,
        desiredRetention,
        enableShortTerm,
        learningSteps,
        relearningSteps,
        enableFuzz,
        maximumInterval,
      });
      instanceCache.set(key, cached);
    }
    return cached;
  }

  function toEngineCard(
    snapshot: SrsMemorySnapshot,
    cardId: string,
  ): DefaultSchedulerCardInput<'FSRS-6'> {
    return {
      cardId,
      state: toTsFsrsState(snapshot.state),
      scheduleStatus: toScheduleStatus(snapshot.state),
      stability: snapshot.stability,
      difficulty: snapshot.difficulty,
      reps: snapshot.reps,
      lapses: snapshot.lapses,
      scheduledDays: snapshot.scheduledDays,
      learningStep: snapshot.learningStep,
      dueAt: snapshot.dueAt,
      lastReviewAt: snapshot.lastReviewAt,
    };
  }

  function buildOutcome(
    before: SrsMemorySnapshot,
    result: Awaited<ReturnType<DefaultScheduler<'FSRS-6'>['review']>>,
    reviewedAt: Date,
  ): SrsScheduleOutcome {
    const stateAfter = fromTsFsrsState(result.card.state);
    // Same-day reviews yield elapsedDays = 0 so ts-fsrs routes to short-term stability update.
    const elapsedDays = computeElapsedDays(before.lastReviewAt, reviewedAt);
    return {
      next: {
        state: stateAfter,
        stability: result.card.stability,
        difficulty: result.card.difficulty,
        reps: result.card.reps,
        lapses: result.card.lapses,
        scheduledDays: result.card.scheduledDays,
        learningStep: result.card.learningStep,
        dueAt: result.card.dueAt,
        lastReviewAt: result.card.lastReviewAt ?? reviewedAt,
      },
      stateBefore: before.state,
      stateAfter,
      dBefore: before.difficulty,
      sBefore: before.stability,
      dAfter: result.card.difficulty,
      sAfter: result.card.stability,
      elapsedDays,
      elapsedSeconds: computeElapsedSeconds(before.lastReviewAt, reviewedAt),
      scheduledIntervalDays: result.card.scheduledDays,
      schedulerId: 'fsrs-6',
      paramsHash,
    };
  }

  return {
    schedulerId: 'fsrs-6',
    paramsHash,
    weights: normalizedWeights,

    newCardState(now) {
      return {
        state: 'new',
        stability: 0,
        difficulty: 0,
        reps: 0,
        lapses: 0,
        scheduledDays: 0,
        learningStep: 0,
        dueAt: now,
        lastReviewAt: null,
      };
    },

    async scheduleReview(card, rating, reviewedAt, callOptions = {}) {
      const retention = callOptions.desiredRetention ?? defaultDesiredRetention;
      const fuzz = callOptions.enableFuzz ?? defaultEnableFuzz;
      const engine = await getEngine(retention, fuzz);
      const engineCard = toEngineCard(card, callOptions.cardId ?? 'card');
      const result = engine.review({
        card: engineCard,
        grade: toTsFsrsGrade(rating),
        now: reviewedAt,
      });
      return buildOutcome(card, result, reviewedAt);
    },

    async preview(card, now, callOptions = {}) {
      const retention = callOptions.desiredRetention ?? defaultDesiredRetention;
      // Preview stays deterministic (fuzz off) unless explicitly overridden.
      const fuzz = callOptions.enableFuzz ?? false;
      const engine = await getEngine(retention, fuzz);
      const engineCard = toEngineCard(card, callOptions.cardId ?? 'card');
      const entries = [...engine.preview({ card: engineCard, now })];
      const byRating = new Map<ReviewRating, SrsScheduleOutcome>();
      for (const item of entries) {
        const grade = item.grade;
        if (grade === 1 || grade === 2 || grade === 3 || grade === 4) {
          byRating.set(grade, buildOutcome(card, item, now));
        }
      }
      const r1 = byRating.get(1);
      const r2 = byRating.get(2);
      const r3 = byRating.get(3);
      const r4 = byRating.get(4);
      if (!r1 || !r2 || !r3 || !r4) {
        throw new AppError(500, 'SCHEDULER_ERROR', 'FSRS-6 preview failed to produce all 4 grades');
      }
      return { 1: r1, 2: r2, 3: r3, 4: r4 };
    },

    retrievability(card, at) {
      if (card.state === 'new' || card.stability <= 0 || !card.lastReviewAt) {
        return 0;
      }
      const elapsedDays = Math.floor(computeElapsedDays(card.lastReviewAt, at));
      const r = forgettingCurve(normalizedWeights, elapsedDays, card.stability);
      if (!Number.isFinite(r)) {
        return 0;
      }
      return Math.min(1, Math.max(0, r));
    },
  };
}

/**
 * Adapter ready for `fsrs-rs` WASM (`@open-spaced-repetition/binding`) parameter optimization.
 *
 * Groups `review_log` samples per card and delegates parameter fitting once a user meets
 * `OPTIMIZATION_MIN_SCHEDULED_REVIEWS` (1,000 scheduled reviews).
 */
export function createFsrsRsOptimizerAdapter(
  loadBinding?: () => Promise<FsrsRsBinding | null>,
): FsrsParameterOptimizer {
  return {
    engineId: 'fsrs-rs-wasm',

    async isAvailable() {
      if (!loadBinding) {
        return false;
      }
      const binding = await loadBinding();
      return binding !== null;
    },

    async optimize(samples, optOptions = {}) {
      if (samples.length < OPTIMIZATION_MIN_SCHEDULED_REVIEWS) {
        throw new ValidationError(
          `At least ${OPTIMIZATION_MIN_SCHEDULED_REVIEWS} scheduled reviews are required for FSRS-6 optimization (received ${samples.length})`,
        );
      }

      const binding = loadBinding ? await loadBinding() : null;
      if (!binding) {
        throw new AppError(
          500,
          'OPTIMIZER_UNAVAILABLE',
          'fsrs-rs WASM optimizer binding is not configured in this runtime',
        );
      }

      const grouped = new Map<string, OptimizationReviewSample[]>();
      for (const sample of samples) {
        const list = grouped.get(sample.cardId);
        if (list) {
          list.push(sample);
        } else {
          grouped.set(sample.cardId, [sample]);
        }
      }

      const trainingItems: FsrsRsTrainingItem[] = [];
      for (const cardSamples of grouped.values()) {
        cardSamples.sort((a, b) => a.reviewTime.getTime() - b.reviewTime.getTime());
        trainingItems.push({
          reviews: cardSamples.map((s) => ({
            rating: s.rating,
            deltaT: Math.max(0, Math.round(s.elapsedDays)),
          })),
        });
      }

      const enableShortTerm = optOptions.enableShortTerm ?? true;
      const numRelearningSteps = optOptions.numRelearningSteps ?? defaultRelearningSteps.length;
      const rawWeights = await binding.computeParameters(trainingItems, {
        enableShortTerm,
        modelVersion: 'FSRS-6',
        numRelearningSteps,
      });

      const validatedWeights = Array.from(
        checkFSRS6Parameters(
          migrateFSRS6Parameters(rawWeights),
          numRelearningSteps,
          enableShortTerm,
        ),
      );

      const paramsHash = computeFsrsParamsHash({
        schedulerId: 'fsrs-6',
        weights: validatedWeights,
        learningSteps: defaultLearningSteps,
        relearningSteps: defaultRelearningSteps,
        enableShortTerm,
        maximumInterval: 36500,
      });

      return {
        schedulerId: 'fsrs-6',
        weights: validatedWeights,
        paramsHash,
        sampleCount: samples.length,
      };
    },
  };
}

type WallClockParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function resolveValidTimezone(timezone: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return timezone;
  } catch {
    return 'UTC';
  }
}

function getLocalWallClockParts(date: Date, timezone: string): WallClockParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes): number => {
    const val = parts.find((p) => p.type === type)?.value;
    return val ? Number.parseInt(val, 10) : 0;
  };
  return {
    year: lookup('year'),
    month: lookup('month'),
    day: lookup('day'),
    hour: lookup('hour') % 24,
    minute: lookup('minute'),
    second: lookup('second'),
  };
}

function localWallClockToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timezone: string,
): Date {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let utcMs = targetAsUtc;
  for (let i = 0; i < 3; i++) {
    const current = getLocalWallClockParts(new Date(utcMs), timezone);
    const currentAsUtc = Date.UTC(
      current.year,
      current.month - 1,
      current.day,
      current.hour,
      current.minute,
      current.second,
    );
    const diffMs = currentAsUtc - targetAsUtc;
    if (diffMs === 0) {
      break;
    }
    utcMs -= diffMs;
  }
  return new Date(utcMs);
}

/**
 * Computes the UTC instant when the next study day begins for sibling burying,
 * respecting the user's IANA timezone and study day cutoff (e.g. 04:00 local time).
 */
export function nextStudyDayStart(
  reviewTime: Date,
  timezone: string,
  dayCutoffOffsetMins: number,
): Date {
  const safeTimezone = resolveValidTimezone(timezone);
  const clampedCutoff = Math.min(1439, Math.max(0, Math.floor(dayCutoffOffsetMins)));
  const local = getLocalWallClockParts(reviewTime, safeTimezone);
  const localMinutes = local.hour * 60 + local.minute;

  // Before the day-cutoff hour, the review belongs to the previous study day,
  // so the next study day starts at today's cutoff rather than tomorrow's.
  const dayIncrement = localMinutes < clampedCutoff ? 0 : 1;
  const targetCalendar = new Date(Date.UTC(local.year, local.month - 1, local.day + dayIncrement));
  const cutoffHour = Math.floor(clampedCutoff / 60);
  const cutoffMinute = clampedCutoff % 60;

  return localWallClockToUtc(
    targetCalendar.getUTCFullYear(),
    targetCalendar.getUTCMonth() + 1,
    targetCalendar.getUTCDate(),
    cutoffHour,
    cutoffMinute,
    0,
    safeTimezone,
  );
}
