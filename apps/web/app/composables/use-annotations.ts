import type {
  Annotation,
  AnnotationPage,
  AnnotationTargetType,
  CreateAnnotationInput,
  CreateUserCourseChapterInput,
  UpdateAnnotationInput,
  UpdateUserCourseChapterInput,
  UserCourseChapter,
} from '@qrim/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { type ComputedRef, type MaybeRefOrGetter, computed, toValue } from 'vue';
import { useApiClient } from '~/lib/api';
import {
  createAnnotation as apiCreateAnnotation,
  createCourseChapter as apiCreateCourseChapter,
  deleteAnnotation as apiDeleteAnnotation,
  deleteCourseChapter as apiDeleteCourseChapter,
  fetchAnnotationBacklinks as apiFetchAnnotationBacklinks,
  fetchAnnotations as apiFetchAnnotations,
  fetchCourseChapters as apiFetchCourseChapters,
  updateAnnotation as apiUpdateAnnotation,
  updateCourseChapter as apiUpdateCourseChapter,
} from '~/queries/annotations.queries';
import { type AnnotationListFilters, queryKeys } from '~/queries/keys';

export type UseAnnotationsReturn = {
  annotations: ComputedRef<ReadonlyArray<Annotation>>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  isMutating: ComputedRef<boolean>;
  createAnnotation: (input: CreateAnnotationInput) => Promise<Annotation>;
  updateAnnotation: (annotationId: string, input: UpdateAnnotationInput) => Promise<Annotation>;
  deleteAnnotation: (annotationId: string) => Promise<void>;
  refresh: () => Promise<void>;
};

export function useAnnotations(
  filters: MaybeRefOrGetter<AnnotationListFilters>,
  enabled: MaybeRefOrGetter<boolean> = true,
): UseAnnotationsReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const normalizedFilters = computed(() => toValue(filters));
  const isEnabled = computed(() => toValue(enabled));
  const listKey = computed(() => queryKeys.annotations.list(normalizedFilters.value));

  const query = useQuery({
    queryKey: listKey,
    queryFn: () => apiFetchAnnotations(client, normalizedFilters.value),
    enabled: isEnabled,
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateAnnotationInput) => apiCreateAnnotation(client, input),
    onMutate: async (input) => {
      const key = listKey.value;
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<AnnotationPage>(key);
      if (previous) {
        const now = new Date().toISOString();
        const optimistic: Annotation = {
          id: `optimistic-${Date.now()}`,
          userId: 'me',
          kind: input.kind,
          targetType: input.targetType,
          targetId: input.targetId,
          blockId: input.blockId ?? null,
          selector: input.selector ?? null,
          noteMarkdown: input.noteMarkdown ?? null,
          outboundLinks: input.outboundLinks ?? [],
          createdAt: now,
          updatedAt: now,
        };
        queryClient.setQueryData<AnnotationPage>(key, {
          ...previous,
          items: [...previous.items, optimistic],
        });
      }
      return { previous, key };
    },
    onError: (_err, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.key, context.previous);
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.annotations.all });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ annotationId, input }: { annotationId: string; input: UpdateAnnotationInput }) =>
      apiUpdateAnnotation(client, annotationId, input),
    onMutate: async ({ annotationId, input }) => {
      const key = listKey.value;
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<AnnotationPage>(key);
      if (previous) {
        queryClient.setQueryData<AnnotationPage>(key, {
          ...previous,
          items: previous.items.map((item) =>
            item.id === annotationId
              ? {
                  ...item,
                  ...(input.blockId !== undefined ? { blockId: input.blockId } : {}),
                  ...(input.selector !== undefined ? { selector: input.selector } : {}),
                  ...(input.noteMarkdown !== undefined ? { noteMarkdown: input.noteMarkdown } : {}),
                  ...(input.outboundLinks !== undefined
                    ? { outboundLinks: input.outboundLinks }
                    : {}),
                  updatedAt: new Date().toISOString(),
                }
              : item,
          ),
        });
      }
      return { previous, key };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.key, context.previous);
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.annotations.all });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (annotationId: string) => apiDeleteAnnotation(client, annotationId),
    onMutate: async (annotationId) => {
      const key = listKey.value;
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<AnnotationPage>(key);
      if (previous) {
        queryClient.setQueryData<AnnotationPage>(key, {
          ...previous,
          items: previous.items.filter((item) => item.id !== annotationId),
        });
      }
      return { previous, key };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.key, context.previous);
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.annotations.all });
    },
  });

  return {
    annotations: computed(() => query.data.value?.items ?? []),
    isLoading: computed(() => query.isPending.value),
    error: computed(() => query.error.value ?? null),
    isMutating: computed(
      () =>
        createMutation.isPending.value ||
        updateMutation.isPending.value ||
        deleteMutation.isPending.value,
    ),
    createAnnotation: createMutation.mutateAsync,
    updateAnnotation: (annotationId: string, input: UpdateAnnotationInput) =>
      updateMutation.mutateAsync({ annotationId, input }),
    deleteAnnotation: deleteMutation.mutateAsync,
    refresh: async () => {
      await query.refetch();
    },
  };
}

export type UseAnnotationBacklinksReturn = {
  backlinks: ComputedRef<ReadonlyArray<Annotation>>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
};

export function useAnnotationBacklinks(
  targetType: MaybeRefOrGetter<AnnotationTargetType>,
  targetId: MaybeRefOrGetter<string>,
): UseAnnotationBacklinksReturn {
  const client = useApiClient();
  const resolvedType = computed(() => toValue(targetType));
  const resolvedId = computed(() => toValue(targetId));

  const query = useQuery({
    queryKey: computed(() => queryKeys.annotations.backlinks(resolvedType.value, resolvedId.value)),
    queryFn: () => apiFetchAnnotationBacklinks(client, resolvedType.value, resolvedId.value),
    enabled: computed(() => resolvedId.value.length > 0),
  });

  return {
    backlinks: computed(() => query.data.value?.items ?? []),
    isLoading: computed(() => query.isPending.value),
    error: computed(() => query.error.value ?? null),
  };
}

export type UseCourseChaptersReturn = {
  chapters: ComputedRef<ReadonlyArray<UserCourseChapter>>;
  isLoading: ComputedRef<boolean>;
  error: ComputedRef<Error | null>;
  createChapter: (input: CreateUserCourseChapterInput) => Promise<UserCourseChapter>;
  updateChapter: (
    chapterId: string,
    input: UpdateUserCourseChapterInput,
  ) => Promise<UserCourseChapter>;
  deleteChapter: (chapterId: string) => Promise<void>;
};

export function useCourseChapters(
  courseId: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean> = true,
): UseCourseChaptersReturn {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const resolvedCourseId = computed(() => toValue(courseId));
  const isEnabled = computed(() => resolvedCourseId.value.length > 0 && toValue(enabled));

  const query = useQuery({
    queryKey: computed(() => queryKeys.courses.chapters(resolvedCourseId.value)),
    queryFn: () => apiFetchCourseChapters(client, resolvedCourseId.value),
    enabled: isEnabled,
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateUserCourseChapterInput) =>
      apiCreateCourseChapter(client, resolvedCourseId.value, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.courses.chapters(resolvedCourseId.value),
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      chapterId,
      input,
    }: {
      chapterId: string;
      input: UpdateUserCourseChapterInput;
    }) => apiUpdateCourseChapter(client, resolvedCourseId.value, chapterId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.courses.chapters(resolvedCourseId.value),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (chapterId: string) =>
      apiDeleteCourseChapter(client, resolvedCourseId.value, chapterId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.courses.chapters(resolvedCourseId.value),
      });
    },
  });

  return {
    chapters: computed(() => query.data.value?.items ?? []),
    isLoading: computed(() => query.isPending.value),
    error: computed(() => query.error.value ?? null),
    createChapter: createMutation.mutateAsync,
    updateChapter: (chapterId: string, input: UpdateUserCourseChapterInput) =>
      updateMutation.mutateAsync({ chapterId, input }),
    deleteChapter: deleteMutation.mutateAsync,
  };
}
