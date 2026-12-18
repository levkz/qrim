import { describe, expect, test } from 'bun:test';
import {
  type RawGithubIssue,
  branchNameForIssue,
  classifyIssues,
  parseBlockedBy,
  projectFieldValuesForTask,
  selectNextTask,
  slugifyIssueTitle,
} from './pm-core';

function makeIssue(overrides: Partial<RawGithubIssue> & { number: number }): RawGithubIssue {
  return {
    number: overrides.number,
    title: overrides.title ?? `[P1] Sample task ${overrides.number}`,
    body: overrides.body ?? 'Blocked by: None',
    state: overrides.state ?? 'OPEN',
    url: overrides.url ?? `https://github.com/levkz/qrim/issues/${overrides.number}`,
    labels: overrides.labels ?? [
      { name: 'type:task' },
      { name: 'status:ready' },
      { name: 'phase:1' },
    ],
  };
}

describe('pm-core', () => {
  test('slugifyIssueTitle and branchNameForIssue strip phase prefixes and bound slug length', () => {
    expect(slugifyIssueTitle('[P1] Auto-enroll SRS cards & hydrate /v1/loadouts/{id}/due')).toBe(
      'auto-enroll-srs-cards-hydrate-v1-loadouts',
    );
    expect(branchNameForIssue(7, '[P2] TipTap MIT editor & @qrim/markdown serializer')).toBe(
      'feat/7-tiptap-mit-editor-qrim-markdown-serializer',
    );
  });

  test('parseBlockedBy supports inline directives and GitHub Issue Form sections', () => {
    expect(parseBlockedBy('Blocked by: None')).toEqual([]);
    expect(parseBlockedBy('- **Blocked by**: #3, #11 and #5')).toEqual([3, 5, 11]);
    expect(
      parseBlockedBy(
        '### Dependencies (Blocked by)\n\n#4, #2\n\n### Context\nRefers to #99 in prose',
      ),
    ).toEqual([2, 4]);
    expect(parseBlockedBy('### Dependencies (Blocked by)\n\nNone\n\n### Context\nSee #12')).toEqual(
      [],
    );
  });

  test('selectNextTask resumes in-progress task for matching agent before claiming new ready work', () => {
    const issues: RawGithubIssue[] = [
      makeIssue({
        number: 1,
        labels: [{ name: 'status:ready' }, { name: 'tier:standard' }, { name: 'phase:1' }],
      }),
      makeIssue({
        number: 2,
        labels: [
          { name: 'status:in-progress' },
          { name: 'tier:difficult' },
          { name: 'agent:antigravity' },
          { name: 'phase:1' },
        ],
      }),
    ];

    const decision = selectNextTask(issues, 'antigravity');
    expect(decision.action).toBe('resume');
    if (decision.action === 'resume') {
      expect(decision.task.number).toBe(2);
    }
  });

  test('selectNextTask enforces tier isolation between antigravity and opencode and respects dependencies', () => {
    const issues: RawGithubIssue[] = [
      makeIssue({
        number: 1,
        state: 'OPEN',
        labels: [{ name: 'status:in-review' }, { name: 'tier:standard' }, { name: 'phase:1' }],
      }),
      makeIssue({
        number: 2,
        body: 'Blocked by: #1',
        labels: [{ name: 'status:ready' }, { name: 'tier:difficult' }, { name: 'phase:1' }],
      }),
      makeIssue({
        number: 3,
        body: 'Blocked by: None',
        labels: [{ name: 'status:ready' }, { name: 'tier:minor' }, { name: 'phase:1' }],
      }),
      makeIssue({
        number: 4,
        body: 'Blocked by: None',
        labels: [{ name: 'status:ready' }, { name: 'tier:standard' }, { name: 'phase:1' }],
      }),
    ];

    // Issue #2 is blocked by open #1, and #3 is tier:minor (opencode), so antigravity picks #4
    const agDecision = selectNextTask(issues, 'antigravity');
    expect(agDecision.action).toBe('claim');
    if (agDecision.action === 'claim') {
      expect(agDecision.task.number).toBe(4);
    }

    // OpenCode picks #3 (tier:minor)
    const ocDecision = selectNextTask(issues, 'opencode');
    expect(ocDecision.action).toBe('claim');
    if (ocDecision.action === 'claim') {
      expect(ocDecision.task.number).toBe(3);
    }

    // Once #1 closes, #2 becomes highest-priority unblocked ready task for antigravity
    const afterMerge = issues.map((item) =>
      item.number === 1 ? { ...item, state: 'CLOSED' as const } : item,
    );
    const agAfterMerge = selectNextTask(afterMerge, 'antigravity');
    expect(agAfterMerge.action).toBe('claim');
    if (agAfterMerge.action === 'claim') {
      expect(agAfterMerge.task.number).toBe(2);
    }
  });

  test('classifyIssues ignores epics and human tasks in automated selection and maps Project v2 fields', () => {
    const issues: RawGithubIssue[] = [
      makeIssue({
        number: 10,
        state: 'CLOSED',
        labels: [{ name: 'type:epic' }, { name: 'phase:1' }],
      }),
      makeIssue({
        number: 11,
        labels: [{ name: 'status:ready' }, { name: 'tier:human' }, { name: 'phase:1' }],
      }),
    ];

    expect(selectNextTask(issues, 'antigravity').action).toBe('idle');
    const classified = classifyIssues(issues);
    const closedEpic = classified[0];
    expect(closedEpic).toBeDefined();
    if (closedEpic) {
      expect(projectFieldValuesForTask(closedEpic).Status).toBe('Done');
    }
  });
});
