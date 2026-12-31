import type {
  Annotation,
  AnnotationPage,
  AnnotationTargetType,
  CreateAnnotationInput,
  CreateUserCourseChapterInput,
  UpdateAnnotationInput,
  UpdateUserCourseChapterInput,
  UserCourseChapter,
  UserCourseChapterList,
} from '@qrim/shared';
import type { QrimApiClient } from '~/lib/api';
import type { AnnotationListFilters } from './keys';

function createApiError(
  message: string,
  status: number,
  cause: unknown,
): Error & { status: number } {
  return Object.assign(new Error(message), { status, cause });
}

export async function fetchAnnotations(
  client: QrimApiClient,
  filters: AnnotationListFilters = {},
): Promise<AnnotationPage> {
  const result = await client.GET('/v1/annotations', {
    params: {
      query: {
        targetType: filters.targetType,
        targetId: filters.targetId,
        kind: filters.kind,
        cursor: filters.cursor,
        limit: filters.limit,
      },
    },
  });
  if (result.data === undefined) {
    throw createApiError('Failed to fetch annotations', result.response.status, result.error);
  }
  return result.data;
}

export async function fetchAnnotationBacklinks(
  client: QrimApiClient,
  targetType: AnnotationTargetType,
  targetId: string,
): Promise<AnnotationPage> {
  const result = await client.GET('/v1/annotations/backlinks', {
    params: {
      query: {
        targetType,
        targetId,
      },
    },
  });
  if (result.data === undefined) {
    throw createApiError('Failed to fetch backlinks', result.response.status, result.error);
  }
  return result.data;
}

export async function createAnnotation(
  client: QrimApiClient,
  input: CreateAnnotationInput,
): Promise<Annotation> {
  const result = await client.POST('/v1/annotations', {
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError('Failed to create annotation', result.response.status, result.error);
  }
  return result.data;
}

export async function updateAnnotation(
  client: QrimApiClient,
  annotationId: string,
  input: UpdateAnnotationInput,
): Promise<Annotation> {
  const result = await client.PATCH('/v1/annotations/{id}', {
    params: { path: { id: annotationId } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to update annotation "${annotationId}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function deleteAnnotation(client: QrimApiClient, annotationId: string): Promise<void> {
  const result = await client.DELETE('/v1/annotations/{id}', {
    params: { path: { id: annotationId } },
  });
  if (!result.response.ok) {
    throw createApiError(
      `Failed to delete annotation "${annotationId}"`,
      result.response.status,
      result.error,
    );
  }
}

export async function fetchCourseChapters(
  client: QrimApiClient,
  courseId: string,
): Promise<UserCourseChapterList> {
  const result = await client.GET('/v1/courses/{courseId}/chapters', {
    params: { path: { courseId } },
  });
  if (result.data === undefined) {
    throw createApiError('Failed to fetch personal chapters', result.response.status, result.error);
  }
  return result.data;
}

export async function createCourseChapter(
  client: QrimApiClient,
  courseId: string,
  input: CreateUserCourseChapterInput,
): Promise<UserCourseChapter> {
  const result = await client.POST('/v1/courses/{courseId}/chapters', {
    params: { path: { courseId } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError('Failed to create personal chapter', result.response.status, result.error);
  }
  return result.data;
}

export async function updateCourseChapter(
  client: QrimApiClient,
  courseId: string,
  chapterId: string,
  input: UpdateUserCourseChapterInput,
): Promise<UserCourseChapter> {
  const result = await client.PATCH('/v1/courses/{courseId}/chapters/{chapterId}', {
    params: { path: { courseId, chapterId } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to update personal chapter "${chapterId}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function deleteCourseChapter(
  client: QrimApiClient,
  courseId: string,
  chapterId: string,
): Promise<void> {
  const result = await client.DELETE('/v1/courses/{courseId}/chapters/{chapterId}', {
    params: { path: { courseId, chapterId } },
  });
  if (!result.response.ok) {
    throw createApiError(
      `Failed to delete personal chapter "${chapterId}"`,
      result.response.status,
      result.error,
    );
  }
}
