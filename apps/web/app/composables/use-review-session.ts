import {
  type CardState,
  type LoadoutDueCard,
  type ReviewRating,
  type ReviewType,
  type SrsCardPreview,
  type SrsIntervalPreviewItem,
  createId,
} from '@qrim/shared';
import {
  DefaultScheduler,
  type DefaultSchedulerCardInput,
  type Grade,
  Rating,
  State,
  defaultLearningSteps,
  defaultRelearningSteps,
} from 'ts-fsrs';
import { FSRS6_DEFAULT_WEIGHTS } from 'ts-fsrs/models/fsrs-6';
import {
  type ComputedRef,
  type MaybeRefOrGetter,
  type Ref,
  computed,
  readonly,
  ref,
  shallowRef,
  toValue,
  watch,
} from 'vue';
import { useApiClient } from '~/lib/api';
import {
  type PendingReviewRecord,
  deleteActiveCard,
  getActiveCardsByLoadout,
  replaceActiveCardsForLoadout,
  upsertActiveCard,
} from '~/lib/offline-db';
import { fetchLoadoutDue } from '~/queries/reviews.queries';
import {
  type ReviewQueueFlushResult,
  type ReviewQueueSyncState,
  useReviewQueue,
} from './use-review-queue';

const DEFAULT_WEB_CLIENT_ID = 'qrim-web';
const MAXIMUM_INTERVAL_DAYS = 36_500;

export type ReviewSessionSource = 'network' | 'offline-cache';

export type ReviewSessionState =
  | { status: 'loading' }
  | {
      status: 'active';
      currentCard: LoadoutDueCard;
      remainingCount: number;
      completedCount: number;
      source: ReviewSessionSource;
    }
  | {
      status: 'completed';
      completedCount: number;
      source: ReviewSessionSource;
    }
  | {
      status: 'error';
      message: string;
    };

export type SubmitGradeInput = {
  rating: ReviewRating;
  durationMs: number;
  answerGiven?: string | null;
  correct?: boolean | null;
  hintUsed?: boolean;
  reviewType?: ReviewType;
};

export type SubmitGradeOutcome = {
  reviewId: string;
  cardId: string;
  requeued: boolean;
  scheduledDays: number;
  nextState: CardState;
  nextDueAt: string;
  updatedCard: LoadoutDueCard;
};

export type UseReviewSessionOptions = {
  reviewType?: ReviewType;
  clientId?: string;
  now?: () => Date;
};

export type UseReviewSessionReturn = {
  state: ComputedRef<ReviewSessionState>;
  currentCard: ComputedRef<LoadoutDueCard | null>;
  remainingCount: ComputedRef<number>;
  completedCount: ComputedRef<number>;
  intervalPreview: ComputedRef<SrsCardPreview | null>;
  source: ComputedRef<ReviewSessionSource | null>;
  syncState: Readonly<Ref<ReviewQueueSyncState>>;
  isSubmitting: Readonly<Ref<boolean>>;
  submitGrade: (input: SubmitGradeInput) => Promise<SubmitGradeOutcome>;
  reload: () => Promise<void>;
  flushNow: () => Promise<ReviewQueueFlushResult>;
};

type ScheduledReviewResult = Awaited<ReturnType<DefaultScheduler<'FSRS-6'>['review']>>;

const fsrsEngineCache = new Map<string, Promise<DefaultScheduler<'FSRS-6'>>>();

function getLocalFsrs6Engine(desiredRetention: number): Promise<DefaultScheduler<'FSRS-6'>> {
  const key = desiredRetention.toFixed(4);
  let cached = fsrsEngineCache.get(key);
  if (!cached) {
    cached = DefaultScheduler({
      version: 'FSRS-6',
      weights: [...FSRS6_DEFAULT_WEIGHTS],
      desiredRetention,
      enableShortTerm: true,
      learningSteps: defaultLearningSteps,
      relearningSteps: defaultRelearningSteps,
      enableFuzz: false,
      maximumInterval: MAXIMUM_INTERVAL_DAYS,
    });
    fsrsEngineCache.set(key, cached);
  }
  return cached;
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

function toEngineCard(card: LoadoutDueCard): DefaultSchedulerCardInput<'FSRS-6'> {
  return {
    cardId: card.id,
    state: toTsFsrsState(card.state),
    scheduleStatus: toScheduleStatus(card.state),
    stability: card.stability,
    difficulty: card.difficulty,
    reps: card.reps,
    lapses: card.lapses,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
    dueAt: new Date(card.dueAt),
    lastReviewAt: card.lastReviewAt ? new Date(card.lastReviewAt) : null,
  };
}

function toPreviewItem(result: ScheduledReviewResult): SrsIntervalPreviewItem {
  return {
    state: fromTsFsrsState(result.card.state),
    scheduledDays: result.card.scheduledDays,
    dueAt: result.card.dueAt.toISOString(),
    stability: result.card.stability,
    difficulty: result.card.difficulty,
  };
}

function computeLocalPreview(
  engine: DefaultScheduler<'FSRS-6'>,
  card: LoadoutDueCard,
  now: Date,
): SrsCardPreview {
  const entries = [...engine.preview({ card: toEngineCard(card), now })];
  const byGrade = new Map<ReviewRating, SrsIntervalPreviewItem>();
  for (const entry of entries) {
    if (entry.grade === 1 || entry.grade === 2 || entry.grade === 3 || entry.grade === 4) {
      byGrade.set(entry.grade, toPreviewItem(entry));
    }
  }
  const again = byGrade.get(1);
  const hard = byGrade.get(2);
  const good = byGrade.get(3);
  const easy = byGrade.get(4);
  if (!again || !hard || !good || !easy) {
    throw new Error('Local FSRS-6 preview failed to produce all 4 grades');
  }
  return { again, hard, good, easy };
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'Failed to load review session';
}

/**
 * Local-first review session composable backed by IndexedDB `active_cards`,
 * local `ts-fsrs` FSRS-6 scheduling with intra-session re-queuing, and
 * `useReviewQueue()` idempotent background batch syncing.
 */
export function useReviewSession(
  loadoutId: MaybeRefOrGetter<string>,
  options: UseReviewSessionOptions = {},
): UseReviewSessionReturn {
  const client = useApiClient();
  const reviewQueue = useReviewQueue();
  const defaultReviewType = options.reviewType ?? 'scheduled';
  const clientId = options.clientId ?? DEFAULT_WEB_CLIENT_ID;
  const nowFn = options.now ?? (() => new Date());

  const phase = ref<'loading' | 'active' | 'completed' | 'error'>('loading');
  const queue = shallowRef<LoadoutDueCard[]>([]);
  const completedCount = ref(0);
  const source = ref<ReviewSessionSource | null>(null);
  const errorMessage = ref<string | null>(null);
  const isSubmitting = ref(false);

  let activeLoadoutId = '';
  let nextPosition = 0;
  let loadGeneration = 0;

  const currentCard = computed<LoadoutDueCard | null>(() => {
    if (phase.value !== 'active') {
      return null;
    }
    return queue.value[0] ?? null;
  });

  const remainingCount = computed<number>(() => queue.value.length);

  const intervalPreview = computed<SrsCardPreview | null>(() => currentCard.value?.preview ?? null);

  const state = computed<ReviewSessionState>(() => {
    if (phase.value === 'loading') {
      return { status: 'loading' };
    }
    if (phase.value === 'error') {
      return { status: 'error', message: errorMessage.value ?? 'Failed to load review session' };
    }
    if (phase.value === 'completed') {
      return {
        status: 'completed',
        completedCount: completedCount.value,
        source: source.value ?? 'network',
      };
    }
    const card = queue.value[0];
    if (!card) {
      return {
        status: 'completed',
        completedCount: completedCount.value,
        source: source.value ?? 'network',
      };
    }
    return {
      status: 'active',
      currentCard: card,
      remainingCount: queue.value.length,
      completedCount: completedCount.value,
      source: source.value ?? 'network',
    };
  });

  async function load(): Promise<void> {
    const resolvedId = toValue(loadoutId);
    const generation = ++loadGeneration;
    activeLoadoutId = resolvedId;
    phase.value = 'loading';
    queue.value = [];
    completedCount.value = 0;
    source.value = null;
    errorMessage.value = null;
    nextPosition = 0;

    if (!resolvedId) {
      phase.value = 'error';
      errorMessage.value = 'Loadout ID is required';
      return;
    }

    try {
      const response = await fetchLoadoutDue(client, resolvedId);
      if (generation !== loadGeneration) {
        return;
      }

      if (typeof indexedDB !== 'undefined') {
        try {
          await replaceActiveCardsForLoadout(resolvedId, response.cards, nowFn().toISOString());
        } catch (cacheError) {
          console.warn('Failed to cache prefetched loadout cards in IndexedDB', cacheError);
        }
      }

      queue.value = response.cards.map((card) => ({ ...card }));
      nextPosition = response.cards.length;
      source.value = 'network';
      phase.value = response.cards.length > 0 ? 'active' : 'completed';
    } catch (networkError) {
      if (generation !== loadGeneration) {
        return;
      }

      if (typeof indexedDB !== 'undefined') {
        try {
          const cached = await getActiveCardsByLoadout(resolvedId);
          if (generation !== loadGeneration) {
            return;
          }
          if (cached.length > 0) {
            const lastEntry = cached[cached.length - 1];
            queue.value = cached.map((entry) => entry.card);
            nextPosition = (lastEntry?.position ?? cached.length - 1) + 1;
            source.value = 'offline-cache';
            phase.value = 'active';
            return;
          }
        } catch (cacheError) {
          console.warn('Failed to read cached loadout cards from IndexedDB', cacheError);
        }
      }

      phase.value = 'error';
      errorMessage.value = extractErrorMessage(networkError);
    }
  }

  async function submitGrade(input: SubmitGradeInput): Promise<SubmitGradeOutcome> {
    if (isSubmitting.value) {
      throw new Error('A review submission is already in progress');
    }
    const card = currentCard.value;
    if (!card || phase.value !== 'active') {
      throw new Error('No active card to grade');
    }

    isSubmitting.value = true;
    try {
      const reviewedAt = nowFn();
      const reviewedAtIso = reviewedAt.toISOString();
      const engine = await getLocalFsrs6Engine(card.desiredRetention);
      const scheduled = engine.review({
        card: toEngineCard(card),
        grade: toTsFsrsGrade(input.rating),
        now: reviewedAt,
      });

      const nextState = fromTsFsrsState(scheduled.card.state);
      const nextDueAt = scheduled.card.dueAt.toISOString();
      const scheduledDays = scheduled.card.scheduledDays;
      const updatedBase: LoadoutDueCard = {
        ...card,
        state: nextState,
        stability: scheduled.card.stability,
        difficulty: scheduled.card.difficulty,
        reps: scheduled.card.reps,
        lapses: scheduled.card.lapses,
        scheduledDays,
        learningStep: scheduled.card.learningStep,
        dueAt: nextDueAt,
        lastReviewAt: scheduled.card.lastReviewAt
          ? scheduled.card.lastReviewAt.toISOString()
          : reviewedAtIso,
        updatedAt: reviewedAtIso,
      };
      const updatedCard: LoadoutDueCard = {
        ...updatedBase,
        preview: computeLocalPreview(engine, updatedBase, reviewedAt),
      };

      const requeued = scheduledDays < 1;
      const reviewId = createId();
      const record: PendingReviewRecord = {
        reviewId,
        cardId: card.id,
        loadoutId: activeLoadoutId,
        rating: input.rating,
        reviewTime: reviewedAtIso,
        reviewType: input.reviewType ?? defaultReviewType,
        durationMs: Math.max(0, Math.round(input.durationMs)),
        hintUsed: input.hintUsed ?? false,
        clientId,
        createdAt: reviewedAtIso,
        ...(input.answerGiven !== undefined ? { answerGiven: input.answerGiven } : {}),
        ...(input.correct !== undefined ? { correct: input.correct } : {}),
      };

      // Persist the append-only review before mutating active_cards so crashes never drop logs.
      await reviewQueue.enqueueReview(record);

      if (requeued) {
        const tailPosition = nextPosition;
        nextPosition += 1;
        await upsertActiveCard(activeLoadoutId, updatedCard, tailPosition, reviewedAtIso);
        queue.value = [...queue.value.slice(1), updatedCard];
      } else {
        await deleteActiveCard(card.id);
        queue.value = queue.value.slice(1);
        completedCount.value += 1;
        if (queue.value.length === 0) {
          phase.value = 'completed';
          void reviewQueue.flushNow();
        }
      }

      return {
        reviewId,
        cardId: card.id,
        requeued,
        scheduledDays,
        nextState,
        nextDueAt,
        updatedCard,
      };
    } finally {
      isSubmitting.value = false;
    }
  }

  watch(
    () => toValue(loadoutId),
    () => {
      void load();
    },
    { immediate: true },
  );

  return {
    state,
    currentCard,
    remainingCount,
    completedCount: computed(() => completedCount.value),
    intervalPreview,
    source: computed(() => source.value),
    syncState: reviewQueue.syncState,
    isSubmitting: readonly(isSubmitting),
    submitGrade,
    reload: load,
    flushNow: reviewQueue.flushNow,
  };
}
