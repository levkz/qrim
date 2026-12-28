import { markdownToProseMirrorDoc } from '@qrim/markdown';
import {
  type Annotation,
  type AnnotationListQuery,
  type AnnotationOutboundLink,
  type AnnotationPage,
  AnnotationTargetTypeSchema,
  type BacklinksQuery,
  type CreateAnnotationInput,
  type CreateUserCourseChapterInput,
  type UpdateAnnotationInput,
  type UpdateUserCourseChapterInput,
  type UserCourseChapter,
  createId,
} from '@qrim/shared';
import type { Database } from '../../db/client';
import { type OutboxEventInput, writeOutboxEvent } from '../../db/outbox';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors';
import type { AnnotationsRepository, DbExecutor } from './repository';
import type { AnnotationRow, UserCourseChapterRow } from './schema';

const WIKILINK_REGEX = /\[\[(lesson|theory|sense|card):([^\]|\s]+)(?:\|([^\]]+))?\]\]/g;

export interface AnnotationsService {
  listAnnotations(userId: string, query: AnnotationListQuery): Promise<AnnotationPage>;
  createAnnotation(userId: string, input: CreateAnnotationInput): Promise<Annotation>;
  updateAnnotation(
    userId: string,
    annotationId: string,
    patch: UpdateAnnotationInput,
  ): Promise<Annotation>;
  deleteAnnotation(userId: string, annotationId: string): Promise<void>;
  listBacklinks(userId: string, query: BacklinksQuery): Promise<AnnotationPage>;
  exportUserAnnotations(userId: string): Promise<Annotation[]>;

  listCourseChapters(userId: string, courseId: string): Promise<UserCourseChapter[]>;
  createCourseChapter(
    userId: string,
    courseId: string,
    input: CreateUserCourseChapterInput,
  ): Promise<UserCourseChapter>;
  updateCourseChapter(
    userId: string,
    courseId: string,
    chapterId: string,
    patch: UpdateUserCourseChapterInput,
  ): Promise<UserCourseChapter>;
  deleteCourseChapter(userId: string, courseId: string, chapterId: string): Promise<void>;
  exportUserCourseChapters(userId: string): Promise<UserCourseChapter[]>;
}

export interface CreateAnnotationsServiceDeps {
  db: Database;
  repo: AnnotationsRepository;
  writeOutbox?: (tx: DbExecutor, event: OutboxEventInput) => Promise<string>;
}

function toAnnotationDto(row: AnnotationRow): Annotation {
  return {
    id: row.id,
    userId: row.userId,
    kind: row.kind,
    targetType: row.targetType,
    targetId: row.targetId,
    blockId: row.blockId,
    selector: row.selector,
    noteMarkdown: row.noteMarkdown,
    outboundLinks: row.outboundLinks,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toChapterDto(row: UserCourseChapterRow): UserCourseChapter {
  return {
    id: row.id,
    userId: row.userId,
    courseId: row.courseId,
    afterUnitId: row.afterUnitId,
    slug: row.slug,
    title: row.title,
    markdownSource: row.markdownSource,
    compiledDoc: row.compiledDoc,
    position: row.position,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt: createdAt.toISOString(), id }), 'utf8').toString(
    'base64url',
  );
}

function decodeCursor(raw?: string): { readonly createdAt: Date; readonly id: string } | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('createdAt' in parsed) ||
      !('id' in parsed) ||
      typeof parsed.createdAt !== 'string' ||
      typeof parsed.id !== 'string'
    ) {
      throw new ValidationError('Invalid pagination cursor');
    }
    const createdAt = new Date(parsed.createdAt);
    if (Number.isNaN(createdAt.getTime())) {
      throw new ValidationError('Invalid pagination cursor');
    }
    return { createdAt, id: parsed.id };
  } catch (err) {
    if (err instanceof ValidationError) {
      throw err;
    }
    throw new ValidationError('Invalid pagination cursor');
  }
}

function extractOutboundLinks(
  explicitLinks: ReadonlyArray<AnnotationOutboundLink> | undefined,
  noteMarkdown: string | null | undefined,
): AnnotationOutboundLink[] {
  const seen = new Set<string>();
  const result: AnnotationOutboundLink[] = [];

  const addLink = (link: AnnotationOutboundLink): void => {
    const key = `${link.targetType}:${link.targetId}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    result.push(link);
  };

  if (explicitLinks) {
    for (const link of explicitLinks) {
      addLink(link);
    }
  }

  if (noteMarkdown) {
    for (const match of noteMarkdown.matchAll(WIKILINK_REGEX)) {
      const rawType = match[1];
      const rawId = match[2];
      const rawLabel = match[3];
      const parsedType = AnnotationTargetTypeSchema.safeParse(rawType);
      if (!parsedType.success || !rawId) {
        continue;
      }
      addLink({
        targetType: parsedType.data,
        targetId: rawId,
        ...(rawLabel && rawLabel.trim().length > 0 ? { label: rawLabel.trim() } : {}),
      });
    }
  }

  return result;
}

function compileChapterMarkdown(markdownSource: string): Record<string, unknown> {
  const compiled = markdownToProseMirrorDoc(markdownSource);
  return compiled.doc as unknown as Record<string, unknown>;
}

/**
 * Creates the `annotations` domain service for bookmarks, highlights, side-by-side
 * personal notes (`{#block-id}` + `TextQuoteSelector`), backlinks, and personal notebook chapters.
 */
export function createAnnotationsService(deps: CreateAnnotationsServiceDeps): AnnotationsService {
  const emitOutbox = deps.writeOutbox ?? writeOutboxEvent;

  async function requireOwnedAnnotation(
    userId: string,
    annotationId: string,
  ): Promise<AnnotationRow> {
    const existing = await deps.repo.findAnnotationById(deps.db, annotationId);
    if (!existing) {
      throw new NotFoundError('Annotation', annotationId);
    }
    if (existing.userId !== userId) {
      throw new ForbiddenError('You do not have access to this annotation');
    }
    return existing;
  }

  async function requireOwnedChapter(
    userId: string,
    courseId: string,
    chapterId: string,
  ): Promise<UserCourseChapterRow> {
    const existing = await deps.repo.findChapterById(deps.db, chapterId);
    if (!existing || existing.courseId !== courseId) {
      throw new NotFoundError('UserCourseChapter', chapterId);
    }
    if (existing.userId !== userId) {
      throw new ForbiddenError('You do not have access to this notebook chapter');
    }
    return existing;
  }

  return {
    async listAnnotations(userId, query) {
      const cursor = decodeCursor(query.cursor);
      const rows = await deps.repo.listAnnotations(deps.db, {
        userId,
        ...(query.targetType !== undefined ? { targetType: query.targetType } : {}),
        ...(query.targetId !== undefined ? { targetId: query.targetId } : {}),
        ...(query.kind !== undefined ? { kind: query.kind } : {}),
        cursor,
        limit: query.limit + 1,
      });

      const hasMore = rows.length > query.limit;
      const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
      const last = pageRows[pageRows.length - 1];

      return {
        items: pageRows.map(toAnnotationDto),
        nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
      };
    },

    async createAnnotation(userId, input) {
      const noteMarkdown = input.noteMarkdown ?? null;
      const outboundLinks = extractOutboundLinks(input.outboundLinks, noteMarkdown);
      const id = createId();

      const created = await deps.db.transaction(async (tx) => {
        const row = await deps.repo.createAnnotation(tx, {
          id,
          userId,
          kind: input.kind,
          targetType: input.targetType,
          targetId: input.targetId,
          blockId: input.blockId ?? null,
          selector: input.selector ?? null,
          noteMarkdown,
          outboundLinks,
        });

        await emitOutbox(tx, {
          eventType: 'annotation.created',
          aggregateId: row.id,
          payload: {
            annotationId: row.id,
            userId,
            kind: row.kind,
            targetType: row.targetType,
            targetId: row.targetId,
          },
        });

        return row;
      });

      return toAnnotationDto(created);
    },

    async updateAnnotation(userId, annotationId, patch) {
      const existing = await requireOwnedAnnotation(userId, annotationId);

      const nextNoteMarkdown =
        patch.noteMarkdown !== undefined ? patch.noteMarkdown : existing.noteMarkdown;
      const nextOutboundLinks =
        patch.outboundLinks !== undefined || patch.noteMarkdown !== undefined
          ? extractOutboundLinks(patch.outboundLinks ?? existing.outboundLinks, nextNoteMarkdown)
          : undefined;

      const updated = await deps.db.transaction(async (tx) => {
        const row = await deps.repo.updateAnnotation(tx, annotationId, {
          ...(patch.blockId !== undefined ? { blockId: patch.blockId } : {}),
          ...(patch.selector !== undefined ? { selector: patch.selector } : {}),
          ...(patch.noteMarkdown !== undefined ? { noteMarkdown: patch.noteMarkdown } : {}),
          ...(nextOutboundLinks !== undefined ? { outboundLinks: nextOutboundLinks } : {}),
        });
        if (!row) {
          throw new NotFoundError('Annotation', annotationId);
        }

        await emitOutbox(tx, {
          eventType: 'annotation.updated',
          aggregateId: row.id,
          payload: { annotationId: row.id, userId },
        });

        return row;
      });

      return toAnnotationDto(updated);
    },

    async deleteAnnotation(userId, annotationId) {
      await requireOwnedAnnotation(userId, annotationId);

      await deps.db.transaction(async (tx) => {
        const deleted = await deps.repo.softDeleteAnnotation(tx, annotationId);
        if (!deleted) {
          throw new NotFoundError('Annotation', annotationId);
        }

        await emitOutbox(tx, {
          eventType: 'annotation.deleted',
          aggregateId: annotationId,
          payload: { annotationId, userId },
        });
      });
    },

    async listBacklinks(userId, query) {
      const cursor = decodeCursor(query.cursor);
      const rows = await deps.repo.listBacklinks(deps.db, {
        userId,
        targetType: query.targetType,
        targetId: query.targetId,
        cursor,
        limit: query.limit + 1,
      });

      const hasMore = rows.length > query.limit;
      const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
      const last = pageRows[pageRows.length - 1];

      return {
        items: pageRows.map(toAnnotationDto),
        nextCursor: hasMore && last ? encodeCursor(last.createdAt, last.id) : null,
      };
    },

    async exportUserAnnotations(userId) {
      const rows = await deps.repo.listAllUserAnnotations(deps.db, userId);
      return rows.map(toAnnotationDto);
    },

    async listCourseChapters(userId, courseId) {
      const rows = await deps.repo.listChaptersByCourse(deps.db, userId, courseId);
      return rows.map(toChapterDto);
    },

    async createCourseChapter(userId, courseId, input) {
      const compiledDoc = compileChapterMarkdown(input.markdownSource);
      const id = createId();

      const created = await deps.db.transaction(async (tx) => {
        const duplicate = await deps.repo.findChapterBySlug(tx, userId, courseId, input.slug);
        if (duplicate) {
          throw new ConflictError(
            `Personal chapter with slug "${input.slug}" already exists in this course`,
          );
        }

        const row = await deps.repo.createChapter(tx, {
          id,
          userId,
          courseId,
          afterUnitId: input.afterUnitId ?? null,
          slug: input.slug,
          title: input.title,
          markdownSource: input.markdownSource,
          compiledDoc,
          position: input.position,
        });

        await emitOutbox(tx, {
          eventType: 'user_course_chapter.created',
          aggregateId: row.id,
          payload: { chapterId: row.id, userId, courseId },
        });

        return row;
      });

      return toChapterDto(created);
    },

    async updateCourseChapter(userId, courseId, chapterId, patch) {
      const existing = await requireOwnedChapter(userId, courseId, chapterId);

      const compiledDoc =
        patch.markdownSource !== undefined
          ? compileChapterMarkdown(patch.markdownSource)
          : undefined;

      const updated = await deps.db.transaction(async (tx) => {
        if (patch.slug !== undefined && patch.slug !== existing.slug) {
          const duplicate = await deps.repo.findChapterBySlug(tx, userId, courseId, patch.slug);
          if (duplicate && duplicate.id !== chapterId) {
            throw new ConflictError(
              `Personal chapter with slug "${patch.slug}" already exists in this course`,
            );
          }
        }

        const row = await deps.repo.updateChapter(tx, chapterId, {
          ...(patch.afterUnitId !== undefined ? { afterUnitId: patch.afterUnitId } : {}),
          ...(patch.slug !== undefined ? { slug: patch.slug } : {}),
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.markdownSource !== undefined ? { markdownSource: patch.markdownSource } : {}),
          ...(compiledDoc !== undefined ? { compiledDoc } : {}),
          ...(patch.position !== undefined ? { position: patch.position } : {}),
        });
        if (!row) {
          throw new NotFoundError('UserCourseChapter', chapterId);
        }

        await emitOutbox(tx, {
          eventType: 'user_course_chapter.updated',
          aggregateId: row.id,
          payload: { chapterId: row.id, userId, courseId },
        });

        return row;
      });

      return toChapterDto(updated);
    },

    async deleteCourseChapter(userId, courseId, chapterId) {
      await requireOwnedChapter(userId, courseId, chapterId);

      await deps.db.transaction(async (tx) => {
        const deleted = await deps.repo.softDeleteChapter(tx, chapterId);
        if (!deleted) {
          throw new NotFoundError('UserCourseChapter', chapterId);
        }

        await emitOutbox(tx, {
          eventType: 'user_course_chapter.deleted',
          aggregateId: chapterId,
          payload: { chapterId, userId, courseId },
        });
      });
    },

    async exportUserCourseChapters(userId) {
      const rows = await deps.repo.listAllUserChapters(deps.db, userId);
      return rows.map(toChapterDto);
    },
  };
}
