<script setup lang="ts">
import type { Loadout } from '@qrim/shared';
import { computed } from 'vue';
import LoadoutCard from '~/components/practice/LoadoutCard.vue';
import ShortcutKbd from '~/components/ui/ShortcutKbd.vue';
import { useLoadouts } from '~/composables/use-loadouts';
import { useReviewQueue } from '~/composables/use-review-queue';
import { useKeyboardShortcuts } from '~/lib/shortcuts';

definePageMeta({
  layout: 'app',
});

const router = useRouter();
const {
  todayDueCounts,
  offlineTodayCount,
  pinnedLoadouts,
  dueCountsById,
  hasAnyDecks,
  isLoading,
  isOnline,
  error,
  prefetchDue,
} = useLoadouts();

const { syncState, flushNow } = useReviewQueue();

export type DashboardState =
  | 'loading'
  | 'offline_cached'
  | 'empty_no_decks'
  | 'all_caught_up'
  | 'ready_with_due';

const dashboardState = computed<DashboardState>(() => {
  if (!isOnline.value && offlineTodayCount.value > 0) {
    return 'offline_cached';
  }
  if (isLoading.value) {
    return 'loading';
  }
  if (!hasAnyDecks.value && todayDueCounts.value.total === 0) {
    return 'empty_no_decks';
  }
  if (todayDueCounts.value.total === 0) {
    return 'all_caught_up';
  }
  return 'ready_with_due';
});

const canStartToday = computed(
  () => dashboardState.value === 'ready_with_due' || dashboardState.value === 'offline_cached',
);

function startToday(): void {
  if (!canStartToday.value) {
    return;
  }
  void router.push('/app/study/today');
}

function startLoadout(id: string): void {
  void router.push(`/app/study/${id}`);
}

function formatModes(loadout: Loadout): ReadonlyArray<string> {
  if (loadout.session.modes.length === 0) {
    return ['Flashcard', 'Typed'];
  }
  return loadout.session.modes.map((mode) =>
    mode === 'receptive_recall'
      ? 'Flashcard'
      : mode === 'productive_typed'
        ? 'Typed'
        : mode.replace(/_/g, ' '),
  );
}

useKeyboardShortcuts(() => {
  const bindings = [
    {
      key: 'Enter',
      when: () => canStartToday.value,
      handler: () => startToday(),
    },
    {
      key: 'n',
      handler: () => {
        void router.push('/app/loadouts');
      },
    },
    {
      key: 's',
      when: () => syncState.value.pendingCount > 0,
      handler: () => {
        void flushNow();
      },
    },
  ];

  const pinned = pinnedLoadouts.value.slice(0, 9);
  for (let i = 0; i < pinned.length; i += 1) {
    const loadout = pinned[i];
    if (!loadout) {
      continue;
    }
    const counts = dueCountsById.value[loadout.id];
    const totalDue = counts ? counts.total : 0;
    bindings.push({
      key: String(i + 1),
      when: () => totalDue > 0,
      handler: () => startLoadout(loadout.id),
    });
  }

  return bindings;
});
</script>

<template>
  <div class="space-y-8">
    <!-- Loading Skeleton -->
    <template v-if="dashboardState === 'loading'">
      <section class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 sm:p-8 dark:border-zinc-800/80">
        <div class="space-y-4 animate-pulse">
          <div class="h-4 w-28 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div class="h-8 w-56 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div class="h-12 w-full sm:w-56 rounded-xl bg-zinc-200 dark:bg-zinc-800" />
        </div>
      </section>

      <section class="space-y-4">
        <div class="h-5 w-36 rounded bg-zinc-200 animate-pulse dark:bg-zinc-800" />
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div
            v-for="slot in 2"
            :key="slot"
            class="h-36 rounded-xl border border-zinc-200/80 bg-surface-card p-4 animate-pulse dark:border-zinc-800/80"
          />
        </div>
      </section>
    </template>

    <!-- Empty No Decks Onboarding -->
    <template v-else-if="dashboardState === 'empty_no_decks'">
      <section class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 sm:p-8 dark:border-zinc-800/80">
        <div class="max-w-xl space-y-4">
          <p class="text-xs font-semibold uppercase tracking-wider text-accent-primary">
            Welcome to Qrim
          </p>
          <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Begin your first study session
          </h1>
          <p class="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
            Start with a guided course or import your own vocabulary deck to build a daily review queue.
          </p>
          <div class="flex flex-col gap-3 pt-2 sm:flex-row">
            <UButton
              to="/app/courses"
              color="primary"
              size="lg"
              class="min-h-12 justify-center px-5 font-semibold"
            >
              Start Pilot French A1 Course
            </UButton>
            <UButton
              to="/app/decks"
              variant="outline"
              color="neutral"
              size="lg"
              class="min-h-12 justify-center px-5 font-semibold"
            >
              Import / Create Your First Deck
            </UButton>
          </div>
        </div>
      </section>
    </template>

    <!-- Hero Today Card (ready_with_due, offline_cached, all_caught_up) -->
    <template v-else>
      <UAlert
        v-if="error !== null && dashboardState !== 'offline_cached'"
        color="warning"
        variant="soft"
        :title="error.message"
        role="status"
      />

      <section
        class="rounded-2xl border border-zinc-200/80 bg-surface-card p-6 shadow-xs sm:p-8 dark:border-zinc-800/80"
        @mouseenter="prefetchDue('today')"
      >
        <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div class="space-y-2">
            <p class="text-xs font-semibold uppercase tracking-wider text-accent-primary">
              Today's Study
            </p>

            <template v-if="dashboardState === 'offline_cached'">
              <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                Offline · {{ offlineTodayCount }} cached cards ready
              </h1>
              <p class="text-sm text-zinc-600 dark:text-zinc-400">
                Reviews are saved locally and will sync automatically when you reconnect.
              </p>
            </template>

            <template v-else-if="dashboardState === 'all_caught_up'">
              <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                You're caught up for today.
              </h1>
              <p class="text-sm text-zinc-600 dark:text-zinc-400">
                All scheduled reviews are complete. You can practice a custom loadout or read ahead.
              </p>
            </template>

            <template v-else>
              <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-50">
                {{ todayDueCounts.reviewCount }} Reviews · {{ todayDueCounts.newCount }} New
              </h1>
              <p class="text-sm text-zinc-600 dark:text-zinc-400">
                {{ todayDueCounts.total }} cards queued across your active decks.
              </p>
            </template>
          </div>

          <div class="flex flex-col gap-2 sm:shrink-0">
            <UButton
              v-if="canStartToday"
              type="button"
              color="primary"
              size="xl"
              class="min-h-12 justify-center gap-2 px-6 font-semibold"
              @click="startToday"
            >
              <span>Start Today's Session</span>
              <ShortcutKbd keys="Enter" />
            </UButton>
            <div v-else class="flex flex-wrap gap-2">
              <UButton
                to="/app/loadouts"
                variant="outline"
                color="neutral"
                class="min-h-11"
              >
                Practice Custom Loadout
              </UButton>
              <UButton
                to="/app/courses"
                variant="soft"
                color="primary"
                class="min-h-11"
              >
                Read Next Course Lesson
              </UButton>
            </div>
          </div>
        </div>
      </section>

      <!-- Pinned Loadouts Grid -->
      <section class="space-y-4">
        <div class="flex items-center justify-between gap-4">
          <h2 class="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Pinned Loadouts
          </h2>
          <UButton
            to="/app/loadouts"
            variant="outline"
            color="neutral"
            size="sm"
            class="min-h-11 gap-2 px-3"
          >
            <span>+ New Loadout</span>
            <ShortcutKbd keys="n" />
          </UButton>
        </div>

        <div
          v-if="pinnedLoadouts.length === 0"
          class="rounded-xl border border-dashed border-zinc-300/80 bg-surface-subtle p-6 text-center dark:border-zinc-700/80"
        >
          <p class="text-sm text-zinc-600 dark:text-zinc-400">
            No pinned loadouts yet. Create a custom preset for focused verb, tag, or mode practice.
          </p>
        </div>

        <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <LoadoutCard
            v-for="(loadout, idx) in pinnedLoadouts"
            :key="loadout.id"
            :id="loadout.id"
            :title="loadout.name"
            language-code="all"
            :modes="formatModes(loadout)"
            :due-review-count="dueCountsById[loadout.id]?.reviewCount ?? 0"
            :due-new-count="dueCountsById[loadout.id]?.newCount ?? 0"
            :shortcut-number="idx < 9 ? idx + 1 : undefined"
            @study="startLoadout"
          />
        </div>
      </section>
    </template>
  </div>
</template>
