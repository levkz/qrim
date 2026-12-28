import { describe, expect, test } from 'bun:test';
import type { Database } from '../../db/client';
import { ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors';
import type { AnnotationsRepository, DbExecutor } from './repository';
import type { AnnotationRow, UserCourseChapterRow } from './schema';
import { createAnnotationsService } from './service';

function createFakeRepo(): {
  repo: AnnotationsRepository;
  annotationsMap: Map<string, AnnotationRow>;
  chaptersMap: Map<string, UserCourseChapterRow>;
} {
  const annotationsMap = new Map<string, AnnotationRow>();
  const chaptersMap = new Map<string, UserCourseChapterRow>();

  const repo: AnnotationsRepository = {
    async createAnnotation(_db, input) {
      const now = new Date();
      const row: AnnotationRow = {
        id: input.id,
        userId: input.userId,
        kind: input.kind,
        targetType: input.targetType,
        targetId: input.targetId,
        blockId: input.blockId ?? null,
        selector: input.selector ?? null,
        noteMarkdown: input.noteMarkdown ?? null,
        outboundLinks: input.outboundLinks ?? [],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      annotationsMap.set(row.id, row);
      return row;
    },

    async findAnnotationById(_db, id) {
      const row = annotationsMap.get(id);
      return row && !row.deletedAt ? row : null;
    },

    async listAnnotations(_db, filter) {
      const items = [...annotationsMap.values()].filter(
        (r) =>
          !r.deletedAt &&
          r.userId === filter.userId &&
          (filter.targetType === undefined || r.targetType === filter.targetType) &&
          (filter.targetId === undefined || r.targetId === filter.targetId) &&
          (filter.kind === undefined || r.kind === filter.kind),
      );
      return items.slice(0, filter.limit);
    },

    async listAllUserAnnotations(_db, userId) {
      return [...annotationsMap.values()].filter((r) => !r.deletedAt && r.userId === userId);
    },

    async listBacklinks(_db, filter) {
      return [...annotationsMap.values()]
        .filter(
          (r) =>
            !r.deletedAt &&
            r.userId === filter.userId &&
            r.outboundLinks.some(
              (l) => l.targetType === filter.targetType && l.targetId === filter.targetId,
            ),
        )
        .slice(0, filter.limit);
    },

    async updateAnnotation(_db, id, patch) {
      const existing = annotationsMap.get(id);
      if (!existing || existing.deletedAt) return null;
      const updated: AnnotationRow = {
        ...existing,
        blockId: patch.blockId !== undefined ? patch.blockId : existing.blockId,
        selector: patch.selector !== undefined ? patch.selector : existing.selector,
        noteMarkdown: patch.noteMarkdown !== undefined ? patch.noteMarkdown : existing.noteMarkdown,
        outboundLinks:
          patch.outboundLinks !== undefined ? patch.outboundLinks : existing.outboundLinks,
        updatedAt: new Date(),
      };
      annotationsMap.set(id, updated);
      return updated;
    },

    async softDeleteAnnotation(_db, id) {
      const existing = annotationsMap.get(id);
      if (!existing || existing.deletedAt) return false;
      annotationsMap.set(id, { ...existing, deletedAt: new Date() });
      return true;
    },

    async createChapter(_db, input) {
      const now = new Date();
      const row: UserCourseChapterRow = {
        id: input.id,
        userId: input.userId,
        courseId: input.courseId,
        afterUnitId: input.afterUnitId ?? null,
        slug: input.slug,
        title: input.title,
        markdownSource: input.markdownSource ?? '',
        compiledDoc: input.compiledDoc,
        position: input.position ?? 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      chaptersMap.set(row.id, row);
      return row;
    },

    async findChapterById(_db, id) {
      const row = chaptersMap.get(id);
      return row && !row.deletedAt ? row : null;
    },

    async findChapterBySlug(_db, userId, courseId, slug) {
      for (const row of chaptersMap.values()) {
        if (
          !row.deletedAt &&
          row.userId === userId &&
          row.courseId === courseId &&
          row.slug === slug
        ) {
          return row;
        }
      }
      return null;
    },

    async listChaptersByCourse(_db, userId, courseId) {
      return [...chaptersMap.values()]
        .filter((r) => !r.deletedAt && r.userId === userId && r.courseId === courseId)
        .sort((a, b) => a.position - b.position);
    },

    async listAllUserChapters(_db, userId) {
      return [...chaptersMap.values()].filter((r) => !r.deletedAt && r.userId === userId);
    },

    async updateChapter(_db, id, patch) {
      const existing = chaptersMap.get(id);
      if (!existing || existing.deletedAt) return null;
      const updated: UserCourseChapterRow = {
        ...existing,
        afterUnitId: patch.afterUnitId !== undefined ? patch.afterUnitId : existing.afterUnitId,
        slug: patch.slug ?? existing.slug,
        title: patch.title ?? existing.title,
        markdownSource: patch.markdownSource ?? existing.markdownSource,
        compiledDoc: patch.compiledDoc ?? existing.compiledDoc,
        position: patch.position ?? existing.position,
        updatedAt: new Date(),
      };
      chaptersMap.set(id, updated);
      return updated;
    },

    async softDeleteChapter(_db, id) {
      const existing = chaptersMap.get(id);
      if (!existing || existing.deletedAt) return false;
      chaptersMap.set(id, { ...existing, deletedAt: new Date() });
      return true;
    },
  };

  return { repo, annotationsMap, chaptersMap };
}

function createFakeDb(): Database {
  return {
    async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      return fn({} as DbExecutor);
    },
  } as unknown as Database;
}

describe('AnnotationsService', () => {
  test('extracts wikilinks into outboundLinks and supports backlinks', async () => {
    const { repo } = createFakeRepo();
    const outbox: string[] = [];
    const service = createAnnotationsService({
      db: createFakeDb(),
      repo,
      writeOutbox: async (_tx, event) => {
        outbox.push(event.eventType);
        return 'outbox-1';
      },
    });

    const created = await service.createAnnotation('user-1', {
      kind: 'note',
      targetType: 'lesson',
      targetId: 'lesson-1',
      blockId: 'rule-ger',
      selector: { exact: 'nous mangeons' },
      noteMarkdown: 'Compare with [[theory:present-tense|Present Tense]] and [[sense:manger-1]].',
    });

    expect(created.outboundLinks).toEqual([
      { targetType: 'theory', targetId: 'present-tense', label: 'Present Tense' },
      { targetType: 'sense', targetId: 'manger-1' },
    ]);
    expect(outbox).toEqual(['annotation.created']);

    const backlinks = await service.listBacklinks('user-1', {
      targetType: 'theory',
      targetId: 'present-tense',
      limit: 50,
    });
    expect(backlinks.items).toHaveLength(1);
    expect(backlinks.items[0]?.id).toBe(created.id);
  });

  test('enforces strict per-user ownership on update and delete', async () => {
    const { repo } = createFakeRepo();
    const service = createAnnotationsService({
      db: createFakeDb(),
      repo,
      writeOutbox: async () => 'outbox-1',
    });

    const created = await service.createAnnotation('user-1', {
      kind: 'bookmark',
      targetType: 'theory',
      targetId: 'present-tense',
    });

    await expect(
      service.updateAnnotation('user-2', created.id, { noteMarkdown: 'hijacked' }),
    ).rejects.toThrow(ForbiddenError);

    await expect(service.deleteAnnotation('user-2', created.id)).rejects.toThrow(ForbiddenError);

    await expect(
      service.updateAnnotation('user-1', '01950000-0000-7000-8000-000000000000', {
        noteMarkdown: 'missing',
      }),
    ).rejects.toThrow(NotFoundError);
  });

  test('compiles personal notebook chapter Markdown to ProseMirror JSON and rejects duplicate slugs', async () => {
    const { repo } = createFakeRepo();
    const service = createAnnotationsService({
      db: createFakeDb(),
      repo,
      writeOutbox: async () => 'outbox-1',
    });

    const courseId = '01950000-0000-7000-8000-000000000010';
    const chapter = await service.createCourseChapter('user-1', courseId, {
      slug: 'my-verb-cheat-sheet',
      title: 'My Verb Cheat Sheet',
      markdownSource: '# Cheat Sheet {#cheat-1}\n\nRemember **mangeons**!',
      position: 1,
    });

    expect(chapter.compiledDoc.type).toBe('doc');
    expect(Array.isArray(chapter.compiledDoc.content)).toBe(true);

    await expect(
      service.createCourseChapter('user-1', courseId, {
        slug: 'my-verb-cheat-sheet',
        title: 'Duplicate',
        markdownSource: '',
        position: 2,
      }),
    ).rejects.toThrow(ConflictError);
  });
});
