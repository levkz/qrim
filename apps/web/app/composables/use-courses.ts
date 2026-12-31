import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { type ComputedRef, type MaybeRefOrGetter, computed, toValue } from 'vue';
import { useApiClient } from '~/lib/api';
import {
  type CourseCompetenceResponse,
  type CourseLessonDetail,
  type CourseSummary,
  type CourseTreeResponse,
  type LessonProgressResponse,
  type RecordLessonProgressInput,
  type TheoryNodeDetail,
  fetchCourseCompetence,
  fetchCourseLesson,
  fetchCourseTheory,
  fetchCourseTree,
  fetchCourses,
  recordLessonProgress,
} from '~/queries/courses.queries';
import { type CourseListFilters, queryKeys } from '~/queries/keys';

const STATIC_COURSE_STALE_TIME_MS = 15 * 60_000;

export type UseCoursesReturn = {
  courses: ComputedRef<ReadonlyArray<CourseSummary>>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  refresh: () => Promise<void>;
};

export function useCourses(filters: MaybeRefOrGetter<CourseListFilters> = {}): UseCoursesReturn {
  const client = useApiClient();
  const normalizedFilters = computed(() => toValue(filters));

  const query = useQuery({
    queryKey: computed(() => queryKeys.courses.list(normalizedFilters.value)),
    queryFn: () => fetchCourses(client, normalizedFilters.value),
    staleTime: STATIC_COURSE_STALE_TIME_MS,
  });

  return {
    courses: computed(() => query.data.value?.items ?? []),
    isLoading: computed(() => query.isPending.value),
    error: computed(() => query.error.value ?? null),
    refresh: async () => {
      await query.refetch();
    },
  };
}

export type UseCourseTreeOptions = {
  includeCompetence?: MaybeRefOrGetter<boolean>;
};

export type UseCourseTreeReturn = {
  tree: ComputedRef<CourseTreeResponse | null>;
  competence: ComputedRef<CourseCompetenceResponse | null>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  refresh: () => Promise<void>;
};

export function useCourseTree(
  slugOrId: MaybeRefOrGetter<string>,
  options: UseCourseTreeOptions = {},
): UseCourseTreeReturn {
  const client = useApiClient();
  const resolvedSlug = computed(() => toValue(slugOrId));
  const includeCompetence = computed(() => toValue(options.includeCompetence) ?? true);

  const treeQuery = useQuery({
    queryKey: computed(() => queryKeys.courses.tree(resolvedSlug.value)),
    queryFn: () => fetchCourseTree(client, resolvedSlug.value),
    enabled: computed(() => resolvedSlug.value.length > 0),
    staleTime: STATIC_COURSE_STALE_TIME_MS,
  });

  const competenceQuery = useQuery({
    queryKey: computed(() => queryKeys.courses.competence(resolvedSlug.value)),
    queryFn: () => fetchCourseCompetence(client, resolvedSlug.value),
    enabled: computed(() => resolvedSlug.value.length > 0 && includeCompetence.value),
  });

  return {
    tree: computed(() => treeQuery.data.value ?? null),
    competence: computed(() => competenceQuery.data.value ?? null),
    isLoading: computed(
      () =>
        treeQuery.isPending.value || (includeCompetence.value && competenceQuery.isPending.value),
    ),
    error: computed(() => treeQuery.error.value ?? competenceQuery.error.value ?? null),
    refresh: async () => {
      await Promise.all([
        treeQuery.refetch(),
        includeCompetence.value ? competenceQuery.refetch() : Promise.resolve(),
      ]);
    },
  };
}

export type UseCourseLessonReturn = {
  lesson: ComputedRef<CourseLessonDetail | null>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  isSavingProgress: ComputedRef<boolean>;
  recordProgress: (input: RecordLessonProgressInput) => Promise<LessonProgressResponse>;
  refresh: () => Promise<void>;
};

export function useCourseLesson(
  slugOrId: MaybeRefOrGetter<string>,
  lessonSlug: MaybeRefOrGetter<string>,
): UseCourseLessonReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const resolvedCourse = computed(() => toValue(slugOrId));
  const resolvedLesson = computed(() => toValue(lessonSlug));

  const lessonQuery = useQuery({
    queryKey: computed(() => queryKeys.courses.lesson(resolvedCourse.value, resolvedLesson.value)),
    queryFn: () => fetchCourseLesson(client, resolvedCourse.value, resolvedLesson.value),
    enabled: computed(() => resolvedCourse.value.length > 0 && resolvedLesson.value.length > 0),
    staleTime: STATIC_COURSE_STALE_TIME_MS,
  });

  const progressMutation = useMutation({
    mutationFn: (input: RecordLessonProgressInput) =>
      recordLessonProgress(client, resolvedCourse.value, resolvedLesson.value, input),
    onSuccess: async (_data, variables) => {
      const invalidations: Array<Promise<void>> = [
        queryClient.invalidateQueries({
          queryKey: queryKeys.courses.competence(resolvedCourse.value),
        }),
      ];
      if (variables.enrollSrs) {
        invalidations.push(
          queryClient.invalidateQueries({ queryKey: queryKeys.loadouts.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.srs.all }),
        );
      }
      await Promise.all(invalidations);
    },
  });

  return {
    lesson: computed(() => lessonQuery.data.value ?? null),
    isLoading: computed(() => lessonQuery.isPending.value),
    error: computed(() => lessonQuery.error.value ?? null),
    isSavingProgress: computed(() => progressMutation.isPending.value),
    recordProgress: progressMutation.mutateAsync,
    refresh: async () => {
      await lessonQuery.refetch();
    },
  };
}

export type UseTheoryNodeReturn = {
  theory: ComputedRef<TheoryNodeDetail | null>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  refresh: () => Promise<void>;
};

export function useTheoryNode(
  slugOrId: MaybeRefOrGetter<string>,
  theorySlug: MaybeRefOrGetter<string>,
): UseTheoryNodeReturn {
  const client = useApiClient();
  const resolvedCourse = computed(() => toValue(slugOrId));
  const resolvedTheory = computed(() => toValue(theorySlug));

  const query = useQuery({
    queryKey: computed(() => queryKeys.courses.theory(resolvedCourse.value, resolvedTheory.value)),
    queryFn: () => fetchCourseTheory(client, resolvedCourse.value, resolvedTheory.value),
    enabled: computed(() => resolvedCourse.value.length > 0 && resolvedTheory.value.length > 0),
    staleTime: STATIC_COURSE_STALE_TIME_MS,
  });

  return {
    theory: computed(() => query.data.value ?? null),
    isLoading: computed(() => query.isPending.value),
    error: computed(() => query.error.value ?? null),
    refresh: async () => {
      await query.refetch();
    },
  };
}
