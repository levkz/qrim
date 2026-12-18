export type TaskStatus = 'backlog' | 'ready' | 'in-progress' | 'in-review' | 'blocked';
export type TaskTier = 'minor' | 'standard' | 'difficult' | 'human';
export type AgentKind = 'antigravity' | 'opencode' | 'human';

export interface LabelSpec {
  readonly name: string;
  readonly color: string;
  readonly description: string;
}

export interface MilestoneSpec {
  readonly phase: number;
  readonly title: string;
  readonly description: string;
}

export interface RawGithubIssue {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly state: 'OPEN' | 'CLOSED';
  readonly url: string;
  readonly labels: ReadonlyArray<{ readonly name: string }>;
}

export interface ClassifiedTask {
  readonly number: number;
  readonly title: string;
  readonly body: string;
  readonly state: 'OPEN' | 'CLOSED';
  readonly url: string;
  readonly status: TaskStatus;
  readonly tier: TaskTier;
  readonly phase: number;
  readonly agent: AgentKind | null;
  readonly isEpic: boolean;
  readonly branchName: string;
  readonly blockedBy: ReadonlyArray<number>;
  readonly openBlockers: ReadonlyArray<number>;
}

export type NextTaskDecision =
  | { readonly action: 'resume'; readonly task: ClassifiedTask }
  | { readonly action: 'claim'; readonly task: ClassifiedTask }
  | { readonly action: 'idle'; readonly reason: string };

export const PROJECT_TITLE = 'Qrim Agent Roadmap';

export const PM_LABELS: ReadonlyArray<LabelSpec> = [
  {
    name: 'type:epic',
    color: '3e4b9e',
    description: 'Phase or multi-slice parent Epic (not claimed directly by coding agents)',
  },
  {
    name: 'type:task',
    color: 'c2e0c6',
    description: 'Atomic single-PR engineering slice ready for execution',
  },
  {
    name: 'status:backlog',
    color: 'cfd3d7',
    description: 'Unrefined or future-phase work awaiting grooming',
  },
  {
    name: 'status:ready',
    color: '0e8a16',
    description: 'Fully specified atomic slice ready for an agent or contributor to claim',
  },
  {
    name: 'status:in-progress',
    color: 'fbca04',
    description: 'Claimed and actively being implemented in an isolated worktree',
  },
  {
    name: 'status:in-review',
    color: '1d76db',
    description: 'Pull request opened; awaiting CI verification and merge',
  },
  {
    name: 'status:blocked',
    color: 'd93f0b',
    description: 'Blocked on human decision, external dependency, or failed verification',
  },
  {
    name: 'tier:minor',
    color: 'c5def5',
    description: 'Small, isolated, or mechanical slice (routed to OpenCode / flash)',
  },
  {
    name: 'tier:standard',
    color: 'bfdadc',
    description: 'Standard single-module slice (routed to Antigravity default model)',
  },
  {
    name: 'tier:difficult',
    color: '5319e7',
    description: 'Complex architectural, algorithmic, or schema slice (routed to pro subagent)',
  },
  {
    name: 'tier:human',
    color: 'e99695',
    description: 'Discovery interviews, outreach, or external-repo work (skipped by bots)',
  },
  {
    name: 'agent:antigravity',
    color: '0052cc',
    description: 'Assigned to Antigravity Daily Qrim Plan Runner',
  },
  {
    name: 'agent:opencode',
    color: '006b75',
    description: 'Assigned to OpenCode minor-task runner',
  },
  {
    name: 'agent:human',
    color: 'b60205',
    description: 'Assigned to human maintainer',
  },
  { name: 'phase:0', color: 'ededed', description: 'Phase 0: Validation & Foundations' },
  { name: 'phase:1', color: 'd4c5f9', description: 'Phase 1: Single-Player MVP' },
  { name: 'phase:2', color: 'c2e0c6', description: 'Phase 2: Courses & Personal Workspace' },
  { name: 'phase:3', color: 'fef2c0', description: 'Phase 3: Community & Open Corpora' },
  { name: 'phase:4', color: 'bfd4f2', description: 'Phase 4: AI Assistant & MCP' },
  { name: 'phase:5', color: 'f9d0c4', description: 'Phase 5: Plugin Runtime' },
  { name: 'phase:6', color: 'd4c5f9', description: 'Phase 6: Marketplace' },
  { name: 'phase:7', color: 'c5def5', description: 'Phase 7: Pronunciation Lab & Input Library' },
];

export const PM_MILESTONES: ReadonlyArray<MilestoneSpec> = [
  {
    phase: 1,
    title: 'Phase 1: Single-Player MVP',
    description: 'Personal vocabulary, FSRS-6 SRS, loadouts, compose mappings, and offline web MVP',
  },
  {
    phase: 2,
    title: 'Phase 2: Courses & Personal Workspace',
    description:
      'Extended Markdown courses, CEFR can-do competence tree, TipTap notes, and 3-way overlays',
  },
  {
    phase: 3,
    title: 'Phase 3: Community & Open Corpora',
    description: 'Git course PRs, lexicon voting & per-language trust levels, and open corpora',
  },
  {
    phase: 4,
    title: 'Phase 4: AI Assistant & MCP',
    description: 'MCP server, BYOK/Ollama RAG gateway, and provenance-badged lexicon gap-filling',
  },
  {
    phase: 5,
    title: 'Phase 5: Plugin Runtime',
    description: 'Declarative blocks, sandboxed iframe ExercisePlugin v1, and Extism WASM plugins',
  },
  {
    phase: 6,
    title: 'Phase 6: Marketplace',
    description: 'Free/paid course & plugin listings, entitlement gating, and creator payouts',
  },
  {
    phase: 7,
    title: 'Phase 7: Pronunciation Lab & Input Library',
    description: 'IPA articulatory diagrams, HVPT minimal-pair trainer, and graded reader/player',
  },
];

export const STATUS_LABELS: ReadonlyArray<string> = [
  'status:backlog',
  'status:ready',
  'status:in-progress',
  'status:in-review',
  'status:blocked',
];

/** Converts an issue title into a concise kebab-case branch slug. */
export function slugifyIssueTitle(title: string): string {
  const stripped = title.replace(/^\[[^\]]+\]\s*/, '').trim();
  const slug = stripped
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const truncated = slug.slice(0, 42).replace(/-+$/g, '');
  return truncated.length > 0 ? truncated : 'task';
}

/** Builds the canonical feature branch name for an issue. */
export function branchNameForIssue(issueNumber: number, title: string): string {
  return `feat/${issueNumber}-${slugifyIssueTitle(title)}`;
}

/**
 * Extracts blocking issue numbers from either inline `Blocked by: #1, #2` lines
 * or GitHub Issue Form `### Dependencies (Blocked by)` sections.
 */
export function parseBlockedBy(body: string): number[] {
  const ids = new Set<number>();
  const lines = body.split(/\r?\n/);

  let inDependenciesHeading = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (/^#{2,4}\s+dependencies\b/i.test(line)) {
      inDependenciesHeading = true;
      continue;
    }

    if (inDependenciesHeading) {
      if (line.startsWith('#') && /^#{1,4}\s+/.test(line)) {
        inDependenciesHeading = false;
      } else if (line.length > 0) {
        if (!/^(none|n\/a|_no response_|-)$/i.test(line)) {
          for (const match of line.matchAll(/#(\d+)/g)) {
            const parsed = Number.parseInt(match[1] ?? '', 10);
            if (Number.isInteger(parsed) && parsed > 0) {
              ids.add(parsed);
            }
          }
        }
        inDependenciesHeading = false;
        continue;
      }
    }

    const inlineMatch =
      /^(?:[-*]\s*)?(?:\*\*)?(?:blocked by|depends on)(?:\*\*)?\s*:\s*(.+)$/i.exec(line);
    if (inlineMatch?.[1]) {
      const rest = inlineMatch[1].trim();
      if (!/^(none|n\/a|-)$/i.test(rest)) {
        for (const match of rest.matchAll(/#(\d+)/g)) {
          const parsed = Number.parseInt(match[1] ?? '', 10);
          if (Number.isInteger(parsed) && parsed > 0) {
            ids.add(parsed);
          }
        }
      }
    }
  }

  return [...ids].sort((a, b) => a - b);
}

function parseStatusFromLabels(labelNames: ReadonlySet<string>): TaskStatus {
  if (labelNames.has('status:blocked')) return 'blocked';
  if (labelNames.has('status:in-review')) return 'in-review';
  if (labelNames.has('status:in-progress')) return 'in-progress';
  if (labelNames.has('status:ready')) return 'ready';
  return 'backlog';
}

function parseTierFromLabels(labelNames: ReadonlySet<string>): TaskTier {
  if (labelNames.has('tier:human')) return 'human';
  if (labelNames.has('tier:difficult')) return 'difficult';
  if (labelNames.has('tier:minor')) return 'minor';
  return 'standard';
}

function parseAgentFromLabels(labelNames: ReadonlySet<string>): AgentKind | null {
  if (labelNames.has('agent:antigravity')) return 'antigravity';
  if (labelNames.has('agent:opencode')) return 'opencode';
  if (labelNames.has('agent:human')) return 'human';
  return null;
}

function parsePhaseFromLabels(labelNames: ReadonlySet<string>, title: string): number {
  for (let p = 0; p <= 7; p += 1) {
    if (labelNames.has(`phase:${p}`)) {
      return p;
    }
  }
  const titleMatch = /^\[P(\d+)\]/i.exec(title.trim());
  if (titleMatch?.[1]) {
    return Number.parseInt(titleMatch[1], 10);
  }
  return 99;
}

/** Classifies raw GitHub issues with resolved status, tier, phase, and open blocker IDs. */
export function classifyIssues(rawIssues: ReadonlyArray<RawGithubIssue>): ClassifiedTask[] {
  const byNumber = new Map<number, RawGithubIssue>();
  for (const issue of rawIssues) {
    byNumber.set(issue.number, issue);
  }

  return rawIssues
    .map((issue): ClassifiedTask => {
      const labelNames = new Set(issue.labels.map((l) => l.name));
      const blockedBy = parseBlockedBy(issue.body).filter((id) => id !== issue.number);
      const openBlockers = blockedBy.filter((depId) => {
        const dep = byNumber.get(depId);
        // Treat unknown or still-OPEN issue numbers as active blockers so uncreated/open deps stay safe
        return !dep || dep.state === 'OPEN';
      });

      return {
        number: issue.number,
        title: issue.title,
        body: issue.body,
        state: issue.state,
        url: issue.url,
        status: parseStatusFromLabels(labelNames),
        tier: parseTierFromLabels(labelNames),
        phase: parsePhaseFromLabels(labelNames, issue.title),
        agent: parseAgentFromLabels(labelNames),
        isEpic: labelNames.has('type:epic'),
        branchName: branchNameForIssue(issue.number, issue.title),
        blockedBy,
        openBlockers,
      };
    })
    .sort((a, b) => (a.phase !== b.phase ? a.phase - b.phase : a.number - b.number));
}

function tierMatchesAgent(tier: TaskTier, targetAgent: 'antigravity' | 'opencode'): boolean {
  if (targetAgent === 'opencode') {
    return tier === 'minor';
  }
  return tier === 'standard' || tier === 'difficult';
}

/**
 * Deterministically picks the next task for an automated runner:
 * 1. Resumes any OPEN `status:in-progress` issue already owned by `targetAgent`.
 * 2. Claims the lowest-(phase, issueNumber) OPEN `status:ready` non-epic issue matching
 *    `targetAgent`'s tier whose `Blocked by` dependencies are all CLOSED.
 */
export function selectNextTask(
  rawIssues: ReadonlyArray<RawGithubIssue>,
  targetAgent: 'antigravity' | 'opencode',
): NextTaskDecision {
  const tasks = classifyIssues(rawIssues);
  const openTasks = tasks.filter((t) => t.state === 'OPEN' && !t.isEpic && t.tier !== 'human');

  const inProgressForAgent = openTasks
    .filter((t) => t.status === 'in-progress' && t.agent === targetAgent)
    .sort((a, b) => a.number - b.number);
  const existing = inProgressForAgent[0];
  if (existing) {
    return { action: 'resume', task: existing };
  }

  const eligibleReady = openTasks.filter(
    (t) =>
      t.status === 'ready' && tierMatchesAgent(t.tier, targetAgent) && t.openBlockers.length === 0,
  );

  const next = eligibleReady[0];
  if (next) {
    return { action: 'claim', task: next };
  }

  const waitingOnDeps = openTasks.filter(
    (t) =>
      t.status === 'ready' && tierMatchesAgent(t.tier, targetAgent) && t.openBlockers.length > 0,
  );
  const inReviewCount = openTasks.filter(
    (t) => t.status === 'in-review' && tierMatchesAgent(t.tier, targetAgent),
  ).length;

  return {
    action: 'idle',
    reason: `No unblocked ready tasks for ${targetAgent} (${waitingOnDeps.length} waiting on dependencies, ${inReviewCount} in review).`,
  };
}

/** Maps a ClassifiedTask to GitHub Projects v2 single-select option names. */
export function projectFieldValuesForTask(task: ClassifiedTask): {
  readonly Status: string;
  readonly Tier: string;
  readonly Phase: string;
  readonly Agent: string;
} {
  const statusMap: Record<TaskStatus, string> = {
    backlog: 'Backlog',
    ready: 'Ready',
    'in-progress': 'In Progress',
    'in-review': 'In Review',
    blocked: 'Blocked',
  };
  const tierMap: Record<TaskTier, string> = {
    minor: 'Minor',
    standard: 'Standard',
    difficult: 'Difficult',
    human: 'Human',
  };
  const agentMap: Record<AgentKind, string> = {
    antigravity: 'Antigravity',
    opencode: 'OpenCode',
    human: 'Human',
  };
  const defaultAgent: AgentKind =
    task.agent ??
    (task.tier === 'minor' ? 'opencode' : task.tier === 'human' ? 'human' : 'antigravity');

  return {
    Status: task.state === 'CLOSED' ? 'Done' : statusMap[task.status],
    Tier: tierMap[task.tier],
    Phase: task.phase >= 0 && task.phase <= 7 ? `Phase ${task.phase}` : 'Backlog',
    Agent: agentMap[defaultAgent],
  };
}
