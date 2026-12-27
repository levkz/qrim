import {
  type CourseExerciseSpec,
  CourseExerciseSpecSchema,
  type CourseManifest,
  CourseManifestSchema,
} from '@qrim/shared';
import { LineCounter, isNode, parseDocument } from 'yaml';

/** Severity level for structured course-content diagnostics. */
export type DiagnosticSeverity = 'error' | 'warning';

/** Structured diagnostic with optional source position, path, and block anchor context. */
export interface MarkdownDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly severity: DiagnosticSeverity;
  readonly line?: number;
  readonly column?: number;
  readonly path?: string;
  readonly blockId?: string;
}

/** Result returned when parsing and validating a `qrim.yaml` course manifest. */
export type CourseManifestParseResult =
  | {
      readonly ok: true;
      readonly manifest: CourseManifest;
      readonly diagnostics: ReadonlyArray<MarkdownDiagnostic>;
    }
  | {
      readonly ok: false;
      readonly manifest: null;
      readonly diagnostics: ReadonlyArray<MarkdownDiagnostic>;
    };

/** Result returned when parsing and validating a `:::exercise` YAML payload. */
export type CourseExerciseParseResult =
  | {
      readonly ok: true;
      readonly spec: CourseExerciseSpec;
      readonly diagnostics: ReadonlyArray<MarkdownDiagnostic>;
    }
  | {
      readonly ok: false;
      readonly spec: null;
      readonly diagnostics: ReadonlyArray<MarkdownDiagnostic>;
    };

/** Options providing Markdown source context for embedded `:::exercise` payloads. */
export interface ParseExerciseOptions {
  readonly baseLine?: number;
  readonly blockId?: string;
}

type YamlParsedDocument = ReturnType<typeof parseDocument>;

function makeDiagnostic(
  code: string,
  message: string,
  severity: DiagnosticSeverity,
  context?: {
    readonly line?: number;
    readonly column?: number;
    readonly path?: string;
    readonly blockId?: string;
  },
): MarkdownDiagnostic {
  return {
    code,
    message,
    severity,
    ...(context?.line !== undefined ? { line: context.line } : {}),
    ...(context?.column !== undefined ? { column: context.column } : {}),
    ...(context?.path !== undefined && context.path.length > 0 ? { path: context.path } : {}),
    ...(context?.blockId !== undefined ? { blockId: context.blockId } : {}),
  };
}

function formatIssuePath(path: ReadonlyArray<string | number>): string {
  let out = '';
  for (const segment of path) {
    if (typeof segment === 'number') {
      out += `[${segment}]`;
    } else if (out.length === 0) {
      out = segment;
    } else {
      out += `.${segment}`;
    }
  }
  return out;
}

function resolveYamlPathPosition(
  doc: YamlParsedDocument,
  lineCounter: LineCounter,
  path: ReadonlyArray<string | number>,
  lineOffset: number,
): { readonly line: number; readonly column: number } {
  for (let len = path.length; len >= 0; len--) {
    const candidatePath = path.slice(0, len);
    const node = candidatePath.length === 0 ? doc.contents : doc.getIn(candidatePath, true);
    if (isNode(node) && node.range) {
      const pos = lineCounter.linePos(node.range[0]);
      return { line: pos.line + lineOffset, column: pos.col };
    }
  }
  return { line: lineOffset + 1, column: 1 };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mapYamlErrors(
  doc: YamlParsedDocument,
  lineCounter: LineCounter,
  errorCode: string,
  lineOffset: number,
  blockId?: string,
): MarkdownDiagnostic[] {
  const diagnostics: MarkdownDiagnostic[] = [];

  for (const err of doc.errors) {
    const startOffset = err.pos?.[0];
    const pos = startOffset !== undefined ? lineCounter.linePos(startOffset) : { line: 1, col: 1 };
    diagnostics.push(
      makeDiagnostic(errorCode, err.message, 'error', {
        line: pos.line + lineOffset,
        column: pos.col,
        ...(blockId !== undefined ? { blockId } : {}),
      }),
    );
  }

  for (const warn of doc.warnings) {
    const startOffset = warn.pos?.[0];
    const pos = startOffset !== undefined ? lineCounter.linePos(startOffset) : { line: 1, col: 1 };
    diagnostics.push(
      makeDiagnostic('yaml_warning', warn.message, 'warning', {
        line: pos.line + lineOffset,
        column: pos.col,
        ...(blockId !== undefined ? { blockId } : {}),
      }),
    );
  }

  return diagnostics;
}

function mapExerciseFenceAttributes(
  attributes?: Readonly<Record<string, string>>,
): Record<string, unknown> {
  if (!attributes) {
    return {};
  }
  const mapped: Record<string, unknown> = {};
  if (attributes.id !== undefined && attributes.id.length > 0) {
    mapped.id = attributes.id;
  }
  if (attributes.type !== undefined && attributes.type.length > 0) {
    mapped.type = attributes.type;
  }
  const theoryRef = attributes.theoryRef ?? attributes.theory;
  if (theoryRef !== undefined && theoryRef.length > 0) {
    mapped.theoryRef = theoryRef;
  }
  const canDoId = attributes.canDoId ?? attributes.canDo;
  if (canDoId !== undefined && canDoId.length > 0) {
    mapped.canDoId = canDoId;
  }
  const senseRef = attributes.senseRef ?? attributes.sense;
  if (senseRef !== undefined && senseRef.length > 0) {
    mapped.senseRef = senseRef;
  }
  if (attributes.skill !== undefined && attributes.skill.length > 0) {
    mapped.skill = attributes.skill;
  }
  return mapped;
}

function validateManifestSemantics(
  manifest: CourseManifest,
  doc: YamlParsedDocument,
  lineCounter: LineCounter,
): MarkdownDiagnostic[] {
  const diagnostics: MarkdownDiagnostic[] = [];

  const canDoIds = new Set<string>();
  for (let i = 0; i < manifest.canDos.length; i++) {
    const canDo = manifest.canDos[i];
    if (!canDo) {
      continue;
    }
    if (canDoIds.has(canDo.id)) {
      const path: Array<string | number> = ['canDos', i, 'id'];
      const pos = resolveYamlPathPosition(doc, lineCounter, path, 0);
      diagnostics.push(
        makeDiagnostic(
          'manifest_duplicate_cando_id',
          `Duplicate can-do id "${canDo.id}" in manifest`,
          'error',
          {
            line: pos.line,
            column: pos.column,
            path: formatIssuePath(path),
          },
        ),
      );
    } else {
      canDoIds.add(canDo.id);
    }
  }

  const unitSlugs = new Set<string>();
  for (let i = 0; i < manifest.units.length; i++) {
    const unit = manifest.units[i];
    if (!unit) {
      continue;
    }
    if (unitSlugs.has(unit.slug)) {
      const path: Array<string | number> = ['units', i, 'slug'];
      const pos = resolveYamlPathPosition(doc, lineCounter, path, 0);
      diagnostics.push(
        makeDiagnostic(
          'manifest_duplicate_unit_slug',
          `Duplicate unit slug "${unit.slug}" in manifest`,
          'error',
          {
            line: pos.line,
            column: pos.column,
            path: formatIssuePath(path),
          },
        ),
      );
    } else {
      unitSlugs.add(unit.slug);
    }

    for (let j = 0; j < unit.canDoIds.length; j++) {
      const ref = unit.canDoIds[j];
      if (!ref) {
        continue;
      }
      if (!canDoIds.has(ref)) {
        const path: Array<string | number> = ['units', i, 'canDoIds', j];
        const pos = resolveYamlPathPosition(doc, lineCounter, path, 0);
        diagnostics.push(
          makeDiagnostic(
            'manifest_unknown_cando_ref',
            `Unit "${unit.slug}" references unknown can-do id "${ref}"`,
            'error',
            {
              line: pos.line,
              column: pos.column,
              path: formatIssuePath(path),
            },
          ),
        );
      }
    }
  }

  return diagnostics;
}

/**
 * Parse and validate a `qrim.yaml` course manifest string, returning typed diagnostics
 * with YAML line, column, and field-path context on syntax or schema errors.
 */
export function parseCourseManifest(manifestYaml: string): CourseManifestParseResult {
  if (manifestYaml.trim().length === 0) {
    return {
      ok: false,
      manifest: null,
      diagnostics: [
        makeDiagnostic('manifest_empty', 'Course manifest YAML must not be empty', 'error', {
          line: 1,
          column: 1,
        }),
      ],
    };
  }

  const lineCounter = new LineCounter();
  const doc = parseDocument(manifestYaml, {
    lineCounter,
    prettyErrors: false,
    uniqueKeys: true,
  });

  const diagnostics = mapYamlErrors(doc, lineCounter, 'manifest_yaml_syntax_error', 0);
  if (doc.errors.length > 0) {
    return { ok: false, manifest: null, diagnostics };
  }

  const parsed: unknown = doc.toJS();
  if (!isPlainRecord(parsed)) {
    return {
      ok: false,
      manifest: null,
      diagnostics: [
        ...diagnostics,
        makeDiagnostic(
          'manifest_invalid_root',
          'Course manifest root must be a YAML mapping/object',
          'error',
          { line: 1, column: 1 },
        ),
      ],
    };
  }

  const result = CourseManifestSchema.safeParse(parsed);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const pos = resolveYamlPathPosition(doc, lineCounter, issue.path, 0);
      diagnostics.push(
        makeDiagnostic('manifest_schema_error', issue.message, 'error', {
          line: pos.line,
          column: pos.column,
          path: formatIssuePath(issue.path),
        }),
      );
    }
    return { ok: false, manifest: null, diagnostics };
  }

  const semanticDiagnostics = validateManifestSemantics(result.data, doc, lineCounter);
  diagnostics.push(...semanticDiagnostics);

  if (diagnostics.some((d) => d.severity === 'error')) {
    return { ok: false, manifest: null, diagnostics };
  }

  return { ok: true, manifest: result.data, diagnostics };
}

function validateExerciseSemantics(
  spec: CourseExerciseSpec,
  doc: YamlParsedDocument | null,
  lineCounter: LineCounter | null,
  lineOffset: number,
  blockId?: string,
): MarkdownDiagnostic[] {
  const diagnostics: MarkdownDiagnostic[] = [];
  const resolvePos = (path: ReadonlyArray<string | number>): { line: number; column: number } => {
    if (doc && lineCounter) {
      return resolveYamlPathPosition(doc, lineCounter, path, lineOffset);
    }
    return { line: Math.max(1, lineOffset + 1), column: 1 };
  };

  if (spec.type === 'multiple_choice' && spec.correctIndex >= spec.options.length) {
    const path: Array<string | number> = ['correctIndex'];
    const pos = resolvePos(path);
    diagnostics.push(
      makeDiagnostic(
        'exercise_invalid_correct_index',
        `correctIndex (${spec.correctIndex}) is out of bounds for options length (${spec.options.length})`,
        'error',
        {
          line: pos.line,
          column: pos.column,
          path: formatIssuePath(path),
          ...(blockId !== undefined ? { blockId } : {}),
        },
      ),
    );
  }

  if (spec.type === 'word_bank') {
    const available = new Map<string, number>();
    for (const token of spec.tokens) {
      available.set(token, (available.get(token) ?? 0) + 1);
    }
    for (let i = 0; i < spec.answer.length; i++) {
      const token = spec.answer[i];
      if (!token) {
        continue;
      }
      const remaining = available.get(token) ?? 0;
      if (remaining <= 0) {
        const path: Array<string | number> = ['answer', i];
        const pos = resolvePos(path);
        diagnostics.push(
          makeDiagnostic(
            'exercise_invalid_word_bank_answer',
            `Word bank answer token "${token}" is not available in tokens`,
            'error',
            {
              line: pos.line,
              column: pos.column,
              path: formatIssuePath(path),
              ...(blockId !== undefined ? { blockId } : {}),
            },
          ),
        );
      } else {
        available.set(token, remaining - 1);
      }
    }
  }

  return diagnostics;
}

/**
 * Parse and validate an exercise payload coming from a `:::exercise{...}` directive body
 * and optional directive fence attributes.
 */
export function parseCourseExercisePayload(
  yamlBody: string,
  attributes?: Readonly<Record<string, string>>,
  options?: ParseExerciseOptions,
): CourseExerciseParseResult {
  const baseLine = options?.baseLine ?? 1;
  const lineOffset = Math.max(0, baseLine - 1);
  const blockId = options?.blockId ?? attributes?.id;
  const diagnostics: MarkdownDiagnostic[] = [];

  const fenceDefaults = mapExerciseFenceAttributes(attributes);
  let doc: YamlParsedDocument | null = null;
  let lineCounter: LineCounter | null = null;
  let bodyRecord: Record<string, unknown> = {};

  if (yamlBody.trim().length > 0) {
    lineCounter = new LineCounter();
    doc = parseDocument(yamlBody, {
      lineCounter,
      prettyErrors: false,
      uniqueKeys: true,
    });
    diagnostics.push(
      ...mapYamlErrors(doc, lineCounter, 'exercise_yaml_syntax_error', lineOffset, blockId),
    );
    if (doc.errors.length > 0) {
      return { ok: false, spec: null, diagnostics };
    }

    const parsed: unknown = doc.toJS();
    if (!isPlainRecord(parsed)) {
      return {
        ok: false,
        spec: null,
        diagnostics: [
          ...diagnostics,
          makeDiagnostic(
            'exercise_invalid_yaml_body',
            'Exercise directive body must be a YAML mapping/object',
            'error',
            {
              line: baseLine,
              column: 1,
              ...(blockId !== undefined ? { blockId } : {}),
            },
          ),
        ],
      };
    }
    bodyRecord = parsed;
  }

  const merged: Record<string, unknown> = {
    ...fenceDefaults,
    ...bodyRecord,
  };

  const result = CourseExerciseSpecSchema.safeParse(merged);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const topKey = typeof issue.path[0] === 'string' ? issue.path[0] : undefined;
      const inBody = topKey !== undefined && Object.hasOwn(bodyRecord, topKey);
      const pos =
        doc && lineCounter && inBody
          ? resolveYamlPathPosition(doc, lineCounter, issue.path, lineOffset)
          : {
              line: Math.max(1, topKey !== undefined && !inBody ? baseLine - 1 : baseLine),
              column: 1,
            };

      diagnostics.push(
        makeDiagnostic('exercise_schema_error', issue.message, 'error', {
          line: pos.line,
          column: pos.column,
          path: formatIssuePath(issue.path),
          ...(blockId !== undefined ? { blockId } : {}),
        }),
      );
    }
    return { ok: false, spec: null, diagnostics };
  }

  diagnostics.push(
    ...validateExerciseSemantics(result.data, doc, lineCounter, lineOffset, blockId),
  );

  if (diagnostics.some((d) => d.severity === 'error')) {
    return { ok: false, spec: null, diagnostics };
  }

  return { ok: true, spec: result.data, diagnostics };
}

/** Parse and validate a standalone YAML exercise specification. */
export function parseCourseExerciseYaml(yamlSource: string): CourseExerciseParseResult {
  return parseCourseExercisePayload(yamlSource, undefined, { baseLine: 1 });
}
