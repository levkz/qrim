import type { paths } from '@qrim/client';
import type { QrimApiClient } from '~/lib/api';
import type { CourseListFilters } from './keys';

export type CourseListPage =
  paths['/v1/courses']['get']['responses']['200']['content']['application/json'];
export type CourseSummary = CourseListPage['items'][number];

export type CourseTreeResponse =
  paths['/v1/courses/{slugOrId}']['get']['responses']['200']['content']['application/json'];
export type CourseCanDoDto = CourseTreeResponse['canDos'][number];
export type CourseUnitTree = CourseTreeResponse['units'][number];
export type CourseLessonSummary = CourseUnitTree['lessons'][number];
export type TheoryNodeSummary = CourseTreeResponse['theoryNodes'][number];

export type CourseLessonDetail =
  paths['/v1/courses/{slugOrId}/lessons/{lessonSlug}']['get']['responses']['200']['content']['application/json'];
export type CourseExerciseDetail = CourseLessonDetail['exercises'][number];

export type TheoryNodeDetail =
  paths['/v1/courses/{slugOrId}/theory/{theorySlug}']['get']['responses']['200']['content']['application/json'];
export type TheoryLinkedExercise = TheoryNodeDetail['exercises'][number];

export type RecordLessonProgressInput = NonNullable<
  paths['/v1/courses/{slugOrId}/lessons/{lessonSlug}/progress']['post']['requestBody']
>['content']['application/json'];
export type LessonProgressResponse =
  paths['/v1/courses/{slugOrId}/lessons/{lessonSlug}/progress']['post']['responses']['200']['content']['application/json'];

export type CourseCompetenceResponse =
  paths['/v1/courses/{slugOrId}/competence']['get']['responses']['200']['content']['application/json'];
export type LessonCompetence = CourseCompetenceResponse['lessons'][number];
export type CanDoCompetence = CourseCompetenceResponse['canDos'][number];
export type CompetenceStatus = LessonCompetence['status'];

function createApiError(
  message: string,
  status: number,
  cause: unknown,
): Error & { status: number } {
  return Object.assign(new Error(message), { status, cause });
}

export async function fetchCourses(
  client: QrimApiClient,
  filters: CourseListFilters = {},
): Promise<CourseListPage> {
  const result = await client.GET('/v1/courses', {
    params: {
      query: {
        targetLanguage: filters.targetLanguage,
        cursor: filters.cursor,
        limit: filters.limit,
      },
    },
  });
  if (result.data === undefined) {
    throw createApiError('Failed to fetch courses', result.response.status, result.error);
  }
  return result.data;
}

export async function fetchCourseTree(
  client: QrimApiClient,
  slugOrId: string,
): Promise<CourseTreeResponse> {
  const result = await client.GET('/v1/courses/{slugOrId}', {
    params: { path: { slugOrId } },
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to fetch course "${slugOrId}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function fetchCourseLesson(
  client: QrimApiClient,
  slugOrId: string,
  lessonSlug: string,
): Promise<CourseLessonDetail> {
  const result = await client.GET('/v1/courses/{slugOrId}/lessons/{lessonSlug}', {
    params: { path: { slugOrId, lessonSlug } },
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to fetch lesson "${lessonSlug}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function fetchCourseTheory(
  client: QrimApiClient,
  slugOrId: string,
  theorySlug: string,
): Promise<TheoryNodeDetail> {
  const result = await client.GET('/v1/courses/{slugOrId}/theory/{theorySlug}', {
    params: { path: { slugOrId, theorySlug } },
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to fetch theory "${theorySlug}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function fetchCourseCompetence(
  client: QrimApiClient,
  slugOrId: string,
): Promise<CourseCompetenceResponse> {
  const result = await client.GET('/v1/courses/{slugOrId}/competence', {
    params: { path: { slugOrId } },
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to fetch competence for "${slugOrId}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}

export async function recordLessonProgress(
  client: QrimApiClient,
  slugOrId: string,
  lessonSlug: string,
  input: RecordLessonProgressInput,
): Promise<LessonProgressResponse> {
  const result = await client.POST('/v1/courses/{slugOrId}/lessons/{lessonSlug}/progress', {
    params: { path: { slugOrId, lessonSlug } },
    body: input,
  });
  if (result.data === undefined) {
    throw createApiError(
      `Failed to save progress for lesson "${lessonSlug}"`,
      result.response.status,
      result.error,
    );
  }
  return result.data;
}
