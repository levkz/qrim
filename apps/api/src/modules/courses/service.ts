import {
  type MarkdownDiagnostic,
  type ProseMirrorNodeJson,
  markdownToProseMirrorDoc,
  parseCourseManifest,
  parseQrimMarkdown,
} from '@qrim/markdown';
import {
  type CefrLevel,
  type CourseBundleUpload,
  type CourseExerciseSpec,
  type License,
  type ReviewLogEntry,
  type SkillTemplate,
  type SrsCard,
  createId,
  normalizeNfc,
} from '@qrim/shared';
import type { Database } from '../../db/client';
import { type OutboxEventInput, writeOutboxEvent } from '../../db/outbox';
import { ForbiddenError, NotFoundError, ValidationError } from '../../lib/errors';
import type { SrsService } from '../srs';
import type { CoursesRepository, Db } from './repository';
import type {
  CanDoCompetence,
  CompetenceStatus,
  CompiledCourseRevisionResponse,
  CourseCompetenceResponse,
  CourseDiagnostic,
  CourseExerciseDetail,
  CourseExerciseRow,
  CourseLessonDetail,
  CourseLessonRow,
  CourseListPage,
  CourseListQuery,
  CourseRevisionRow,
  CourseRow,
  CourseSummary,
  CourseTreeResponse,
  LessonCompetence,
  LessonProgressResponse,
  NewCourseCanDoRow,
  NewCourseExerciseRow,
  NewCourseLessonRow,
  NewCourseUnitRow,
  NewTheoryNodeRow,
  RecordLessonProgressInput,
  TheoryLinkPreview,
  TheoryLinkedExercise,
  TheoryNodeDetail,
  TheoryNodeRow,
} from './schema';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEMONSTRATED_STABILITY_DAYS = 3;
const DEMONSTRATED_RATIO_THRESHOLD = 0.8;

export interface CoursesService {
  compileBundle(
    input: CourseBundleUpload,
    authorUserId: string | null,
  ): Promise<CompiledCourseRevisionResponse>;
  listCourses(query: CourseListQuery): Promise<CourseListPage>;
  getCourseTree(slugOrId: string): Promise<CourseTreeResponse>;
  getLessonDetail(slugOrId: string, lessonSlug: string): Promise<CourseLessonDetail>;
  getTheoryDetail(slugOrId: string, theorySlug: string): Promise<TheoryNodeDetail>;
  recordLessonProgress(
    userId: string,
    slugOrId: string,
    lessonSlug: string,
    input: RecordLessonProgressInput,
  ): Promise<LessonProgressResponse>;
  getCourseCompetence(userId: string, slugOrId: string): Promise<CourseCompetenceResponse>;
}

export type CreateCoursesServiceDeps = {
  db: Database;
  repo: CoursesRepository;
  srsService: SrsService;
  writeOutbox?: (tx: Db, event: OutboxEventInput) => Promise<string>;
  now?: () => Date;
};

function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function normalizeBundlePath(rawPath: string): string | null {
  let normalized = normalizeNfc(rawPath).trim().replaceAll('\\', '/');
  while (normalized.startsWith('./')) {
    normalized = normalized.slice(2);
  }
  if (normalized.length === 0 || normalized.startsWith('/')) {
    return null;
  }
  const segments = normalized.split('/');
  if (segments.some((seg) => seg.length === 0 || seg === '.' || seg === '..')) {
    return null;
  }
  return segments.join('/');
}

function toSlugSegment(raw: string): string {
  return normalizeNfc(raw)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function deriveLessonSlug(filePath: string): string {
  let stripped = filePath;
  if (stripped.startsWith('units/')) {
    stripped = stripped.slice('units/'.length);
  } else if (stripped.startsWith('lessons/')) {
    stripped = stripped.slice('lessons/'.length);
  }
  if (stripped.toLowerCase().endsWith('.md')) {
    stripped = stripped.slice(0, -3);
  }
  return toSlugSegment(stripped);
}

function deriveTheorySlug(filePath: string): string {
  let stripped = filePath;
  if (stripped.startsWith('theory/')) {
    stripped = stripped.slice('theory/'.length);
  }
  if (stripped.toLowerCase().endsWith('.md')) {
    stripped = stripped.slice(0, -3);
  }
  return toSlugSegment(stripped);
}

function humanizeSlug(slug: string): string {
  const words = slug.split('-').filter((w) => w.length > 0);
  if (words.length === 0) {
    return slug;
  }
  return words.map((w) => `${w.charAt(0).toUpperCase()}${w.slice(1)}`).join(' ');
}

function collectNodePlainText(node: ProseMirrorNodeJson): string {
  if (typeof node.text === 'string') {
    return node.text;
  }
  if (!node.content) {
    return '';
  }
  const parts: string[] = [];
  for (const child of node.content) {
    const text = collectNodePlainText(child);
    if (text.length > 0) {
      parts.push(text);
    }
  }
  return parts.join('');
}

function extractDocTitle(doc: ProseMirrorNodeJson, fallbackSlug: string): string {
  const content = doc.content ?? [];
  let firstHeading: string | null = null;
  for (const node of content) {
    if (node.type !== 'heading') {
      continue;
    }
    const text = collectNodePlainText(node).trim();
    if (text.length === 0) {
      continue;
    }
    if (node.attrs?.level === 1) {
      return text;
    }
    if (firstHeading === null) {
      firstHeading = text;
    }
  }
  return firstHeading ?? humanizeSlug(fallbackSlug);
}

function mapMarkdownDiagnostic(diagnostic: MarkdownDiagnostic, file?: string): CourseDiagnostic {
  return {
    code: diagnostic.code,
    message: diagnostic.message,
    severity: diagnostic.severity,
    ...(file !== undefined ? { file } : {}),
    ...(diagnostic.line !== undefined ? { line: diagnostic.line } : {}),
    ...(diagnostic.column !== undefined ? { column: diagnostic.column } : {}),
    ...(diagnostic.path !== undefined ? { path: diagnostic.path } : {}),
    ...(diagnostic.blockId !== undefined ? { blockId: diagnostic.blockId } : {}),
  };
}

function computeContentHash(manifestYaml: string, files: ReadonlyMap<string, string>): string {
  const hasher = new Bun.CryptoHasher('sha256');
  hasher.update('qrim.yaml\0');
  hasher.update(manifestYaml);
  hasher.update('\0');
  const sortedPaths = Array.from(files.keys()).sort((a, b) => a.localeCompare(b));
  for (const path of sortedPaths) {
    const content = files.get(path) ?? '';
    hasher.update(path);
    hasher.update('\0');
    hasher.update(content);
    hasher.update('\0');
  }
  return hasher.digest('hex');
}

function toCompiledDocRecord(doc: ProseMirrorNodeJson): Record<string, unknown> {
  return {
    type: doc.type,
    ...(doc.attrs !== undefined ? { attrs: doc.attrs } : {}),
    ...(doc.content !== undefined ? { content: doc.content } : {}),
    ...(doc.marks !== undefined ? { marks: doc.marks } : {}),
    ...(doc.text !== undefined ? { text: doc.text } : {}),
  };
}

function toCourseSummary(row: CourseRow): CourseSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    sourceLanguage: row.sourceLanguage,
    targetLanguage: row.targetLanguage,
    cefrLevels: row.cefrLevels as CefrLevel[],
    license: row.license as License,
    activeRevisionId: row.activeRevisionId,
    authorUserId: row.authorUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toRevisionSummary(row: CourseRevisionRow) {
  return {
    id: row.id,
    courseId: row.courseId,
    version: row.version,
    contentHash: row.contentHash,
    lexiconRevision: row.lexiconRevision,
    createdAt: row.createdAt.toISOString(),
  };
}

function toTheoryPreview(row: TheoryNodeRow): TheoryLinkPreview {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    filePath: row.filePath,
  };
}

function resolveTheorySlugFromRef(
  rawRef: string,
  lookup: ReadonlyMap<string, string>,
): string | null {
  const trimmed = normalizeNfc(rawRef).trim();
  if (trimmed.length === 0) {
    return null;
  }
  const withoutFragment = trimmed.split('#')[0] ?? trimmed;
  const normalized = normalizeBundlePath(withoutFragment);
  if (normalized === null) {
    return null;
  }
  return (
    lookup.get(normalized) ??
    lookup.get(`${normalized}.md`) ??
    lookup.get(deriveTheorySlug(normalized)) ??
    null
  );
}

function defaultSkillForExercise(spec: CourseExerciseSpec): SkillTemplate {
  if (spec.skill !== undefined) {
    return spec.skill;
  }
  switch (spec.type) {
    case 'cloze':
      return 'cloze';
    case 'typed':
      return 'productive_typed';
    case 'multiple_choice':
    case 'word_bank':
      return 'receptive_recall';
  }
}

function isCardDemonstrated(
  card: SrsCard,
  logsByCardId: ReadonlyMap<string, readonly ReviewLogEntry[]>,
): boolean {
  if (card.state === 'review' && card.stability >= DEMONSTRATED_STABILITY_DAYS) {
    return true;
  }
  const logs = logsByCardId.get(card.id);
  if (!logs) {
    return false;
  }
  return logs.some(
    (log) => log.reviewType === 'scheduled' && log.rating >= 3 && log.scheduledIntervalDays >= 1,
  );
}

function findLinkedSrsCards(
  exercise: CourseExerciseRow,
  cardsByTargetId: ReadonlyMap<string, readonly SrsCard[]>,
  cardsBySenseId: ReadonlyMap<string, readonly SrsCard[]>,
): SrsCard[] {
  const matched = new Map<string, SrsCard>();
  const direct = cardsByTargetId.get(exercise.id);
  if (direct) {
    for (const card of direct) {
      matched.set(card.id, card);
    }
  }
  if (exercise.senseRef !== null && isUuid(exercise.senseRef)) {
    const byTarget = cardsByTargetId.get(exercise.senseRef);
    if (byTarget) {
      for (const card of byTarget) {
        matched.set(card.id, card);
      }
    }
    const bySense = cardsBySenseId.get(exercise.senseRef);
    if (bySense) {
      for (const card of bySense) {
        matched.set(card.id, card);
      }
    }
  }
  return Array.from(matched.values());
}

function buildSrsIndexes(cards: readonly SrsCard[], logs: readonly ReviewLogEntry[]) {
  const cardsByTargetId = new Map<string, SrsCard[]>();
  const cardsBySenseId = new Map<string, SrsCard[]>();
  for (const card of cards) {
    const byTarget = cardsByTargetId.get(card.targetItemId);
    if (byTarget) {
      byTarget.push(card);
    } else {
      cardsByTargetId.set(card.targetItemId, [card]);
    }
    if (card.senseId !== null) {
      const bySense = cardsBySenseId.get(card.senseId);
      if (bySense) {
        bySense.push(card);
      } else {
        cardsBySenseId.set(card.senseId, [card]);
      }
    }
  }

  const logsByCardId = new Map<string, ReviewLogEntry[]>();
  for (const log of logs) {
    const bucket = logsByCardId.get(log.cardId);
    if (bucket) {
      bucket.push(log);
    } else {
      logsByCardId.set(log.cardId, [log]);
    }
  }

  return { cardsByTargetId, cardsBySenseId, logsByCardId };
}

function computeCompetenceStatus(args: {
  hasContent: boolean;
  allWalkthroughsDone: boolean;
  anyWalkthroughDone: boolean;
  attemptedExerciseCount: number;
  totalExerciseCount: number;
  demonstratedSrsCount: number;
  totalSrsCount: number;
}): CompetenceStatus {
  const allExercisesAttempted = args.attemptedExerciseCount >= args.totalExerciseCount;
  const covered = args.hasContent && args.allWalkthroughsDone && allExercisesAttempted;
  if (
    covered &&
    args.totalSrsCount > 0 &&
    args.demonstratedSrsCount / args.totalSrsCount >= DEMONSTRATED_RATIO_THRESHOLD
  ) {
    return 'demonstrated';
  }
  if (covered) {
    return 'covered';
  }
  if (args.anyWalkthroughDone || args.attemptedExerciseCount > 0) {
    return 'in_progress';
  }
  return 'not_started';
}

function emptyCompetenceCounts(): Record<CompetenceStatus, number> {
  return {
    not_started: 0,
    in_progress: 0,
    covered: 0,
    demonstrated: 0,
  };
}

/**
 * Creates the `courses` domain service handling bundle compilation, read projections,
 * bidirectional `theory <-> exercise` navigation, lesson progress, and CEFR competence.
 */
export function createCoursesService(deps: CreateCoursesServiceDeps): CoursesService {
  const emitOutbox = deps.writeOutbox ?? writeOutboxEvent;
  const nowFn = deps.now ?? (() => new Date());

  async function resolveCourseAndRevision(slugOrId: string): Promise<{
    course: CourseRow;
    revision: CourseRevisionRow;
  }> {
    const course = isUuid(slugOrId)
      ? await deps.repo.findCourseById(deps.db, slugOrId)
      : await deps.repo.findCourseBySlug(deps.db, slugOrId);
    if (!course) {
      throw new NotFoundError('Course', slugOrId);
    }
    if (course.activeRevisionId === null) {
      throw new NotFoundError('CourseRevision', course.id);
    }
    const revision = await deps.repo.findRevisionById(deps.db, course.activeRevisionId);
    if (!revision) {
      throw new NotFoundError('CourseRevision', course.activeRevisionId);
    }
    return { course, revision };
  }

  return {
    async compileBundle(input, authorUserId) {
      const diagnostics: CourseDiagnostic[] = [];
      const manifestResult = parseCourseManifest(input.manifestYaml);
      diagnostics.push(
        ...manifestResult.diagnostics.map((d) => mapMarkdownDiagnostic(d, 'qrim.yaml')),
      );

      // Normalize file map keys and reject unsafe paths.
      const normalizedFiles = new Map<string, string>();
      for (const [rawPath, content] of Object.entries(input.files)) {
        const normalizedPath = normalizeBundlePath(rawPath);
        if (normalizedPath === null) {
          diagnostics.push({
            code: 'invalid_file_path',
            severity: 'error',
            file: rawPath,
            message: `Invalid bundle file path "${rawPath}". Paths must be relative without ".." segments.`,
          });
          continue;
        }
        if (normalizedFiles.has(normalizedPath)) {
          diagnostics.push({
            code: 'duplicate_file_path',
            severity: 'error',
            file: normalizedPath,
            message: `Duplicate normalized file path "${normalizedPath}" in bundle.`,
          });
          continue;
        }
        normalizedFiles.set(normalizedPath, content);
      }

      if (!manifestResult.ok) {
        throw new ValidationError('Course bundle compilation failed', {
          diagnostics: diagnostics.filter((d) => d.severity === 'error'),
        });
      }

      const manifest = manifestResult.manifest;
      const canDoKeySet = new Set(manifest.canDos.map((c) => c.id));

      // Discover theory files from `theory/**/*.md` and any unit.theoryRefs paths present in files.
      const theoryFileSet = new Set<string>();
      for (const path of normalizedFiles.keys()) {
        if (path.startsWith('theory/') && path.toLowerCase().endsWith('.md')) {
          theoryFileSet.add(path);
        }
      }
      for (const unit of manifest.units) {
        for (const rawRef of unit.theoryRefs) {
          const normalizedRef = normalizeBundlePath(rawRef.split('#')[0] ?? rawRef);
          if (normalizedRef === null) {
            continue;
          }
          if (normalizedFiles.has(normalizedRef)) {
            theoryFileSet.add(normalizedRef);
          } else if (normalizedFiles.has(`${normalizedRef}.md`)) {
            theoryFileSet.add(`${normalizedRef}.md`);
          }
        }
      }

      // Build canonical slug map and multi-form lookup (`theory/x.md`, `theory/x`, `x`).
      const theoryFilesSorted = Array.from(theoryFileSet).sort((a, b) => a.localeCompare(b));
      const theoryLookup = new Map<string, string>();
      const theorySlugToFile = new Map<string, string>();
      const theoryDrafts: Array<{
        slug: string;
        filePath: string;
        markdownSource: string;
        title: string;
        compiledDoc: ProseMirrorNodeJson;
        blockIds: ReturnType<typeof markdownToProseMirrorDoc>['blocks'];
        inlineTheoryRefs: Array<{ ref: string; label: string }>;
      }> = [];

      for (const filePath of theoryFilesSorted) {
        const slug = deriveTheorySlug(filePath);
        if (slug.length === 0) {
          diagnostics.push({
            code: 'invalid_theory_path',
            severity: 'error',
            file: filePath,
            message: `Could not derive a valid slug for theory file "${filePath}".`,
          });
          continue;
        }
        const existingPath = theorySlugToFile.get(slug);
        if (existingPath !== undefined) {
          diagnostics.push({
            code: 'duplicate_theory_slug',
            severity: 'error',
            file: filePath,
            message: `Theory file "${filePath}" collides on slug "${slug}" with "${existingPath}".`,
          });
          continue;
        }
        theorySlugToFile.set(slug, filePath);
        theoryLookup.set(filePath, slug);
        const withoutExt = filePath.toLowerCase().endsWith('.md')
          ? filePath.slice(0, -3)
          : filePath;
        theoryLookup.set(withoutExt, slug);
        theoryLookup.set(slug, slug);
      }

      // Validate manifest unit.theoryRefs resolve to known theory files.
      for (const unit of manifest.units) {
        for (const ref of unit.theoryRefs) {
          if (resolveTheorySlugFromRef(ref, theoryLookup) === null) {
            diagnostics.push({
              code: 'broken_theory_ref',
              severity: 'error',
              file: 'qrim.yaml',
              path: `units.${unit.slug}.theoryRefs`,
              ref,
              message: `Unit "${unit.slug}" references missing theory node "${ref}".`,
            });
          }
        }
      }

      // Compile theory markdown files.
      for (const filePath of theoryFilesSorted) {
        const slug = theoryLookup.get(filePath);
        if (!slug) {
          continue;
        }
        // Check slug matches this exact path (in case of collision).
        const canonicalPath = theorySlugToFile.get(slug);
        if (canonicalPath !== filePath) {
          continue;
        }
        const source = normalizedFiles.get(filePath) ?? '';
        const parsed = parseQrimMarkdown(source);
        const compiled = markdownToProseMirrorDoc(source);
        diagnostics.push(...compiled.diagnostics.map((d) => mapMarkdownDiagnostic(d, filePath)));

        const inlineTheoryRefs = parsed.theoryRefs.map((ref) => ({
          ref: ref.attributes.ref ?? '',
          label: ref.label,
        }));
        for (const theoryRef of inlineTheoryRefs) {
          if (theoryRef.ref.length === 0) {
            diagnostics.push({
              code: 'broken_theory_ref',
              severity: 'error',
              file: filePath,
              message: `Theory directive ":theory[${theoryRef.label}]" is missing a ref attribute.`,
            });
          } else if (resolveTheorySlugFromRef(theoryRef.ref, theoryLookup) === null) {
            diagnostics.push({
              code: 'broken_theory_ref',
              severity: 'error',
              file: filePath,
              ref: theoryRef.ref,
              message: `Theory directive ":theory[${theoryRef.label}]" references missing theory node "${theoryRef.ref}".`,
            });
          }
        }

        theoryDrafts.push({
          slug,
          filePath,
          markdownSource: source,
          title: extractDocTitle(compiled.doc, slug),
          compiledDoc: compiled.doc,
          blockIds: compiled.blocks,
          inlineTheoryRefs,
        });
      }

      // Compile units, lessons, and inline exercises.
      const seenLessonSlugs = new Map<string, string>();
      const seenExerciseIds = new Map<string, string>();
      const unitDrafts: Array<{
        slug: string;
        title: string;
        description: string;
        canDoIds: string[];
        position: number;
        lessons: Array<{
          slug: string;
          filePath: string;
          title: string;
          position: number;
          markdownSource: string;
          compiledDoc: ProseMirrorNodeJson;
          blockIds: ReturnType<typeof markdownToProseMirrorDoc>['blocks'];
          theoryRefs: string[];
          exercises: Array<{
            exerciseKey: string;
            theorySlug: string | null;
            canDoKey: string | null;
            senseRef: string | null;
            spec: CourseExerciseSpec;
            position: number;
          }>;
        }>;
      }> = [];

      let globalLessonPos = 0;
      for (let uIdx = 0; uIdx < manifest.units.length; uIdx++) {
        const unit = manifest.units[uIdx];
        if (!unit) {
          continue;
        }
        const unitLessons: (typeof unitDrafts)[number]['lessons'] = [];

        for (const rawLessonPath of unit.lessons) {
          const normalizedLessonPath = normalizeBundlePath(rawLessonPath);
          if (normalizedLessonPath === null) {
            diagnostics.push({
              code: 'invalid_lesson_path',
              severity: 'error',
              file: 'qrim.yaml',
              path: `units.${unit.slug}.lessons`,
              ref: rawLessonPath,
              message: `Invalid lesson file path "${rawLessonPath}" in unit "${unit.slug}".`,
            });
            continue;
          }

          const resolvedPath = normalizedFiles.has(normalizedLessonPath)
            ? normalizedLessonPath
            : normalizedFiles.has(`${normalizedLessonPath}.md`)
              ? `${normalizedLessonPath}.md`
              : null;

          if (resolvedPath === null) {
            diagnostics.push({
              code: 'missing_lesson_file',
              severity: 'error',
              file: 'qrim.yaml',
              path: `units.${unit.slug}.lessons`,
              ref: rawLessonPath,
              message: `Unit "${unit.slug}" references missing lesson file "${rawLessonPath}".`,
            });
            continue;
          }

          const lessonSlug = deriveLessonSlug(resolvedPath);
          if (lessonSlug.length === 0) {
            diagnostics.push({
              code: 'invalid_lesson_path',
              severity: 'error',
              file: resolvedPath,
              message: `Could not derive a valid slug for lesson file "${resolvedPath}".`,
            });
            continue;
          }
          const existingLessonPath = seenLessonSlugs.get(lessonSlug);
          if (existingLessonPath !== undefined) {
            diagnostics.push({
              code: 'duplicate_lesson_slug',
              severity: 'error',
              file: resolvedPath,
              message: `Lesson file "${resolvedPath}" collides on slug "${lessonSlug}" with "${existingLessonPath}".`,
            });
            continue;
          }
          seenLessonSlugs.set(lessonSlug, resolvedPath);

          const source = normalizedFiles.get(resolvedPath) ?? '';
          const parsed = parseQrimMarkdown(source);
          const compiled = markdownToProseMirrorDoc(source);
          diagnostics.push(
            ...compiled.diagnostics.map((d) => mapMarkdownDiagnostic(d, resolvedPath)),
          );

          const resolvedLessonTheoryRefs = new Set<string>();
          for (const theoryRef of parsed.theoryRefs) {
            const refValue = theoryRef.attributes.ref ?? '';
            if (refValue.length === 0) {
              diagnostics.push({
                code: 'broken_theory_ref',
                severity: 'error',
                file: resolvedPath,
                message: `Theory directive ":theory[${theoryRef.label}]" is missing a ref attribute.`,
              });
              continue;
            }
            const resolvedSlug = resolveTheorySlugFromRef(refValue, theoryLookup);
            if (resolvedSlug === null) {
              diagnostics.push({
                code: 'broken_theory_ref',
                severity: 'error',
                file: resolvedPath,
                ref: refValue,
                message: `Theory directive ":theory[${theoryRef.label}]" references missing theory node "${refValue}".`,
              });
            } else {
              resolvedLessonTheoryRefs.add(resolvedSlug);
            }
          }

          const lessonExercises: (typeof unitLessons)[number]['exercises'] = [];
          for (let exIdx = 0; exIdx < compiled.exercises.length; exIdx++) {
            const spec = compiled.exercises[exIdx];
            if (!spec) {
              continue;
            }
            const prevExerciseFile = seenExerciseIds.get(spec.id);
            if (prevExerciseFile !== undefined) {
              diagnostics.push({
                code: 'duplicate_exercise_id',
                severity: 'error',
                file: resolvedPath,
                blockId: spec.id,
                message: `Duplicate exercise id "${spec.id}" (already defined in "${prevExerciseFile}").`,
              });
              continue;
            }
            seenExerciseIds.set(spec.id, resolvedPath);

            let resolvedTheorySlug: string | null = null;
            if (spec.theoryRef !== undefined) {
              resolvedTheorySlug = resolveTheorySlugFromRef(spec.theoryRef, theoryLookup);
              if (resolvedTheorySlug === null) {
                diagnostics.push({
                  code: 'broken_exercise_theory_ref',
                  severity: 'error',
                  file: resolvedPath,
                  blockId: spec.id,
                  ref: spec.theoryRef,
                  message: `Exercise "${spec.id}" references missing theory node "${spec.theoryRef}".`,
                });
              } else {
                resolvedLessonTheoryRefs.add(resolvedTheorySlug);
              }
            }

            let resolvedCanDoKey: string | null = null;
            if (spec.canDoId !== undefined) {
              if (!canDoKeySet.has(spec.canDoId)) {
                diagnostics.push({
                  code: 'broken_exercise_cando_ref',
                  severity: 'error',
                  file: resolvedPath,
                  blockId: spec.id,
                  ref: spec.canDoId,
                  message: `Exercise "${spec.id}" references unknown can-do id "${spec.canDoId}".`,
                });
              } else {
                resolvedCanDoKey = spec.canDoId;
              }
            }

            lessonExercises.push({
              exerciseKey: spec.id,
              theorySlug: resolvedTheorySlug,
              canDoKey: resolvedCanDoKey,
              senseRef: spec.senseRef ?? null,
              spec,
              position: exIdx,
            });
          }

          unitLessons.push({
            slug: lessonSlug,
            filePath: resolvedPath,
            title: extractDocTitle(compiled.doc, lessonSlug),
            position: globalLessonPos++,
            markdownSource: source,
            compiledDoc: compiled.doc,
            blockIds: compiled.blocks,
            theoryRefs: Array.from(resolvedLessonTheoryRefs).sort((a, b) => a.localeCompare(b)),
            exercises: lessonExercises,
          });
        }

        unitDrafts.push({
          slug: unit.slug,
          title: unit.title,
          description: unit.description ?? '',
          canDoIds: [...unit.canDoIds],
          position: unit.position ?? uIdx,
          lessons: unitLessons,
        });
      }

      const errorDiagnostics = diagnostics.filter((d) => d.severity === 'error');
      const warningDiagnostics = diagnostics.filter((d) => d.severity === 'warning');
      if (errorDiagnostics.length > 0) {
        throw new ValidationError('Course bundle compilation failed', {
          diagnostics: errorDiagnostics,
        });
      }

      const contentHash = computeContentHash(input.manifestYaml, normalizedFiles);
      const now = nowFn();

      return deps.db.transaction(async (tx) => {
        const existingCourse = await deps.repo.findCourseBySlug(tx, manifest.slug);
        if (
          existingCourse &&
          existingCourse.authorUserId !== null &&
          existingCourse.authorUserId !== authorUserId
        ) {
          throw new ForbiddenError('Only the course author can publish a new revision');
        }

        const course = existingCourse
          ? ((await deps.repo.updateCourse(tx, existingCourse.id, {
              title: manifest.title,
              description: manifest.description,
              sourceLanguage: manifest.sourceLanguage,
              targetLanguage: manifest.targetLanguage,
              cefrLevels: [...manifest.cefrLevels],
              license: manifest.license,
              updatedAt: now,
            })) ?? existingCourse)
          : await deps.repo.createCourse(tx, {
              id: createId(),
              slug: manifest.slug,
              title: manifest.title,
              description: manifest.description,
              sourceLanguage: manifest.sourceLanguage,
              targetLanguage: manifest.targetLanguage,
              cefrLevels: [...manifest.cefrLevels],
              license: manifest.license,
              activeRevisionId: null,
              authorUserId,
              createdAt: now,
              updatedAt: now,
            });

        const revision = await deps.repo.createRevision(tx, {
          id: createId(),
          courseId: course.id,
          version: manifest.version,
          contentHash,
          manifest,
          lexiconRevision: manifest.lexiconRevision,
          createdByUserId: authorUserId,
          createdAt: now,
        });

        const canDoRowsToInsert: NewCourseCanDoRow[] = manifest.canDos.map((canDo, idx) => ({
          id: createId(),
          revisionId: revision.id,
          canDoKey: canDo.id,
          cefr: canDo.cefr,
          statement: canDo.statement,
          position: idx,
        }));
        const insertedCanDos = await deps.repo.insertCanDos(tx, canDoRowsToInsert);
        const canDoIdByKey = new Map(insertedCanDos.map((row) => [row.canDoKey, row.id]));

        const unitRowsToInsert: NewCourseUnitRow[] = unitDrafts.map((unit) => ({
          id: createId(),
          revisionId: revision.id,
          slug: unit.slug,
          title: unit.title,
          description: unit.description,
          canDoIds: unit.canDoIds,
          position: unit.position,
        }));
        const insertedUnits = await deps.repo.insertUnits(tx, unitRowsToInsert);
        const unitIdBySlug = new Map(insertedUnits.map((row) => [row.slug, row.id]));

        const theoryRowsToInsert: NewTheoryNodeRow[] = theoryDrafts.map((theory) => ({
          id: createId(),
          revisionId: revision.id,
          slug: theory.slug,
          filePath: theory.filePath,
          title: theory.title,
          markdownSource: theory.markdownSource,
          compiledDoc: theory.compiledDoc,
          blockIds: [...theory.blockIds],
          createdAt: now,
        }));
        const insertedTheoryNodes = await deps.repo.insertTheoryNodes(tx, theoryRowsToInsert);
        const theoryIdBySlug = new Map(insertedTheoryNodes.map((row) => [row.slug, row.id]));

        const lessonRowsToInsert: NewCourseLessonRow[] = [];
        const exercisesToInsert: NewCourseExerciseRow[] = [];
        for (const unit of unitDrafts) {
          const unitId = unitIdBySlug.get(unit.slug);
          if (!unitId) {
            throw new Error(`Missing inserted unit id for slug "${unit.slug}"`);
          }
          for (const lesson of unit.lessons) {
            const lessonId = createId();
            lessonRowsToInsert.push({
              id: lessonId,
              revisionId: revision.id,
              unitId,
              slug: lesson.slug,
              filePath: lesson.filePath,
              title: lesson.title,
              position: lesson.position,
              markdownSource: lesson.markdownSource,
              compiledDoc: lesson.compiledDoc,
              blockIds: [...lesson.blockIds],
              theoryRefs: lesson.theoryRefs,
              createdAt: now,
            });
            for (const ex of lesson.exercises) {
              exercisesToInsert.push({
                id: createId(),
                revisionId: revision.id,
                lessonId,
                exerciseKey: ex.exerciseKey,
                theoryNodeId:
                  ex.theorySlug !== null ? (theoryIdBySlug.get(ex.theorySlug) ?? null) : null,
                canDoId: ex.canDoKey !== null ? (canDoIdByKey.get(ex.canDoKey) ?? null) : null,
                senseRef: ex.senseRef,
                spec: ex.spec,
                position: ex.position,
              });
            }
          }
        }

        const insertedLessons = await deps.repo.insertLessons(tx, lessonRowsToInsert);
        const insertedExercises = await deps.repo.insertExercises(tx, exercisesToInsert);

        const updatedCourse =
          (await deps.repo.updateCourse(tx, course.id, {
            activeRevisionId: revision.id,
            updatedAt: now,
          })) ?? course;

        const counts = {
          canDos: insertedCanDos.length,
          units: insertedUnits.length,
          lessons: insertedLessons.length,
          theoryNodes: insertedTheoryNodes.length,
          exercises: insertedExercises.length,
        };

        await emitOutbox(tx, {
          eventType: 'course.compiled',
          aggregateId: revision.id,
          payload: {
            courseId: updatedCourse.id,
            courseSlug: updatedCourse.slug,
            revisionId: revision.id,
            version: revision.version,
            contentHash: revision.contentHash,
            lexiconRevision: revision.lexiconRevision,
            counts,
            ...(authorUserId !== null ? { userId: authorUserId } : {}),
          },
        });

        return {
          course: toCourseSummary(updatedCourse),
          revision: {
            ...toRevisionSummary(revision),
            manifest: revision.manifest,
          },
          counts,
          warnings: warningDiagnostics,
        };
      });
    },

    async listCourses(query) {
      const rows = await deps.repo.listCourses(deps.db, {
        targetLanguage: query.targetLanguage,
        cursor: query.cursor,
        limit: query.limit,
      });
      const hasMore = rows.length > query.limit;
      const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
      const last = pageRows[pageRows.length - 1];
      return {
        items: pageRows.map(toCourseSummary),
        nextCursor: hasMore && last ? last.id : null,
      };
    },

    async getCourseTree(slugOrId) {
      const { course, revision } = await resolveCourseAndRevision(slugOrId);
      const [canDos, units, lessons, theories, exercises] = await Promise.all([
        deps.repo.listCanDosByRevision(deps.db, revision.id),
        deps.repo.listUnitsByRevision(deps.db, revision.id),
        deps.repo.listLessonsByRevision(deps.db, revision.id),
        deps.repo.listTheoryNodesByRevision(deps.db, revision.id),
        deps.repo.listExercisesByRevision(deps.db, revision.id),
      ]);

      const exerciseCountByLesson = new Map<string, number>();
      const exerciseCountByTheory = new Map<string, number>();
      for (const ex of exercises) {
        exerciseCountByLesson.set(ex.lessonId, (exerciseCountByLesson.get(ex.lessonId) ?? 0) + 1);
        if (ex.theoryNodeId !== null) {
          exerciseCountByTheory.set(
            ex.theoryNodeId,
            (exerciseCountByTheory.get(ex.theoryNodeId) ?? 0) + 1,
          );
        }
      }

      const lessonsByUnit = new Map<string, CourseLessonRow[]>();
      for (const lesson of lessons) {
        const bucket = lessonsByUnit.get(lesson.unitId);
        if (bucket) {
          bucket.push(lesson);
        } else {
          lessonsByUnit.set(lesson.unitId, [lesson]);
        }
      }

      return {
        course: toCourseSummary(course),
        revision: toRevisionSummary(revision),
        canDos: canDos.map((c) => ({
          id: c.id,
          canDoKey: c.canDoKey,
          cefr: c.cefr as CefrLevel,
          statement: c.statement,
          position: c.position,
        })),
        units: units.map((unit) => ({
          id: unit.id,
          slug: unit.slug,
          title: unit.title,
          description: unit.description,
          canDoIds: unit.canDoIds,
          position: unit.position,
          lessons: (lessonsByUnit.get(unit.id) ?? []).map((lesson) => ({
            id: lesson.id,
            slug: lesson.slug,
            title: lesson.title,
            filePath: lesson.filePath,
            position: lesson.position,
            theoryRefs: lesson.theoryRefs,
            exerciseCount: exerciseCountByLesson.get(lesson.id) ?? 0,
            blockCount: lesson.blockIds.length,
          })),
        })),
        theoryNodes: theories.map((t) => ({
          id: t.id,
          slug: t.slug,
          title: t.title,
          filePath: t.filePath,
          blockCount: t.blockIds.length,
          exerciseCount: exerciseCountByTheory.get(t.id) ?? 0,
        })),
      };
    },

    async getLessonDetail(slugOrId, lessonSlug) {
      const { course, revision } = await resolveCourseAndRevision(slugOrId);
      const lesson = await deps.repo.findLessonBySlug(deps.db, revision.id, lessonSlug);
      if (!lesson) {
        throw new NotFoundError('Lesson', lessonSlug);
      }
      const [units, canDos, theories, exercises] = await Promise.all([
        deps.repo.listUnitsByRevision(deps.db, revision.id),
        deps.repo.listCanDosByRevision(deps.db, revision.id),
        deps.repo.listTheoryNodesByRevision(deps.db, revision.id),
        deps.repo.listExercisesByLesson(deps.db, lesson.id),
      ]);

      const unit = units.find((u) => u.id === lesson.unitId);
      if (!unit) {
        throw new NotFoundError('CourseUnit', lesson.unitId);
      }

      const theoryById = new Map(theories.map((t) => [t.id, t]));
      const theoryBySlug = new Map(theories.map((t) => [t.slug, t]));
      const canDoKeyById = new Map(canDos.map((c) => [c.id, c.canDoKey]));

      const linkedTheoryPreviews = new Map<string, TheoryLinkPreview>();
      for (const slug of lesson.theoryRefs) {
        const node = theoryBySlug.get(slug);
        if (node) {
          linkedTheoryPreviews.set(node.id, toTheoryPreview(node));
        }
      }

      const enrichedExercises: CourseExerciseDetail[] = exercises.map((ex) => {
        const theoryNode =
          ex.theoryNodeId !== null ? (theoryById.get(ex.theoryNodeId) ?? null) : null;
        if (theoryNode !== null) {
          linkedTheoryPreviews.set(theoryNode.id, toTheoryPreview(theoryNode));
        }
        return {
          id: ex.id,
          exerciseKey: ex.exerciseKey,
          lessonId: ex.lessonId,
          position: ex.position,
          senseRef: ex.senseRef,
          canDoKey: ex.canDoId !== null ? (canDoKeyById.get(ex.canDoId) ?? null) : null,
          theory: theoryNode ? toTheoryPreview(theoryNode) : null,
          spec: ex.spec,
        };
      });

      return {
        course: {
          id: course.id,
          slug: course.slug,
          title: course.title,
          sourceLanguage: course.sourceLanguage,
          targetLanguage: course.targetLanguage,
        },
        revision: {
          id: revision.id,
          version: revision.version,
          contentHash: revision.contentHash,
          lexiconRevision: revision.lexiconRevision,
        },
        unit: {
          id: unit.id,
          slug: unit.slug,
          title: unit.title,
          position: unit.position,
          canDoIds: unit.canDoIds,
        },
        lesson: {
          id: lesson.id,
          slug: lesson.slug,
          title: lesson.title,
          filePath: lesson.filePath,
          position: lesson.position,
          markdownSource: lesson.markdownSource,
          compiledDoc: toCompiledDocRecord(lesson.compiledDoc),
          blockIds: lesson.blockIds,
          theoryRefs: lesson.theoryRefs,
        },
        linkedTheoryNodes: Array.from(linkedTheoryPreviews.values()),
        exercises: enrichedExercises,
      };
    },

    async getTheoryDetail(slugOrId, theorySlug) {
      const { course, revision } = await resolveCourseAndRevision(slugOrId);
      const theory = await deps.repo.findTheoryNodeBySlug(deps.db, revision.id, theorySlug);
      if (!theory) {
        throw new NotFoundError('TheoryNode', theorySlug);
      }
      const [units, lessons, canDos, linkedExercises] = await Promise.all([
        deps.repo.listUnitsByRevision(deps.db, revision.id),
        deps.repo.listLessonsByRevision(deps.db, revision.id),
        deps.repo.listCanDosByRevision(deps.db, revision.id),
        deps.repo.listExercisesByTheoryNode(deps.db, theory.id),
      ]);

      const unitById = new Map(units.map((u) => [u.id, u]));
      const lessonById = new Map(lessons.map((l) => [l.id, l]));
      const canDoKeyById = new Map(canDos.map((c) => [c.id, c.canDoKey]));

      const exercises: TheoryLinkedExercise[] = [];
      const referencingLessonIds = new Set<string>();
      for (const lesson of lessons) {
        if (lesson.theoryRefs.includes(theory.slug)) {
          referencingLessonIds.add(lesson.id);
        }
      }

      for (const ex of linkedExercises) {
        const lesson = lessonById.get(ex.lessonId);
        if (!lesson) {
          continue;
        }
        const unit = unitById.get(lesson.unitId);
        if (!unit) {
          continue;
        }
        referencingLessonIds.add(lesson.id);
        exercises.push({
          id: ex.id,
          exerciseKey: ex.exerciseKey,
          lessonId: ex.lessonId,
          lessonSlug: lesson.slug,
          lessonTitle: lesson.title,
          unitSlug: unit.slug,
          unitTitle: unit.title,
          position: ex.position,
          senseRef: ex.senseRef,
          canDoKey: ex.canDoId !== null ? (canDoKeyById.get(ex.canDoId) ?? null) : null,
          spec: ex.spec,
        });
      }

      const referencedByLessons = lessons
        .filter((l) => referencingLessonIds.has(l.id))
        .map((lesson) => {
          const unit = unitById.get(lesson.unitId);
          return {
            id: lesson.id,
            slug: lesson.slug,
            title: lesson.title,
            unitSlug: unit?.slug ?? '',
            unitTitle: unit?.title ?? '',
          };
        });

      return {
        course: {
          id: course.id,
          slug: course.slug,
          title: course.title,
          sourceLanguage: course.sourceLanguage,
          targetLanguage: course.targetLanguage,
        },
        revision: {
          id: revision.id,
          version: revision.version,
          contentHash: revision.contentHash,
          lexiconRevision: revision.lexiconRevision,
        },
        theory: {
          id: theory.id,
          slug: theory.slug,
          title: theory.title,
          filePath: theory.filePath,
          markdownSource: theory.markdownSource,
          compiledDoc: toCompiledDocRecord(theory.compiledDoc),
          blockIds: theory.blockIds,
        },
        exercises,
        referencedByLessons,
      };
    },

    async recordLessonProgress(userId, slugOrId, lessonSlug, input) {
      const { course, revision } = await resolveCourseAndRevision(slugOrId);
      const lesson = await deps.repo.findLessonBySlug(deps.db, revision.id, lessonSlug);
      if (!lesson) {
        throw new NotFoundError('Lesson', lessonSlug);
      }

      const lessonExercises = await deps.repo.listExercisesByLesson(deps.db, lesson.id);
      const exerciseKeyLookup = new Map<string, string>();
      for (const ex of lessonExercises) {
        exerciseKeyLookup.set(ex.exerciseKey, ex.exerciseKey);
        exerciseKeyLookup.set(ex.id, ex.exerciseKey);
      }

      const unknownExerciseIds: string[] = [];
      const incomingKeys: string[] = [];
      for (const rawId of input.attemptedExerciseIds) {
        const key = exerciseKeyLookup.get(rawId);
        if (key === undefined) {
          unknownExerciseIds.push(rawId);
        } else {
          incomingKeys.push(key);
        }
      }
      if (unknownExerciseIds.length > 0) {
        throw new ValidationError('Unknown exercise IDs for lesson', { unknownExerciseIds });
      }

      const now = nowFn();
      const existing = await deps.repo.findLessonProgress(deps.db, userId, lesson.id);
      const mergedKeys = Array.from(
        new Set([...(existing?.attemptedExerciseIds ?? []), ...incomingKeys]),
      ).sort((a, b) => a.localeCompare(b));

      const walkthroughCompletedAt =
        input.walkthroughCompleted === true
          ? (existing?.walkthroughCompletedAt ?? now)
          : input.walkthroughCompleted === false
            ? null
            : (existing?.walkthroughCompletedAt ?? null);

      const saved = await deps.repo.upsertLessonProgress(deps.db, {
        id: existing?.id ?? createId(),
        userId,
        courseId: course.id,
        lessonId: lesson.id,
        attemptedExerciseIds: mergedKeys,
        walkthroughCompletedAt,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      });

      let enrolledCardCount = 0;
      const enrolledCardsById = new Map<string, SrsCard>();
      if (input.enrollSrs) {
        for (const ex of lessonExercises) {
          const skillTemplate = defaultSkillForExercise(ex.spec);
          const hasUuidSenseRef = ex.senseRef !== null && isUuid(ex.senseRef);
          const targetItemType = hasUuidSenseRef
            ? ('sense' as const)
            : ex.theoryNodeId !== null
              ? ('grammar_point' as const)
              : ('chunk' as const);
          const targetItemId = hasUuidSenseRef && ex.senseRef !== null ? ex.senseRef : ex.id;
          const result = await deps.srsService.enrollTarget(userId, {
            targetItemType,
            targetItemId,
            senseId: hasUuidSenseRef ? ex.senseRef : null,
            targetRevision: hasUuidSenseRef ? revision.lexiconRevision : revision.contentHash,
            desiredRetention: input.desiredRetention ?? 0.9,
            templates: [{ skillTemplate }],
          });
          enrolledCardCount += result.createdCount;
          for (const card of result.cards) {
            enrolledCardsById.set(card.id, card);
          }
        }
      }

      const [userCards, userLogs] = await Promise.all([
        deps.srsService.getAllUserCards(userId),
        deps.srsService.exportReviewLogs(userId),
      ]);
      const { cardsByTargetId, cardsBySenseId, logsByCardId } = buildSrsIndexes(
        userCards,
        userLogs,
      );

      let demonstratedSrsCount = 0;
      for (const ex of lessonExercises) {
        const linked = findLinkedSrsCards(ex, cardsByTargetId, cardsBySenseId);
        if (linked.some((card) => isCardDemonstrated(card, logsByCardId))) {
          demonstratedSrsCount++;
        }
      }

      const validAttemptedCount = lessonExercises.filter((ex) =>
        saved.attemptedExerciseIds.includes(ex.exerciseKey),
      ).length;

      const status = computeCompetenceStatus({
        hasContent: true,
        allWalkthroughsDone: saved.walkthroughCompletedAt !== null,
        anyWalkthroughDone: saved.walkthroughCompletedAt !== null,
        attemptedExerciseCount: validAttemptedCount,
        totalExerciseCount: lessonExercises.length,
        demonstratedSrsCount,
        totalSrsCount: lessonExercises.length,
      });

      return {
        courseId: course.id,
        revisionId: revision.id,
        lessonId: lesson.id,
        lessonSlug: lesson.slug,
        attemptedExerciseIds: saved.attemptedExerciseIds,
        walkthroughCompletedAt: saved.walkthroughCompletedAt
          ? saved.walkthroughCompletedAt.toISOString()
          : null,
        enrolledCardCount,
        enrolledCards: Array.from(enrolledCardsById.values()),
        status,
      };
    },

    async getCourseCompetence(userId, slugOrId) {
      const { course, revision } = await resolveCourseAndRevision(slugOrId);
      const [canDos, units, lessons, exercises, progressRows, userCards, userLogs] =
        await Promise.all([
          deps.repo.listCanDosByRevision(deps.db, revision.id),
          deps.repo.listUnitsByRevision(deps.db, revision.id),
          deps.repo.listLessonsByRevision(deps.db, revision.id),
          deps.repo.listExercisesByRevision(deps.db, revision.id),
          deps.repo.listUserProgressForCourse(deps.db, userId, course.id),
          deps.srsService.getAllUserCards(userId),
          deps.srsService.exportReviewLogs(userId),
        ]);

      const unitById = new Map(units.map((u) => [u.id, u]));
      const progressByLessonId = new Map(progressRows.map((row) => [row.lessonId, row]));
      const exercisesByLessonId = new Map<string, CourseExerciseRow[]>();
      const exercisesByCanDoId = new Map<string, CourseExerciseRow[]>();
      for (const ex of exercises) {
        const byLesson = exercisesByLessonId.get(ex.lessonId);
        if (byLesson) {
          byLesson.push(ex);
        } else {
          exercisesByLessonId.set(ex.lessonId, [ex]);
        }
        if (ex.canDoId !== null) {
          const byCanDo = exercisesByCanDoId.get(ex.canDoId);
          if (byCanDo) {
            byCanDo.push(ex);
          } else {
            exercisesByCanDoId.set(ex.canDoId, [ex]);
          }
        }
      }

      const { cardsByTargetId, cardsBySenseId, logsByCardId } = buildSrsIndexes(
        userCards,
        userLogs,
      );
      const exerciseDemonstratedById = new Map<string, boolean>();
      for (const ex of exercises) {
        const linked = findLinkedSrsCards(ex, cardsByTargetId, cardsBySenseId);
        exerciseDemonstratedById.set(
          ex.id,
          linked.some((card) => isCardDemonstrated(card, logsByCardId)),
        );
      }

      const lessonCounts = emptyCompetenceCounts();
      const lessonCompetences: LessonCompetence[] = lessons.map((lesson) => {
        const progress = progressByLessonId.get(lesson.id);
        const lessonExercises = exercisesByLessonId.get(lesson.id) ?? [];
        const attemptedSet = new Set(progress?.attemptedExerciseIds ?? []);
        const attemptedExerciseCount = lessonExercises.filter((ex) =>
          attemptedSet.has(ex.exerciseKey),
        ).length;
        const demonstratedSrsCount = lessonExercises.filter(
          (ex) => exerciseDemonstratedById.get(ex.id) === true,
        ).length;
        const walkthroughCompleted = progress?.walkthroughCompletedAt != null;

        const status = computeCompetenceStatus({
          hasContent: true,
          allWalkthroughsDone: walkthroughCompleted,
          anyWalkthroughDone: walkthroughCompleted,
          attemptedExerciseCount,
          totalExerciseCount: lessonExercises.length,
          demonstratedSrsCount,
          totalSrsCount: lessonExercises.length,
        });
        lessonCounts[status]++;

        return {
          lessonId: lesson.id,
          lessonSlug: lesson.slug,
          lessonTitle: lesson.title,
          unitSlug: unitById.get(lesson.unitId)?.slug ?? '',
          status,
          walkthroughCompleted,
          walkthroughCompletedAt: progress?.walkthroughCompletedAt
            ? progress.walkthroughCompletedAt.toISOString()
            : null,
          attemptedExerciseIds: progress?.attemptedExerciseIds ?? [],
          attemptedExerciseCount,
          totalExerciseCount: lessonExercises.length,
          demonstratedSrsCount,
          totalSrsCount: lessonExercises.length,
        };
      });

      const lessonsByUnitId = new Map<string, CourseLessonRow[]>();
      for (const lesson of lessons) {
        const bucket = lessonsByUnitId.get(lesson.unitId);
        if (bucket) {
          bucket.push(lesson);
        } else {
          lessonsByUnitId.set(lesson.unitId, [lesson]);
        }
      }
      const lessonById = new Map(lessons.map((l) => [l.id, l]));

      const canDoCounts = emptyCompetenceCounts();
      const canDoCompetences: CanDoCompetence[] = canDos.map((canDo) => {
        const linkedLessonMap = new Map<string, CourseLessonRow>();
        for (const unit of units) {
          if (unit.canDoIds.includes(canDo.canDoKey)) {
            for (const lesson of lessonsByUnitId.get(unit.id) ?? []) {
              linkedLessonMap.set(lesson.id, lesson);
            }
          }
        }
        const directExercises = exercisesByCanDoId.get(canDo.id) ?? [];
        for (const ex of directExercises) {
          const lesson = lessonById.get(ex.lessonId);
          if (lesson) {
            linkedLessonMap.set(lesson.id, lesson);
          }
        }
        const linkedLessons = Array.from(linkedLessonMap.values());
        const linkedExercises =
          directExercises.length > 0
            ? directExercises
            : linkedLessons.flatMap((l) => exercisesByLessonId.get(l.id) ?? []);

        const allWalkthroughsDone =
          linkedLessons.length > 0 &&
          linkedLessons.every((l) => progressByLessonId.get(l.id)?.walkthroughCompletedAt != null);
        const anyWalkthroughDone = linkedLessons.some(
          (l) => progressByLessonId.get(l.id)?.walkthroughCompletedAt != null,
        );

        const attemptedExerciseCount = linkedExercises.filter((ex) => {
          const progress = progressByLessonId.get(ex.lessonId);
          return progress?.attemptedExerciseIds.includes(ex.exerciseKey) === true;
        }).length;
        const demonstratedSrsCount = linkedExercises.filter(
          (ex) => exerciseDemonstratedById.get(ex.id) === true,
        ).length;

        const status = computeCompetenceStatus({
          hasContent: linkedLessons.length > 0 || linkedExercises.length > 0,
          allWalkthroughsDone,
          anyWalkthroughDone,
          attemptedExerciseCount,
          totalExerciseCount: linkedExercises.length,
          demonstratedSrsCount,
          totalSrsCount: linkedExercises.length,
        });
        canDoCounts[status]++;

        return {
          id: canDo.id,
          canDoKey: canDo.canDoKey,
          cefr: canDo.cefr as CefrLevel,
          statement: canDo.statement,
          status,
          lessonSlugs: linkedLessons.map((l) => l.slug),
          attemptedExerciseCount,
          totalExerciseCount: linkedExercises.length,
          demonstratedSrsCount,
          totalSrsCount: linkedExercises.length,
        };
      });

      return {
        courseId: course.id,
        courseSlug: course.slug,
        revisionId: revision.id,
        version: revision.version,
        summary: {
          lessonCounts,
          canDoCounts,
        },
        lessons: lessonCompetences,
        canDos: canDoCompetences,
      };
    },
  };
}
