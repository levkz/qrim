<script setup lang="ts">
import type { ReviewRating } from '@qrim/shared';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import FlashcardPrompt from '~/components/practice/FlashcardPrompt.vue';
import GradeBar, { type GradeRating } from '~/components/practice/GradeBar.vue';
import StudyCardShell from '~/components/practice/StudyCardShell.vue';
import { buildGradePreviews } from '~/components/practice/grade-previews';
import ShortcutKbd from '~/components/ui/ShortcutKbd.vue';
import type { SyncBadgeState } from '~/components/ui/SyncStatusBadge.vue';
import { useReviewSession } from '~/composables/use-review-session';
import { useKeyboardShortcuts } from '~/lib/shortcuts';

definePageMeta({
  layout: false,
});

const route = useRoute();
const router = useRouter();

const loadoutId = computed(() => {
  const param = route.params.loadoutId;
  return Array.isArray(param) ? (param[0] ?? 'today') : (param ?? 'today');
});

const sessionTitle = computed(() =>
  loadoutId.value === 'today' ? "Today's Session" : 'Study Session',
);

const {
  state,
  currentCard,
  remainingCount,
  completedCount,
  intervalPreview,
  syncState,
  isSubmitting,
  submitGrade,
  reload,
  flushNow,
} = useReviewSession(loadoutId);

const revealed = ref(false);
const cardShownAt = ref(Date.now());
const requeuedIds = ref<ReadonlySet<string>>(new Set());
const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true);

function updateOnline(): void {
  isOnline.value = navigator.onLine;
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
  }
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', updateOnline);
    window.removeEventListener('offline', updateOnline);
  }
});

watch(
  () => currentCard.value?.id,
  () => {
    revealed.value = false;
    cardShownAt.value = Date.now();
  },
);

const syncBadgeState = computed<SyncBadgeState>(() => {
  const s = syncState.value;
  if (!isOnline.value) {
    return { status: 'offline', pendingCount: s.pendingCount };
  }
  if (s.status === 'syncing') {
    return { status: 'syncing', pendingCount: s.pendingCount };
  }
  if (s.status === 'error') {
    return { status: 'error', pendingCount: s.pendingCount, message: s.message };
  }
  if (s.pendingCount > 0) {
    return { status: 'pending', pendingCount: s.pendingCount };
  }
  return { status: 'synced' };
});

const gradePreviews = computed(() => {
  if (!intervalPreview.value) {
    return [];
  }
  return buildGradePreviews(intervalPreview.value);
});

const isCurrentRequeued = computed(() => {
  const id = currentCard.value?.id;
  return id ? requeuedIds.value.has(id) : false;
});

function revealAnswer(): void {
  if (state.value.status === 'active' && !revealed.value) {
    revealed.value = true;
  }
}

async function handleGrade(rating: GradeRating): Promise<void> {
  if (state.value.status !== 'active' || !revealed.value || isSubmitting.value) {
    return;
  }
  const durationMs = Math.max(0, Date.now() - cardShownAt.value);
  const outcome = await submitGrade({
    rating: rating as ReviewRating,
    durationMs,
  });
  if (outcome.requeued) {
    const next = new Set(requeuedIds.value);
    next.add(outcome.cardId);
    requeuedIds.value = next;
  }
  revealed.value = false;
  cardShownAt.value = Date.now();
}

function exitSession(): void {
  void flushNow();
  void router.push('/app');
}

useKeyboardShortcuts([
  {
    key: 'Escape',
    allowInInput: true,
    handler: () => exitSession(),
  },
  {
    key: 'Space',
    when: () => state.value.status === 'active' && !revealed.value,
    handler: () => revealAnswer(),
  },
  {
    key: 'Enter',
    when: () => state.value.status === 'active' && !revealed.value,
    handler: () => revealAnswer(),
  },
  {
    key: 'Enter',
    when: () => state.value.status === 'completed',
    handler: () => exitSession(),
  },
  {
    key: '1',
    when: () => state.value.status === 'active' && revealed.value && !isSubmitting.value,
    handler: () => {
      void handleGrade(1);
    },
  },
  {
    key: 'a',
    when: () => state.value.status === 'active' && revealed.value && !isSubmitting.value,
    handler: () => {
      void handleGrade(1);
    },
  },
  {
    key: '2',
    when: () => state.value.status === 'active' && revealed.value && !isSubmitting.value,
    handler: () => {
      void handleGrade(2);
    },
  },
  {
    key: 'h',
    when: () => state.value.status === 'active' && revealed.value && !isSubmitting.value,
    handler: () => {
      void handleGrade(2);
    },
  },
  {
    key: '3',
    when: () => state.value.status === 'active' && revealed.value && !isSubmitting.value,
    handler: () => {
      void handleGrade(3);
    },
  },
  {
    key: 'g',
    when: () => state.value.status === 'active' && revealed.value && !isSubmitting.value,
    handler: () => {
      void handleGrade(3);
    },
  },
  {
    key: '4',
    when: () => state.value.status === 'active' && revealed.value && !isSubmitting.value,
    handler: () => {
      void handleGrade(4);
    },
  },
  {
    key: 'e',
    when: () => state.value.status === 'active' && revealed.value && !isSubmitting.value,
    handler: () => {
      void handleGrade(4);
    },
  },
]);
</script>

<template>
  <div class="min-h-dvh bg-surface-canvas px-3 py-4 sm:px-6 sm:py-6">
    <div class="mx-auto max-w-3xl">
      <StudyCardShell
        :title="sessionTitle"
        :remaining-count="remainingCount"
        :completed-count="completedCount"
        :has-theory-or-notes="false"
        :sync-state="syncBadgeState"
        @exit="exitSession"
        @flush-sync="flushNow"
      >
        <!-- Loading State -->
        <div
          v-if="state.status === 'loading'"
          class="space-y-4 rounded-2xl border border-zinc-200/80 bg-surface-card p-8 animate-pulse dark:border-zinc-800/80"
        >
          <div class="h-4 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div class="mx-auto h-10 w-48 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div class="mx-auto h-4 w-32 rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>

        <!-- Error State -->
        <div
          v-else-if="state.status === 'error'"
          class="space-y-4 rounded-2xl border border-zinc-200/80 bg-surface-card p-6 text-center dark:border-zinc-800/80"
        >
          <p class="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {{ state.message }}
          </p>
          <div class="flex justify-center gap-3">
            <UButton type="button" color="primary" class="min-h-11" @click="reload">
              Retry
            </UButton>
            <UButton type="button" variant="outline" color="neutral" class="min-h-11" @click="exitSession">
              Back to Today
            </UButton>
          </div>
        </div>

        <!-- Session Complete State -->
        <div
          v-else-if="state.status === 'completed'"
          class="space-y-5 rounded-2xl border border-zinc-200/80 bg-surface-card p-8 text-center dark:border-zinc-800/80"
        >
          <p class="text-xs font-semibold uppercase tracking-wider text-grade-good">
            Session Complete
          </p>
          <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {{ state.completedCount }} {{ state.completedCount === 1 ? 'card' : 'cards' }} reviewed
          </h1>
          <p class="text-sm text-zinc-600 dark:text-zinc-400">
            {{
              syncState.pendingCount === 0
                ? 'All reviews synced.'
                : `${syncState.pendingCount} reviews queued locally for sync.`
            }}
          </p>
          <div class="pt-2">
            <UButton
              type="button"
              color="primary"
              size="xl"
              class="min-h-12 justify-center gap-2 px-6 font-semibold"
              @click="exitSession"
            >
              <span>Back to Today</span>
              <ShortcutKbd keys="Enter" />
            </UButton>
          </div>
        </div>

        <!-- Active Flashcard State -->
        <FlashcardPrompt
          v-else-if="currentCard"
          :card="currentCard"
          :revealed="revealed"
          :is-requeued="isCurrentRequeued"
        />

        <!-- Bottom Action Dock -->
        <template #dock>
          <div v-if="state.status === 'active'">
            <button
              v-if="!revealed"
              type="button"
              class="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent-primary px-6 py-3 text-base font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary dark:text-zinc-950"
              @click="revealAnswer"
            >
              <span>Show Answer</span>
              <ShortcutKbd keys="Space" />
            </button>

            <GradeBar
              v-else
              :previews="gradePreviews"
              :disabled="isSubmitting"
              @grade="handleGrade"
            />
          </div>
        </template>
      </StudyCardShell>
    </div>
  </div>
</template>
