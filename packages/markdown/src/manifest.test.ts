import { describe, expect, test } from 'bun:test';
import {
  CourseBundleUploadSchema,
  CourseExerciseSpecSchema,
  CourseManifestSchema,
} from '@qrim/shared';
import {
  parseCourseExercisePayload,
  parseCourseExerciseYaml,
  parseCourseManifest,
} from './manifest';

const VALID_MANIFEST_YAML = `slug: french-everyday-a1
version: 1.0.0
title: Everyday French A1
description: Practical speaking and listening drills for beginners.
sourceLanguage: en
targetLanguage: fr
cefrLevels:
  - A1
license: CC-BY-SA-4.0
lexiconRevision: lex-2026-01
canDos:
  - id: cd-greetings
    cefr: A1
    statement: Greet people and introduce yourself politely.
  - id: cd-habits
    cefr: A1
    statement: Describe daily habits using regular -er verbs.
units:
  - slug: 01-greetings
    title: Greetings and Introductions
    lessons:
      - units/01-greetings/lesson.md
    theoryRefs:
      - theory/nasal-vowels.md
    canDoIds:
      - cd-greetings
  - slug: 02-habits
    title: Talking About Habits
    lessons:
      - units/02-habits/lesson.md
    theoryRefs:
      - theory/present-tense.md
    canDoIds:
      - cd-habits
`;

describe('parseCourseManifest', () => {
  test('parses a valid qrim.yaml manifest cleanly', () => {
    const result = parseCourseManifest(VALID_MANIFEST_YAML);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error('Expected manifest to parse cleanly');
    }

    expect(result.diagnostics).toEqual([]);
    expect(result.manifest.slug).toBe('french-everyday-a1');
    expect(result.manifest.version).toBe('1.0.0');
    expect(result.manifest.sourceLanguage).toBe('en');
    expect(result.manifest.targetLanguage).toBe('fr');
    expect(result.manifest.cefrLevels).toEqual(['A1']);
    expect(result.manifest.license).toBe('CC-BY-SA-4.0');
    expect(result.manifest.canDos).toHaveLength(2);
    expect(result.manifest.units).toHaveLength(2);
    expect(CourseManifestSchema.safeParse(result.manifest).success).toBe(true);
  });

  test('rejects empty manifest YAML with line 1 context', () => {
    const result = parseCourseManifest('   \n  ');

    expect(result.ok).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'manifest_empty',
        severity: 'error',
        line: 1,
        column: 1,
      }),
    ]);
  });

  test('returns line context on malformed YAML syntax', () => {
    const badYaml = ['slug: french-a1', 'title: [unterminated', 'version: 1.0.0'].join('\n');

    const result = parseCourseManifest(badYaml);

    expect(result.ok).toBe(false);
    expect(result.diagnostics.length).toBeGreaterThan(0);
    const first = result.diagnostics[0];
    expect(first?.code).toBe('manifest_yaml_syntax_error');
    expect(first?.severity).toBe('error');
    expect(first?.line).toBeDefined();
    expect((first?.line ?? 0) >= 2).toBe(true);
  });

  test('rejects non-object YAML root', () => {
    const result = parseCourseManifest('- just\n- a\n- list\n');

    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('manifest_invalid_root');
  });

  test('reports exact field path and line number on schema errors', () => {
    const invalidSchemaYaml = [
      'slug: Invalid_Slug',
      'version: not-semver',
      'title: Bad Manifest',
      'sourceLanguage: en',
      'targetLanguage: fr',
      'cefrLevels:',
      '  - Z9',
      'license: CC-BY-SA-4.0',
      'lexiconRevision: rev-1',
      'units:',
      '  - slug: unit-one',
      '    title: Unit 1',
    ].join('\n');

    const result = parseCourseManifest(invalidSchemaYaml);

    expect(result.ok).toBe(false);
    expect(result.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'manifest_schema_error',
          path: 'slug',
          line: 1,
        }),
        expect.objectContaining({
          code: 'manifest_schema_error',
          path: 'version',
          line: 2,
        }),
        expect.objectContaining({
          code: 'manifest_schema_error',
          path: 'cefrLevels[0]',
          line: 7,
        }),
      ]),
    );
  });

  test('detects duplicate canDo IDs, duplicate unit slugs, and unknown canDo references', () => {
    const semanticBadYaml = `slug: french-a1
version: 1.0.0
title: French A1
sourceLanguage: en
targetLanguage: fr
cefrLevels: [A1]
license: CC-BY-SA-4.0
lexiconRevision: rev-1
canDos:
  - id: cd-one
    cefr: A1
    statement: First objective.
  - id: cd-one
    cefr: A1
    statement: Duplicate objective.
units:
  - slug: unit-one
    title: Unit One
    canDoIds:
      - cd-missing
  - slug: unit-one
    title: Duplicate Unit One
`;

    const result = parseCourseManifest(semanticBadYaml);

    expect(result.ok).toBe(false);
    expect(result.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'manifest_duplicate_cando_id',
          path: 'canDos[1].id',
          line: 13,
        }),
        expect.objectContaining({
          code: 'manifest_unknown_cando_ref',
          path: 'units[0].canDoIds[0]',
          line: 20,
        }),
        expect.objectContaining({
          code: 'manifest_duplicate_unit_slug',
          path: 'units[1].slug',
          line: 21,
        }),
      ]),
    );
  });
});

describe('parseCourseExercisePayload / parseCourseExerciseYaml', () => {
  test.each([
    {
      name: 'cloze with fence attributes',
      attrs: {
        id: 'ex-u2-cloze-1',
        type: 'cloze',
        theory: 'theory/present-tense',
        skill: 'productive_typed',
      },
      body: [
        'prompt: "Complete with the correct form of *manger*:"',
        'sentence: "Nous {{mangeons}} du pain chaque matin."',
        'hints:',
        '  - "Keep the soft /ʒ/ sound before -ons."',
      ].join('\n'),
      expectedType: 'cloze',
    },
    {
      name: 'multiple_choice standalone YAML',
      attrs: undefined,
      body: [
        'id: ex-u1-mc-1',
        'type: multiple_choice',
        'prompt: "Choose the polite greeting:"',
        'options:',
        '  - Bonjour',
        '  - Au revoir',
        'correctIndex: 0',
        'explanation: "Bonjour is used to greet someone during the day."',
      ].join('\n'),
      expectedType: 'multiple_choice',
    },
    {
      name: 'word_bank exercise',
      attrs: { id: 'ex-u1-wb-1', type: 'word_bank', sense: 'fr/manger#1' },
      body: [
        'prompt: "Build the sentence: We eat bread."',
        'tokens:',
        '  - Nous',
        '  - mangeons',
        '  - du',
        '  - pain',
        '  - dort',
        'answer:',
        '  - Nous',
        '  - mangeons',
        '  - du',
        '  - pain',
      ].join('\n'),
      expectedType: 'word_bank',
    },
    {
      name: 'typed exercise',
      attrs: { id: 'ex-u1-typed-1', type: 'typed', canDo: 'cd-greetings' },
      body: [
        'prompt: "Translate: good morning"',
        'expectedAnswer: bonjour',
        'acceptedAnswers:',
        '  - salut',
        'accentMode: strict',
      ].join('\n'),
      expectedType: 'typed',
    },
  ])('parses valid $name', ({ attrs, body, expectedType }) => {
    const result = attrs ? parseCourseExercisePayload(body, attrs) : parseCourseExerciseYaml(body);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error(`Expected exercise to be valid: ${JSON.stringify(result.diagnostics)}`);
    }
    expect(result.spec.type).toBe(expectedType);
    expect(CourseExerciseSpecSchema.safeParse(result.spec).success).toBe(true);
  });

  test('reports offset line numbers when exercise YAML inside Markdown fails validation', () => {
    const body = [
      'prompt: "Pick the greeting"',
      'options:',
      '  - Bonjour',
      '  - Merci',
      'correctIndex: 4',
    ].join('\n');

    const result = parseCourseExercisePayload(
      body,
      { id: 'ex-bad-mc', type: 'multiple_choice' },
      { baseLine: 11, blockId: 'ex-bad-mc' },
    );

    expect(result.ok).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'exercise_invalid_correct_index',
        path: 'correctIndex',
        line: 15,
        blockId: 'ex-bad-mc',
      }),
    ]);
  });

  test('rejects word_bank answers referencing tokens absent or overused from tokens', () => {
    const body = [
      'id: ex-bad-wb',
      'type: word_bank',
      'prompt: "Build the phrase"',
      'tokens: [nous, mangeons]',
      'answer: [nous, nous, mangeons]',
    ].join('\n');

    const result = parseCourseExerciseYaml(body);

    expect(result.ok).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        code: 'exercise_invalid_word_bank_answer',
        path: 'answer[1]',
        line: 5,
      }),
    ]);
  });

  test('rejects cloze exercise without {{blank}} placeholder and non-object body', () => {
    const missingBlank = parseCourseExercisePayload(
      'prompt: "Fill in"\nsentence: "Nous mangeons du pain."',
      { id: 'ex-no-blank', type: 'cloze' },
      { baseLine: 5 },
    );
    expect(missingBlank.ok).toBe(false);
    expect(missingBlank.diagnostics[0]).toEqual(
      expect.objectContaining({
        code: 'exercise_schema_error',
        path: 'sentence',
        line: 6,
      }),
    );

    const proseBody = parseCourseExercisePayload(
      'Hier, nous avons mangé ensemble.',
      { id: 'ex-prose', type: 'cloze' },
      { baseLine: 9, blockId: 'ex-prose' },
    );
    expect(proseBody.ok).toBe(false);
    expect(proseBody.diagnostics[0]).toEqual(
      expect.objectContaining({
        code: 'exercise_invalid_yaml_body',
        line: 9,
        blockId: 'ex-prose',
      }),
    );
  });

  test('validates CourseBundleUploadSchema shape', () => {
    const parsed = CourseBundleUploadSchema.safeParse({
      manifestYaml: VALID_MANIFEST_YAML,
      files: {
        'units/01-greetings/lesson.md': '# Hello {#hello}',
      },
    });
    expect(parsed.success).toBe(true);
  });
});
