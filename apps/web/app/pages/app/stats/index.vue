<script setup lang="ts">
import { computed } from 'vue';
import { usePortability } from '~/composables/use-portability';
import { useSrsStats } from '~/composables/use-srs-stats';

definePageMeta({
  layout: 'app',
});

const { stats, isLoading, error, refresh } = useSrsStats();
const { exportReviews, exportAccount, isExporting } = usePortability();

const totalCards = computed(() => stats.value?.totalCards ?? 0);
const dueCards = computed(() => stats.value?.dueCards ?? 0);
const totalReviews = computed(() => stats.value?.totalReviews ?? 0);
const scheduledReviews = computed(() => stats.value?.scheduledReviews ?? 0);

const cardsByState = computed(() => {
  const s = stats.value?.cardsByState;
  return {
    new: s?.new ?? 0,
    learning: s?.learning ?? 0,
    review: s?.review ?? 0,
    relearning: s?.relearning ?? 0,
  };
});

const statePercentages = computed(() => {
  const total = totalCards.value || 1;
  return {
    new: Math.round((cardsByState.value.new / total) * 100),
    learning: Math.round((cardsByState.value.learning / total) * 100),
    review: Math.round((cardsByState.value.review / total) * 100),
    relearning: Math.round((cardsByState.value.relearning / total) * 100),
  };
});

const optimizationProgress = computed(() => {
  if (!stats.value) return 0;
  return Math.min(
    100,
    Math.round((stats.value.totalReviews / stats.value.optimizationThreshold) * 100),
  );
});
</script>

<template>
  <div class="space-y-8">
    <!-- Header -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div class="min-w-0">
        <h1 class="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Retention & Data Ownership
        </h1>
        <p class="text-sm text-zinc-600 dark:text-zinc-400">
          Calm overview of FSRS-6 memory states, review volume, and complete account exports.
        </p>
      </div>

      <UButton
        type="button"
        variant="outline"
        color="neutral"
        size="sm"
        class="min-h-11 self-start whitespace-nowrap shrink-0 font-medium sm:min-h-9 sm:self-auto"
        icon="i-lucide-refresh-cw"
        :loading="isLoading"
        @click="refresh"
      >
        Refresh Stats
      </UButton>
    </div>

    <UAlert v-if="error" color="warning" variant="soft" :title="error.message" role="alert" />

    <!-- Loading Skeleton -->
    <div v-if="isLoading && !stats" class="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <div
        v-for="slot in 4"
        :key="slot"
        class="h-28 rounded-xl border border-zinc-200/80 bg-surface-card p-4 animate-pulse dark:border-zinc-800/80"
      />
    </div>

    <template v-else-if="stats">
      <!-- High-Level Overview Metrics -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div class="rounded-xl border border-zinc-200/80 bg-surface-card p-4 shadow-xs dark:border-zinc-800/80">
          <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Total Cards
          </span>
          <div class="mt-1 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {{ totalCards }}
          </div>
          <span class="mt-0.5 text-[11px] text-zinc-500">
            Enrolled in SRS
          </span>
        </div>

        <div class="rounded-xl border border-zinc-200/80 bg-surface-card p-4 shadow-xs dark:border-zinc-800/80">
          <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Due Now
          </span>
          <div class="mt-1 text-2xl font-bold tracking-tight text-accent-primary">
            {{ dueCards }}
          </div>
          <span class="mt-0.5 text-[11px] text-zinc-500">
            Ready for review
          </span>
        </div>

        <div class="rounded-xl border border-zinc-200/80 bg-surface-card p-4 shadow-xs dark:border-zinc-800/80">
          <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Scheduled
          </span>
          <div class="mt-1 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {{ scheduledReviews }}
          </div>
          <span class="mt-0.5 text-[11px] text-zinc-500">
            Future intervals
          </span>
        </div>

        <div class="rounded-xl border border-zinc-200/80 bg-surface-card p-4 shadow-xs dark:border-zinc-800/80">
          <span class="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Reviews Logged
          </span>
          <div class="mt-1 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {{ totalReviews }}
          </div>
          <span class="mt-0.5 text-[11px] text-zinc-500">
            Lifetime repetitions
          </span>
        </div>
      </div>

      <!-- FSRS-6 Memory States Breakdown -->
      <section class="space-y-4 rounded-xl border border-zinc-200/80 bg-surface-card p-5 shadow-xs dark:border-zinc-800/80">
        <div>
          <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Memory State Distribution
          </h2>
          <p class="text-xs text-zinc-500 dark:text-zinc-400">
            Cards classified according to the DSR (Difficulty, Stability, Retrievability) model.
          </p>
        </div>

        <!-- Distribution Progress Bar -->
        <div class="h-3 w-full overflow-hidden rounded-full bg-zinc-100 flex dark:bg-zinc-800">
          <div
            class="bg-sky-500 transition-all duration-300"
            :style="{ width: `${statePercentages.new}%` }"
            title="New"
          />
          <div
            class="bg-amber-500 transition-all duration-300"
            :style="{ width: `${statePercentages.learning}%` }"
            title="Learning"
          />
          <div
            class="bg-emerald-500 transition-all duration-300"
            :style="{ width: `${statePercentages.review}%` }"
            title="Review"
          />
          <div
            class="bg-rose-500 transition-all duration-300"
            :style="{ width: `${statePercentages.relearning}%` }"
            title="Relearning"
          />
        </div>

        <!-- State Cards Grid -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="rounded-lg border border-zinc-200/70 bg-surface-canvas p-3 dark:border-zinc-800/70">
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400">
                <span class="size-2 rounded-full bg-sky-500" />
                New
              </span>
              <span class="text-xs font-mono font-medium text-zinc-500">
                {{ statePercentages.new }}%
              </span>
            </div>
            <div class="mt-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              {{ cardsByState.new }}
            </div>
            <p class="mt-0.5 text-[11px] text-zinc-500">
              Unseen cards awaiting introduction
            </p>
          </div>

          <div class="rounded-lg border border-zinc-200/70 bg-surface-canvas p-3 dark:border-zinc-800/70">
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                <span class="size-2 rounded-full bg-amber-500" />
                Learning
              </span>
              <span class="text-xs font-mono font-medium text-zinc-500">
                {{ statePercentages.learning }}%
              </span>
            </div>
            <div class="mt-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              {{ cardsByState.learning }}
            </div>
            <p class="mt-0.5 text-[11px] text-zinc-500">
              In initial short-term acquisition steps
            </p>
          </div>

          <div class="rounded-lg border border-zinc-200/70 bg-surface-canvas p-3 dark:border-zinc-800/70">
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <span class="size-2 rounded-full bg-emerald-500" />
                Review
              </span>
              <span class="text-xs font-mono font-medium text-zinc-500">
                {{ statePercentages.review }}%
              </span>
            </div>
            <div class="mt-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              {{ cardsByState.review }}
            </div>
            <p class="mt-0.5 text-[11px] text-zinc-500">
              Consolidated in long-term memory
            </p>
          </div>

          <div class="rounded-lg border border-zinc-200/70 bg-surface-canvas p-3 dark:border-zinc-800/70">
            <div class="flex items-center justify-between">
              <span class="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                <span class="size-2 rounded-full bg-rose-500" />
                Relearning
              </span>
              <span class="text-xs font-mono font-medium text-zinc-500">
                {{ statePercentages.relearning }}%
              </span>
            </div>
            <div class="mt-2 text-xl font-bold text-zinc-900 dark:text-zinc-100">
              {{ cardsByState.relearning }}
            </div>
            <p class="mt-0.5 text-[11px] text-zinc-500">
              Lapsed cards undergoing re-acquisition
            </p>
          </div>
        </div>
      </section>

      <!-- FSRS Parameter Optimization Readiness -->
      <section class="rounded-xl border border-zinc-200/80 bg-surface-card p-5 shadow-xs dark:border-zinc-800/80">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                FSRS Parameter Optimization
              </h2>
              <span
                v-if="stats.optimizationReady"
                class="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                Ready
              </span>
              <span
                v-else
                class="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
              >
                In Training
              </span>
            </div>
            <p class="text-xs text-zinc-600 dark:text-zinc-400 max-w-xl">
              {{
                stats.optimizationReady
                  ? 'You have recorded over 1,000 reviews. Your review logs contain sufficient statistical power to fit personalized 21-parameter FSRS-6 weights.'
                  : `${stats.totalReviews} of ${stats.optimizationThreshold} reviews collected (${stats.optimizationThreshold - stats.totalReviews} remaining until personalized FSRS-6 parameter optimization unlocks).`
              }}
            </p>
          </div>

          <div class="w-full sm:w-48 space-y-1.5 shrink-0">
            <div class="flex justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400">
              <span>Progress</span>
              <span>{{ optimizationProgress }}%</span>
            </div>
            <div class="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                class="h-full bg-accent-primary transition-all duration-300"
                :style="{ width: `${optimizationProgress}%` }"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Data Ownership & Portability Section -->
      <section class="rounded-xl border border-zinc-200/80 bg-surface-card p-5 shadow-xs dark:border-zinc-800/80">
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Data Ownership & Complete Portability
          </h2>
          <p class="text-xs text-zinc-600 dark:text-zinc-400">
            Your study history and vocabulary library belong strictly to you. Export your complete data without lock-in at any time.
          </p>
        </div>

        <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="flex flex-col justify-between rounded-lg border border-zinc-200/70 bg-surface-canvas p-4 dark:border-zinc-800/70">
            <div>
              <h3 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Review Logs (CSV)
              </h3>
              <p class="mt-1 text-xs text-zinc-500">
                Spreadsheet of every graded recall attempt, timestamps, intervals, and ratings.
              </p>
            </div>
            <div class="mt-4">
              <UButton
                type="button"
                variant="outline"
                color="neutral"
                size="sm"
                class="w-full min-h-11 sm:min-h-9 font-medium"
                icon="i-lucide-download"
                :loading="isExporting"
                @click="exportReviews('csv')"
              >
                Export CSV
              </UButton>
            </div>
          </div>

          <div class="flex flex-col justify-between rounded-lg border border-zinc-200/70 bg-surface-canvas p-4 dark:border-zinc-800/70">
            <div>
              <h3 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Review Logs (JSONL)
              </h3>
              <p class="mt-1 text-xs text-zinc-500">
                Machine-readable newline-delimited JSON log format for data pipelines and analysis.
              </p>
            </div>
            <div class="mt-4">
              <UButton
                type="button"
                variant="outline"
                color="neutral"
                size="sm"
                class="w-full min-h-11 sm:min-h-9 font-medium"
                icon="i-lucide-file-text"
                :loading="isExporting"
                @click="exportReviews('jsonl')"
              >
                Export JSONL
              </UButton>
            </div>
          </div>

          <div class="flex flex-col justify-between rounded-lg border border-zinc-200/70 bg-surface-canvas p-4 dark:border-zinc-800/70">
            <div>
              <h3 class="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Full Account Backup
              </h3>
              <p class="mt-1 text-xs text-zinc-500">
                Complete archive containing profile, decks, cards, loadouts, smart tags, and history.
              </p>
            </div>
            <div class="mt-4">
              <UButton
                type="button"
                color="primary"
                size="sm"
                class="w-full min-h-11 sm:min-h-9 font-semibold"
                icon="i-lucide-archive"
                :loading="isExporting"
                @click="exportAccount"
              >
                Download Archive
              </UButton>
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
