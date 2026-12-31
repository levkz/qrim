<script setup lang="ts">
import type { UserCourseChapter } from '@qrim/shared';
import { computed, ref } from 'vue';
import type {
  CanDoCompetence,
  CompetenceStatus,
  CourseCompetenceResponse,
  CourseTreeResponse,
  LessonCompetence,
} from '~/queries/courses.queries';
import CompetenceBadge, { type CompetenceLevel } from '../ui/CompetenceBadge.vue';

const props = withDefaults(
  defineProps<{
    tree: CourseTreeResponse;
    competence?: CourseCompetenceResponse | null;
    chapters?: ReadonlyArray<UserCourseChapter>;
    readonly?: boolean;
  }>(),
  {
    competence: null,
    chapters: () => [],
    readonly: false,
  },
);

const emit = defineEmits<{
  addChapter: [afterUnitId: string | null];
}>();

const collapsedUnits = ref<ReadonlySet<string>>(new Set());

function toggleUnit(unitId: string): void {
  const next = new Set(collapsedUnits.value);
  if (next.has(unitId)) {
    next.delete(unitId);
  } else {
    next.add(unitId);
  }
  collapsedUnits.value = next;
}

const canDoByKey = computed(() => {
  const map = new Map<string, CanDoCompetence>();
  for (const item of props.competence?.canDos ?? []) {
    map.set(item.canDoKey, item);
  }
  return map;
});

const lessonCompBySlug = computed(() => {
  const map = new Map<string, LessonCompetence>();
  for (const item of props.competence?.lessons ?? []) {
    map.set(item.lessonSlug, item);
  }
  return map;
});

function toBadgeLevel(status: CompetenceStatus | undefined): CompetenceLevel {
  if (status === 'demonstrated') {
    return 'demonstrated';
  }
  if (status === 'covered') {
    return 'covered';
  }
  return 'not_started';
}

function unitCanDos(canDoIds: ReadonlyArray<string>) {
  return props.tree.canDos.filter((c) => canDoIds.includes(c.id) || canDoIds.includes(c.canDoKey));
}

function chaptersAfterUnit(unitId: string): ReadonlyArray<UserCourseChapter> {
  return props.chapters
    .filter((ch) => ch.afterUnitId === unitId)
    .sort((a, b) => a.position - b.position);
}

const trailingChapters = computed(() => {
  const unitIds = new Set(props.tree.units.map((u) => u.id));
  return props.chapters
    .filter((ch) => !ch.afterUnitId || !unitIds.has(ch.afterUnitId))
    .sort((a, b) => a.position - b.position);
});

function lessonLink(lessonSlug: string): string {
  return props.readonly
    ? `/courses/${props.tree.course.slug}?preview=${lessonSlug}`
    : `/app/courses/${props.tree.course.slug}/lessons/${lessonSlug}`;
}

function theoryLink(theorySlug: string): string {
  return `/app/courses/${props.tree.course.slug}/theory/${theorySlug}`;
}

function chapterLink(chapterId: string): string {
  return `/app/courses/${props.tree.course.slug}/chapters/${chapterId}`;
}
</script>

<template>
  <div class="space-y-4">
    <section
      v-for="(unit, unitIdx) in tree.units"
      :key="unit.id"
      class="overflow-hidden rounded-2xl border border-zinc-200/80 bg-surface-card dark:border-zinc-800/80"
    >
      <button
        type="button"
        class="flex min-h-14 w-full items-start justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40"
        :aria-expanded="!collapsedUnits.has(unit.id)"
        @click="toggleUnit(unit.id)"
      >
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Unit {{ unitIdx + 1 }}
            </span>
          </div>
          <h2 class="text-lg font-semibold text-zinc-950 dark:text-zinc-50">
            {{ unit.title }}
          </h2>
          <p v-if="unit.description" class="text-sm text-zinc-600 dark:text-zinc-400">
            {{ unit.description }}
          </p>
        </div>
        <span
          class="mt-1 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-zinc-500"
          aria-hidden="true"
        >
          {{ collapsedUnits.has(unit.id) ? '▸' : '▾' }}
        </span>
      </button>

      <div v-show="!collapsedUnits.has(unit.id)" class="border-t border-zinc-200/70 px-5 py-4 space-y-4 dark:border-zinc-800/70">
        <!-- CEFR Can-Do Statements -->
        <div v-if="unitCanDos(unit.canDoIds).length > 0" class="space-y-2">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            What you will be able to do
          </p>
          <ul class="space-y-2">
            <li
              v-for="canDo in unitCanDos(unit.canDoIds)"
              :key="canDo.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-subtle px-3.5 py-2.5"
            >
              <div class="flex min-w-0 flex-1 items-baseline gap-2">
                <span class="shrink-0 rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200">
                  {{ canDo.cefr }}
                </span>
                <span class="text-sm text-zinc-800 dark:text-zinc-200">
                  {{ canDo.statement }}
                </span>
              </div>
              <CompetenceBadge :level="toBadgeLevel(canDoByKey.get(canDo.canDoKey)?.status)" />
            </li>
          </ul>
        </div>

        <!-- Canonical Lessons -->
        <div class="space-y-2">
          <ul class="divide-y divide-zinc-200/60 rounded-xl border border-zinc-200/70 dark:divide-zinc-800/60 dark:border-zinc-800/70">
            <li
              v-for="lesson in unit.lessons"
              :key="lesson.id"
              class="flex items-center justify-between gap-3 px-4 py-3"
            >
              <NuxtLink
                v-if="!readonly"
                :to="lessonLink(lesson.slug)"
                class="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 hover:text-accent-primary"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {{ lesson.title }}
                  </p>
                  <p class="text-xs text-zinc-500 dark:text-zinc-400">
                    {{ lesson.exerciseCount }} {{ lesson.exerciseCount === 1 ? 'exercise' : 'exercises' }}
                  </p>
                </div>
                <CompetenceBadge :level="toBadgeLevel(lessonCompBySlug.get(lesson.slug)?.status)" />
              </NuxtLink>
              <div v-else class="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {{ lesson.title }}
                  </p>
                  <p class="text-xs text-zinc-500 dark:text-zinc-400">
                    {{ lesson.exerciseCount }} {{ lesson.exerciseCount === 1 ? 'exercise' : 'exercises' }}
                  </p>
                </div>
              </div>
            </li>

            <!-- Personal Notebook Chapters pinned after this unit -->
            <li
              v-for="chapter in chaptersAfterUnit(unit.id)"
              :key="chapter.id"
              class="flex items-center justify-between gap-3 bg-amber-50/35 px-4 py-3 dark:bg-amber-950/15"
            >
              <NuxtLink
                :to="chapterLink(chapter.id)"
                class="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 hover:text-accent-primary"
              >
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {{ chapter.title }}
                  </p>
                </div>
                <span class="shrink-0 rounded-full border border-note-personal bg-amber-100/70 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                  Personal
                </span>
              </NuxtLink>
            </li>
          </ul>
        </div>

        <div v-if="!readonly" class="flex justify-end">
          <button
            type="button"
            class="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            @click="emit('addChapter', unit.id)"
          >
            + Add Personal Note Page
          </button>
        </div>
      </div>
    </section>

    <!-- Grammar Reference / Theory Nodes -->
    <section
      v-if="tree.theoryNodes.length > 0 && !readonly"
      class="rounded-2xl border border-zinc-200/80 bg-surface-card p-5 space-y-3 dark:border-zinc-800/80"
    >
      <h2 class="text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
        Grammar &amp; Theory Reference
      </h2>
      <div class="grid gap-2 sm:grid-cols-2">
        <NuxtLink
          v-for="node in tree.theoryNodes"
          :key="node.id"
          :to="theoryLink(node.slug)"
          class="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-zinc-200/70 px-3.5 py-2.5 text-sm font-medium text-zinc-900 transition-colors hover:border-accent-primary/50 hover:bg-surface-subtle dark:border-zinc-800 dark:text-zinc-100"
        >
          <span class="truncate">{{ node.title }}</span>
          <span class="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
            {{ node.exerciseCount }} drills
          </span>
        </NuxtLink>
      </div>
    </section>

    <!-- Unpinned Personal Notebook Chapters -->
    <section
      v-if="!readonly && (trailingChapters.length > 0 || tree.units.length === 0)"
      class="rounded-2xl border border-zinc-200/80 border-l-4 border-l-note-personal bg-amber-50/25 p-5 space-y-3 dark:border-zinc-800/80 dark:border-l-note-personal dark:bg-amber-950/10"
    >
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-sm font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
          Personal Notebook Chapters
        </h2>
        <button
          type="button"
          class="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-accent-primary hover:bg-teal-50 dark:hover:bg-teal-950/40"
          @click="emit('addChapter', null)"
        >
          + Add Personal Note Page
        </button>
      </div>
      <ul v-if="trailingChapters.length > 0" class="space-y-2">
        <li v-for="chapter in trailingChapters" :key="chapter.id">
          <NuxtLink
            :to="chapterLink(chapter.id)"
            class="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-zinc-200/70 bg-surface-card px-4 py-2.5 text-sm font-medium text-zinc-900 hover:border-accent-primary/50 dark:border-zinc-800 dark:text-zinc-100"
          >
            <span class="truncate">{{ chapter.title }}</span>
            <span class="shrink-0 rounded-full border border-note-personal bg-amber-100/70 px-2.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
              Personal
            </span>
          </NuxtLink>
        </li>
      </ul>
    </section>
  </div>
</template>
