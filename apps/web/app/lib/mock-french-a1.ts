import type { PersonalNoteItem, TheoryBlock } from '~/components/courses/TheorySplitPane.vue';
import type { GradePreviewOption } from '~/components/practice/GradeBar.vue';
import type { CompetenceLevel } from '~/components/ui/CompetenceBadge.vue';

export type MockLoadout = {
  id: string;
  title: string;
  languageCode: string;
  modes: ReadonlyArray<string>;
  dueReviewCount: number;
  dueNewCount: number;
};

export type MockStudyCard = {
  id: string;
  skillTemplate: 'receptive_recall' | 'productive_typed';
  prompt: string;
  promptSublabel: string;
  expectedAnswer: string;
  acceptedSynonyms: ReadonlyArray<string>;
  facets: ReadonlyArray<string>;
  example?: { fr: string; en: string };
  theoryAnchorId?: string;
  previews: ReadonlyArray<GradePreviewOption>;
};

export type MockCourseLesson = {
  id: string;
  title: string;
  cefrCanDo: string;
  competence: CompetenceLevel;
  paragraphs: ReadonlyArray<{
    id: string;
    text: string;
    wordChips?: ReadonlyArray<{ surface: string; gloss: string; ipa: string }>;
    theoryLink?: { label: string; anchorId: string };
  }>;
  exercises: ReadonlyArray<{
    id: string;
    prompt: string;
    expectedAnswer: string;
    hint: string;
  }>;
};

export const FRENCH_ACCENT_CHARS: ReadonlyArray<string> = [
  'é',
  'è',
  'ê',
  'ë',
  'à',
  'â',
  'ç',
  'œ',
  'ù',
  'û',
];

export const MOCK_LOADOUTS: ReadonlyArray<MockLoadout> = [
  {
    id: 'fr-verbs-typed',
    title: 'Morning French Verbs — Typed',
    languageCode: 'fr',
    modes: ['Typed', 'Compose'],
    dueReviewCount: 14,
    dueNewCount: 4,
  },
  {
    id: 'fr-a1-cafe',
    title: 'A1 Café & Greetings',
    languageCode: 'fr',
    modes: ['Flashcard', 'Typed'],
    dueReviewCount: 4,
    dueNewCount: 1,
  },
];

export const DEFAULT_FSRS_PREVIEWS: ReadonlyArray<GradePreviewOption> = [
  { rating: 1, label: 'Again', intervalLabel: '<10m' },
  { rating: 2, label: 'Hard', intervalLabel: '1d' },
  { rating: 3, label: 'Good', intervalLabel: '4d' },
  { rating: 4, label: 'Easy', intervalLabel: '11d' },
];

export const FALLBACK_STUDY_CARD: MockStudyCard = {
  id: 'card-mangeons',
  skillTemplate: 'productive_typed',
  prompt: 'we are eating',
  promptSublabel: 'Type in French (use e/ → é, c, → ç)',
  expectedAnswer: 'nous mangeons',
  acceptedSynonyms: ['on mange'],
  facets: ['verb', 'A1', 'present'],
  example: {
    fr: 'Nous mangeons un croissant au café.',
    en: 'We are eating a croissant at the café.',
  },
  theoryAnchorId: 'spelling-ger',
  previews: DEFAULT_FSRS_PREVIEWS,
};

export const MOCK_STUDY_CARDS: ReadonlyArray<MockStudyCard> = [
  FALLBACK_STUDY_CARD,
  {
    id: 'card-cafe',
    skillTemplate: 'productive_typed',
    prompt: 'coffee / café',
    promptSublabel: 'Type in French',
    expectedAnswer: 'café',
    acceptedSynonyms: ['un café'],
    facets: ['noun', 'A1', 'food'],
    example: {
      fr: 'Je voudrais un café, s’il vous plaît.',
      en: 'I would like a coffee, please.',
    },
    previews: DEFAULT_FSRS_PREVIEWS,
  },
  {
    id: 'card-bonjour',
    skillTemplate: 'receptive_recall',
    prompt: 'bonjour',
    promptSublabel: 'French · /bɔ̃.ʒuʁ/',
    expectedAnswer: 'hello / good morning',
    acceptedSynonyms: ['good day'],
    facets: ['greeting', 'A1'],
    example: {
      fr: 'Bonjour ! Vous désirez ?',
      en: 'Hello! What would you like?',
    },
    previews: DEFAULT_FSRS_PREVIEWS,
  },
];

export const MOCK_THEORY_TITLE = 'Present Tense: -ger Spelling Rule';
export const MOCK_THEORY_CHAPTER = 'French A1 · Unit 2 Grammar';

export const MOCK_THEORY_BLOCKS: ReadonlyArray<TheoryBlock> = [
  {
    id: 'regular-er',
    heading: 'Regular -er endings',
    body: 'Most French -er verbs drop -er and add -e, -es, -e, -ons, -ez, -ent in the present tense.',
    examples: [
      { fr: 'je parle / nous parlons', en: 'I speak / we speak' },
      { fr: 'tu écoutes / vous écoutez', en: 'you listen / you (pl.) listen' },
    ],
  },
  {
    id: 'spelling-ger',
    heading: 'The -ger spelling adjustment (nous)',
    body: 'Verbs ending in -ger keep a silent "e" before "-ons" (mangeons, voyageons) so the "g" stays soft /ʒ/ instead of turning into a hard /g/.',
    examples: [
      { fr: 'nous mangeons', en: 'we eat (soft /ʒ/)' },
      { fr: 'nous voyageons', en: 'we travel (soft /ʒ/)' },
    ],
  },
];

export const MOCK_INITIAL_NOTES: ReadonlyArray<PersonalNoteItem> = [
  {
    id: 'note-ger-1',
    anchorId: 'spelling-ger',
    content: 'Soft /ʒ/ sound! Without the extra "e", "mangons" would sound like "mango".',
  },
  {
    id: 'note-archived-1',
    anchorId: 'old-edition-block',
    content: 'Remember: "on mange" is super common in spoken French instead of "nous mangeons".',
    archived: true,
  },
];

export const MOCK_COURSE_UNIT = {
  title: 'French A1 — Everyday Café & Present Verbs',
  variety: 'fr-FR',
  cefrCanDo:
    'Can order food and drinks politely and describe everyday actions in the present tense.',
  coveredCount: 3,
  demonstratedCount: 1,
  totalUnits: 6,
};

export const MOCK_LESSON: MockCourseLesson = {
  id: 'lesson-cafe-1',
  title: 'Lesson 2.1: Ordering & Eating Together',
  cefrCanDo: 'Can order at a café and talk about what we are eating.',
  competence: 'covered',
  paragraphs: [
    {
      id: 'intro-dialogue',
      text: 'When entering a French bakery or café, always greet the staff first before placing your order.',
      wordChips: [
        { surface: 'bonjour', gloss: 'hello / good morning', ipa: '/bɔ̃.ʒuʁ/' },
        { surface: 'café', gloss: 'coffee', ipa: '/ka.fe/' },
      ],
    },
    {
      id: 'ger-rule-mention',
      text: 'To say "we are eating" with nous, remember that -ger verbs keep an extra e before -ons.',
      theoryLink: { label: 'Why nous mangeons?', anchorId: 'spelling-ger' },
    },
  ],
  exercises: [
    {
      id: 'ex-1',
      prompt: 'Translate: "we are eating" (nous + manger)',
      expectedAnswer: 'nous mangeons',
      hint: 'Check the consonant before -ons to keep the soft /ʒ/ sound.',
    },
    {
      id: 'ex-2',
      prompt: 'Translate: "coffee"',
      expectedAnswer: 'café',
      hint: 'Use the acute accent on the final e (compose: e/ → é).',
    },
  ],
};
