import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  type AgentKind,
  type ClassifiedTask,
  PM_LABELS,
  PM_MILESTONES,
  PROJECT_TITLE,
  type RawGithubIssue,
  STATUS_LABELS,
  classifyIssues,
  projectFieldValuesForTask,
  selectNextTask,
} from './pm-core';

const DEFAULT_REPO = 'levkz/qrim';

interface ExecResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

function runSync(cmd: ReadonlyArray<string>, cwd?: string): ExecResult {
  const proc = Bun.spawnSync([...cmd], {
    cwd: cwd ?? process.cwd(),
    stdout: 'pipe',
    stderr: 'pipe',
    env: process.env,
  });
  return {
    exitCode: proc.exitCode,
    stdout: new TextDecoder().decode(proc.stdout).trim(),
    stderr: new TextDecoder().decode(proc.stderr).trim(),
  };
}

function runOrThrow(cmd: ReadonlyArray<string>, cwd?: string): string {
  const res = runSync(cmd, cwd);
  if (res.exitCode !== 0) {
    throw new Error(
      `Command failed (${cmd.join(' ')}): ${res.stderr || res.stdout || `exit ${res.exitCode}`}`,
    );
  }
  return res.stdout;
}

function resolveMainRepoRoot(): string {
  const commonDir = runOrThrow(['git', 'rev-parse', '--git-common-dir']);
  const absCommonDir = resolve(process.cwd(), commonDir);
  return dirname(absCommonDir);
}

function resolveRepoSlug(repoRoot: string): string {
  const envRepo = process.env.QRIM_GITHUB_REPO;
  if (envRepo?.includes('/')) {
    return envRepo;
  }
  const remote = runSync(['git', 'remote', 'get-url', 'origin'], repoRoot);
  if (remote.exitCode === 0) {
    const match = /github\.com[:/]([^/]+\/[^/.]+)(?:\.git)?$/i.exec(remote.stdout);
    if (match?.[1]) {
      return match[1];
    }
  }
  return DEFAULT_REPO;
}

function parseFlag(args: ReadonlyArray<string>, name: string): string | undefined {
  const prefix = `--${name}=`;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg) continue;
    if (arg.startsWith(prefix)) {
      return arg.slice(prefix.length);
    }
    if (arg === `--${name}`) {
      return args[i + 1];
    }
  }
  return undefined;
}

function hasBooleanFlag(args: ReadonlyArray<string>, name: string): boolean {
  return args.includes(`--${name}`);
}

function parseAgentFlag(args: ReadonlyArray<string>): 'antigravity' | 'opencode' {
  const raw = parseFlag(args, 'agent') ?? 'antigravity';
  if (raw === 'antigravity' || raw === 'opencode') {
    return raw;
  }
  throw new Error(`Invalid --agent value "${raw}". Expected "antigravity" or "opencode".`);
}

function fetchAllIssues(repo: string): RawGithubIssue[] {
  const json = runOrThrow([
    'gh',
    'issue',
    'list',
    '--repo',
    repo,
    '--state',
    'all',
    '--limit',
    '200',
    '--json',
    'number,title,body,state,url,labels',
  ]);
  return JSON.parse(json) as RawGithubIssue[];
}

function hasProjectScope(): boolean {
  const status = runSync(['gh', 'auth', 'status']);
  const combined = `${status.stdout}\n${status.stderr}`;
  return /'project'|\bproject\b/i.test(combined) && !/missing required scopes/i.test(combined);
}

interface GraphqlProjectField {
  readonly id: string;
  readonly name: string;
  readonly options?: ReadonlyArray<{ readonly id: string; readonly name: string }>;
}

interface GraphqlProjectInfo {
  readonly id: string;
  readonly number: number;
  readonly url: string;
  readonly fields: ReadonlyMap<string, GraphqlProjectField>;
}

function ghGraphql<T>(query: string, variables: Record<string, string | number> = {}): T {
  const cmd: string[] = ['gh', 'api', 'graphql', '-f', `query=${query}`];
  for (const [key, value] of Object.entries(variables)) {
    if (typeof value === 'number') {
      cmd.push('-F', `${key}=${value}`);
    } else {
      cmd.push('-f', `${key}=${value}`);
    }
  }
  const out = runOrThrow(cmd);
  const parsed = JSON.parse(out) as { data?: T; errors?: ReadonlyArray<{ message: string }> };
  if (parsed.errors && parsed.errors.length > 0) {
    throw new Error(parsed.errors.map((e) => e.message).join('; '));
  }
  if (!parsed.data) {
    throw new Error('Empty GraphQL response from GitHub');
  }
  return parsed.data;
}

function ensureProjectV2(repo: string): GraphqlProjectInfo {
  const [owner, repoName] = repo.split('/');
  if (!owner || !repoName) {
    throw new Error(`Invalid repository slug: ${repo}`);
  }

  const lookup = ghGraphql<{
    user: {
      id: string;
      projectsV2: {
        nodes: ReadonlyArray<{ id: string; number: number; title: string; url: string }>;
      };
    };
    repository: { id: string };
  }>(
    `query($owner: String!, $repo: String!) {
      user(login: $owner) {
        id
        projectsV2(first: 20) {
          nodes { id number title url }
        }
      }
      repository(owner: $owner, name: $repo) { id }
    }`,
    { owner, repo: repoName },
  );

  let projectNode = lookup.user.projectsV2.nodes.find((p) => p.title === PROJECT_TITLE);
  if (!projectNode) {
    const created = ghGraphql<{
      createProjectV2: { projectV2: { id: string; number: number; title: string; url: string } };
    }>(
      `mutation($ownerId: ID!, $title: String!) {
        createProjectV2(input: { ownerId: $ownerId, title: $title }) {
          projectV2 { id number title url }
        }
      }`,
      { ownerId: lookup.user.id, title: PROJECT_TITLE },
    );
    projectNode = created.createProjectV2.projectV2;
  }

  // Link repository to project (ignore if already linked)
  runSync([
    'gh',
    'api',
    'graphql',
    '-f',
    'query=mutation($projectId: ID!, $repositoryId: ID!) { linkProjectV2ToRepository(input: { projectId: $projectId, repositoryId: $repositoryId }) { repository { id } } }',
    '-f',
    `projectId=${projectNode.id}`,
    '-f',
    `repositoryId=${lookup.repository.id}`,
  ]);

  const loadFields = (): Map<string, GraphqlProjectField> => {
    const data = ghGraphql<{
      node: {
        fields: {
          nodes: ReadonlyArray<{
            id?: string;
            name?: string;
            options?: ReadonlyArray<{ id: string; name: string }>;
          }>;
        };
      };
    }>(
      `query($projectId: ID!) {
        node(id: $projectId) {
          ... on ProjectV2 {
            fields(first: 30) {
              nodes {
                ... on ProjectV2Field { id name }
                ... on ProjectV2SingleSelectField { id name options { id name } }
              }
            }
          }
        }
      }`,
      { projectId: projectNode.id },
    );

    const map = new Map<string, GraphqlProjectField>();
    for (const f of data.node.fields.nodes) {
      if (f.id && f.name) {
        map.set(f.name, {
          id: f.id,
          name: f.name,
          ...(f.options !== undefined ? { options: f.options } : {}),
        });
      }
    }
    return map;
  };

  let fields = loadFields();

  const desiredSingleSelects: ReadonlyArray<{
    name: string;
    options: ReadonlyArray<{ name: string; color: string; description: string }>;
  }> = [
    {
      name: 'Tier',
      options: [
        { name: 'Minor', color: 'BLUE', description: 'OpenCode / flash' },
        { name: 'Standard', color: 'GREEN', description: 'Antigravity default model' },
        { name: 'Difficult', color: 'PURPLE', description: 'Antigravity pro subagent' },
        { name: 'Human', color: 'RED', description: 'Human discovery or external task' },
      ],
    },
    {
      name: 'Phase',
      options: [
        { name: 'Phase 0', color: 'GRAY', description: 'Validation & Foundations' },
        { name: 'Phase 1', color: 'PURPLE', description: 'Single-Player MVP' },
        { name: 'Phase 2', color: 'GREEN', description: 'Courses & Personal Workspace' },
        { name: 'Phase 3', color: 'YELLOW', description: 'Community & Open Corpora' },
        { name: 'Phase 4', color: 'BLUE', description: 'AI Assistant & MCP' },
        { name: 'Phase 5', color: 'ORANGE', description: 'Plugin Runtime' },
        { name: 'Phase 6', color: 'PINK', description: 'Marketplace' },
        { name: 'Phase 7', color: 'BLUE', description: 'Pronunciation Lab & Input Library' },
        { name: 'Backlog', color: 'GRAY', description: 'Unscheduled' },
      ],
    },
    {
      name: 'Agent',
      options: [
        { name: 'Antigravity', color: 'BLUE', description: 'Daily Qrim Plan Runner' },
        { name: 'OpenCode', color: 'GREEN', description: 'OpenCode minor runner' },
        { name: 'Human', color: 'RED', description: 'Human maintainer' },
      ],
    },
  ];

  let createdAnyField = false;
  for (const spec of desiredSingleSelects) {
    if (!fields.has(spec.name)) {
      const inlineOptions = spec.options
        .map(
          (o) =>
            `{ name: ${JSON.stringify(o.name)}, color: ${o.color}, description: ${JSON.stringify(o.description)} }`,
        )
        .join(', ');
      ghGraphql(
        `mutation($projectId: ID!) {
          createProjectV2Field(input: {
            projectId: $projectId,
            dataType: SINGLE_SELECT,
            name: ${JSON.stringify(spec.name)},
            singleSelectOptions: [${inlineOptions}]
          }) {
            projectV2Field { ... on ProjectV2SingleSelectField { id name } }
          }
        }`,
        { projectId: projectNode.id },
      );
      createdAnyField = true;
    }
  }

  // Ensure Status single-select has Backlog, Ready, In Progress, In Review, Blocked, Done
  const statusField = fields.get('Status');
  const desiredStatuses = [
    { name: 'Backlog', color: 'GRAY', description: 'Unrefined or future phase' },
    { name: 'Ready', color: 'GREEN', description: 'Atomic task ready to claim' },
    { name: 'In Progress', color: 'YELLOW', description: 'Actively in worktree' },
    { name: 'In Review', color: 'BLUE', description: 'PR opened and awaiting CI' },
    { name: 'Blocked', color: 'RED', description: 'Blocked on human or failing gate' },
    { name: 'Done', color: 'PURPLE', description: 'Merged and completed' },
  ];
  if (statusField) {
    const existingNames = new Set((statusField.options ?? []).map((o) => o.name));
    const missing = desiredStatuses.some((d) => !existingNames.has(d.name));
    if (missing) {
      const inlineStatusOpts = desiredStatuses
        .map(
          (o) =>
            `{ name: ${JSON.stringify(o.name)}, color: ${o.color}, description: ${JSON.stringify(o.description)} }`,
        )
        .join(', ');
      runSync([
        'gh',
        'api',
        'graphql',
        '-f',
        `query=mutation($fieldId: ID!) { updateProjectV2Field(input: { fieldId: $fieldId, name: "Status", singleSelectOptions: [${inlineStatusOpts}] }) { projectV2Field { ... on ProjectV2SingleSelectField { id } } } }`,
        '-f',
        `fieldId=${statusField.id}`,
      ]);
      createdAnyField = true;
    }
  }

  if (createdAnyField) {
    fields = loadFields();
  }

  return {
    id: projectNode.id,
    number: projectNode.number,
    url: projectNode.url,
    fields,
  };
}

function syncTaskToProjectV2(
  repo: string,
  project: GraphqlProjectInfo,
  task: ClassifiedTask,
): void {
  const [owner, repoName] = repo.split('/');
  if (!owner || !repoName) return;

  const issueNode = ghGraphql<{ repository: { issue: { id: string } | null } }>(
    `query($owner: String!, $repo: String!, $number: Int!) {
      repository(owner: $owner, name: $repo) {
        issue(number: $number) { id }
      }
    }`,
    { owner, repo: repoName, number: task.number },
  );
  const contentId = issueNode.repository.issue?.id;
  if (!contentId) return;

  const added = ghGraphql<{ addProjectV2ItemById: { item: { id: string } } }>(
    `mutation($projectId: ID!, $contentId: ID!) {
      addProjectV2ItemById(input: { projectId: $projectId, contentId: $contentId }) {
        item { id }
      }
    }`,
    { projectId: project.id, contentId },
  );
  const itemId = added.addProjectV2ItemById.item.id;
  const desiredValues = projectFieldValuesForTask(task);

  for (const [fieldName, optionName] of Object.entries(desiredValues)) {
    const field = project.fields.get(fieldName);
    const option = field?.options?.find((o) => o.name.toLowerCase() === optionName.toLowerCase());
    if (!field || !option) continue;

    ghGraphql(
      `mutation($projectId: ID!, $itemId: ID!, $fieldId: ID!, $optionId: String!) {
        updateProjectV2ItemFieldValue(input: {
          projectId: $projectId,
          itemId: $itemId,
          fieldId: $fieldId,
          value: { singleSelectOptionId: $optionId }
        }) {
          projectV2Item { id }
        }
      }`,
      {
        projectId: project.id,
        itemId,
        fieldId: field.id,
        optionId: option.id,
      },
    );
  }
}

function trySyncSingleIssueToProject(repo: string, issueNumber: number): void {
  if (!hasProjectScope()) {
    return;
  }
  try {
    const project = ensureProjectV2(repo);
    const tasks = classifyIssues(fetchAllIssues(repo));
    const target = tasks.find((t) => t.number === issueNumber);
    if (target) {
      syncTaskToProjectV2(repo, project, target);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[pm] Non-fatal Projects v2 sync warning: ${msg}`);
  }
}

function cmdSetupGithub(repo: string): void {
  console.log(`[pm] Configuring repository merge settings on ${repo}...`);
  runOrThrow([
    'gh',
    'api',
    '-X',
    'PATCH',
    `repos/${repo}`,
    '-F',
    'allow_auto_merge=true',
    '-F',
    'allow_squash_merge=true',
    '-F',
    'delete_branch_on_merge=true',
  ]);

  console.log(`[pm] Syncing ${PM_LABELS.length} standardized labels...`);
  for (const label of PM_LABELS) {
    runOrThrow([
      'gh',
      'label',
      'create',
      label.name,
      '--repo',
      repo,
      '--color',
      label.color,
      '--description',
      label.description,
      '--force',
    ]);
  }

  console.log(`[pm] Syncing ${PM_MILESTONES.length} phase milestones...`);
  const existingJson = runOrThrow(['gh', 'api', `repos/${repo}/milestones?state=all&per_page=100`]);
  const existingMilestones = JSON.parse(existingJson) as ReadonlyArray<{
    number: number;
    title: string;
  }>;
  const existingTitles = new Set(existingMilestones.map((m) => m.title));

  for (const ms of PM_MILESTONES) {
    if (!existingTitles.has(ms.title)) {
      runOrThrow([
        'gh',
        'api',
        '-X',
        'POST',
        `repos/${repo}/milestones`,
        '-f',
        `title=${ms.title}`,
        '-f',
        `description=${ms.description}`,
      ]);
    }
  }

  if (hasProjectScope()) {
    const project = ensureProjectV2(repo);
    console.log(`[pm] GitHub Project v2 ready: ${project.url}`);
  } else {
    console.log(
      "[pm] Repository settings, labels, and milestones configured. Note: gh token currently lacks 'project' scope; run 'gh auth refresh -h github.com -s project && bun run pm:sync-project' anytime to initialize the GitHub Projects v2 board.",
    );
  }
}

function cmdSyncProject(repo: string): void {
  if (!hasProjectScope()) {
    throw new Error(
      "GitHub CLI token is missing 'project' scope. Run: gh auth refresh -h github.com -s project",
    );
  }
  const project = ensureProjectV2(repo);
  const tasks = classifyIssues(fetchAllIssues(repo)).filter(
    (t) => !(t.isEpic && t.state === 'CLOSED'),
  );
  console.log(`[pm] Syncing ${tasks.length} issues to ${PROJECT_TITLE} (${project.url})...`);
  for (const task of tasks) {
    syncTaskToProjectV2(repo, project, task);
  }
  console.log(`[pm] Synced ${tasks.length} items to ${project.url}`);
}

function cmdList(repo: string, args: ReadonlyArray<string>): void {
  const tasks = classifyIssues(fetchAllIssues(repo)).filter((t) => t.state === 'OPEN');
  if (hasBooleanFlag(args, 'json')) {
    console.log(JSON.stringify(tasks, null, 2));
    return;
  }

  if (tasks.length === 0) {
    console.log('No open issues.');
    return;
  }

  for (const t of tasks) {
    const kind = t.isEpic ? 'EPIC' : t.tier.toUpperCase();
    const blockers =
      t.openBlockers.length > 0
        ? ` [blocked by ${t.openBlockers.map((n) => `#${n}`).join(', ')}]`
        : '';
    const owner = t.agent ? ` (${t.agent})` : '';
    console.log(
      `#${String(t.number).padEnd(3)} [P${t.phase}] [${kind}] [${t.status}${owner}] ${t.title}${blockers}`,
    );
  }
}

function worktreePathForIssue(repoRoot: string, issueNumber: number): string {
  return join(repoRoot, '.worktrees', `issue-${issueNumber}`);
}

function cmdNext(repoRoot: string, repo: string, args: ReadonlyArray<string>): void {
  const targetAgent = parseAgentFlag(args);
  const decision = selectNextTask(fetchAllIssues(repo), targetAgent);

  if (hasBooleanFlag(args, 'json')) {
    if (decision.action === 'idle') {
      console.log(JSON.stringify(decision, null, 2));
    } else {
      console.log(
        JSON.stringify(
          {
            action: decision.action,
            issueNumber: decision.task.number,
            title: decision.task.title,
            tier: decision.task.tier,
            phase: decision.task.phase,
            branchName: decision.task.branchName,
            worktreePath: worktreePathForIssue(repoRoot, decision.task.number),
            url: decision.task.url,
          },
          null,
          2,
        ),
      );
    }
    return;
  }

  if (decision.action === 'idle') {
    console.log(`[pm] IDLE: ${decision.reason}`);
    return;
  }

  console.log(
    `[pm] ${decision.action.toUpperCase()} #${decision.task.number} (${decision.task.tier}): ${decision.task.title}`,
  );
  console.log(`     Branch:   ${decision.task.branchName}`);
  console.log(`     Worktree: ${worktreePathForIssue(repoRoot, decision.task.number)}`);
}

function setIssueStatusLabels(
  repo: string,
  issueNumber: number,
  newStatus: 'status:ready' | 'status:in-progress' | 'status:in-review' | 'status:blocked',
  agent?: AgentKind,
): void {
  const editCmd: string[] = ['gh', 'issue', 'edit', String(issueNumber), '--repo', repo];
  for (const label of STATUS_LABELS) {
    if (label !== newStatus) {
      editCmd.push('--remove-label', label);
    }
  }
  editCmd.push('--add-label', newStatus);
  if (agent) {
    editCmd.push('--add-label', `agent:${agent}`);
  }
  runOrThrow(editCmd);
  trySyncSingleIssueToProject(repo, issueNumber);
}

function cmdClaim(repoRoot: string, repo: string, args: ReadonlyArray<string>): void {
  const numRaw = args[0];
  const issueNumber = Number.parseInt(numRaw ?? '', 10);
  if (!Number.isInteger(issueNumber) || issueNumber <= 0) {
    throw new Error('Usage: bun run pm:claim <issueNumber> [--agent=antigravity|opencode]');
  }
  const targetAgent = parseAgentFlag(args);
  const force = hasBooleanFlag(args, 'force');

  const tasks = classifyIssues(fetchAllIssues(repo));
  const task = tasks.find((t) => t.number === issueNumber);
  if (!task) {
    throw new Error(`Issue #${issueNumber} not found in ${repo}`);
  }
  if (task.state !== 'OPEN') {
    throw new Error(`Issue #${issueNumber} is already CLOSED`);
  }
  if (task.isEpic) {
    throw new Error(`Issue #${issueNumber} is a parent Epic; claim an atomic child task instead.`);
  }
  if (!force && task.openBlockers.length > 0) {
    throw new Error(
      `Issue #${issueNumber} is still blocked by open issue(s): ${task.openBlockers.map((n) => `#${n}`).join(', ')}`,
    );
  }

  setIssueStatusLabels(repo, issueNumber, 'status:in-progress', targetAgent);

  const worktreesDir = join(repoRoot, '.worktrees');
  mkdirSync(worktreesDir, { recursive: true });
  const wtPath = worktreePathForIssue(repoRoot, issueNumber);

  runSync(['git', 'fetch', 'origin', 'main'], repoRoot);
  runSync(['git', 'worktree', 'prune'], repoRoot);

  if (!existsSync(wtPath)) {
    const baseRef =
      runSync(['git', 'rev-parse', '--verify', 'origin/main'], repoRoot).exitCode === 0
        ? 'origin/main'
        : 'main';
    const remoteBranchExists =
      runSync(['git', 'ls-remote', '--exit-code', '--heads', 'origin', task.branchName], repoRoot)
        .exitCode === 0;

    if (remoteBranchExists) {
      runSync(['git', 'fetch', 'origin', task.branchName], repoRoot);
      runOrThrow(
        ['git', 'worktree', 'add', '-B', task.branchName, wtPath, `origin/${task.branchName}`],
        repoRoot,
      );
    } else {
      runOrThrow(['git', 'worktree', 'add', '-B', task.branchName, wtPath, baseRef], repoRoot);
    }
  }

  // Bootstrap .env and workspace dependencies inside the isolated worktree
  const targetEnv = join(wtPath, '.env');
  if (!existsSync(targetEnv)) {
    const rootEnv = join(repoRoot, '.env');
    const exampleEnv = join(wtPath, '.env.example');
    if (existsSync(rootEnv)) {
      copyFileSync(rootEnv, targetEnv);
    } else if (existsSync(exampleEnv)) {
      copyFileSync(exampleEnv, targetEnv);
    }
  }

  runOrThrow(['bun', 'install'], wtPath);

  console.log(
    JSON.stringify(
      {
        claimed: true,
        issueNumber: task.number,
        title: task.title,
        tier: task.tier,
        agent: targetAgent,
        branchName: task.branchName,
        worktreePath: wtPath,
      },
      null,
      2,
    ),
  );
}

function removeWorktreeSafely(repoRoot: string, wtPath: string): void {
  if (!existsSync(wtPath)) return;
  if (process.cwd().startsWith(wtPath)) {
    process.chdir(repoRoot);
  }
  runSync(['git', 'worktree', 'remove', '--force', wtPath], repoRoot);
  runSync(['git', 'worktree', 'prune'], repoRoot);
}

function cmdPr(repoRoot: string, repo: string, args: ReadonlyArray<string>): void {
  const numRaw = args[0];
  const issueNumber = Number.parseInt(numRaw ?? '', 10);
  if (!Number.isInteger(issueNumber) || issueNumber <= 0) {
    throw new Error('Usage: bun run pm:pr <issueNumber> [--title="..."] [--summary="..."]');
  }

  const tasks = classifyIssues(fetchAllIssues(repo));
  const task = tasks.find((t) => t.number === issueNumber);
  if (!task) {
    throw new Error(`Issue #${issueNumber} not found in ${repo}`);
  }

  const wtPath = worktreePathForIssue(repoRoot, issueNumber);
  const workingDir = existsSync(wtPath) ? wtPath : process.cwd();

  const dirty = runOrThrow(['git', 'status', '--porcelain'], workingDir);
  if (dirty.length > 0) {
    throw new Error(
      `Worktree ${workingDir} has uncommitted changes. Stage and commit all changes before running pm:pr:\n${dirty}`,
    );
  }

  const currentBranch = runOrThrow(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], workingDir);
  if (currentBranch === 'main') {
    throw new Error('Refusing to open a PR from branch "main"; expected an issue feature branch.');
  }

  runOrThrow(['git', 'push', '-u', 'origin', currentBranch], workingDir);

  const prTitle = parseFlag(args, 'title') ?? task.title;
  const summary =
    parseFlag(args, 'summary') ??
    'Automated slice implementation verified locally via `bun run verify`.';

  const existingPrJson = runOrThrow([
    'gh',
    'pr',
    'list',
    '--repo',
    repo,
    '--head',
    currentBranch,
    '--state',
    'open',
    '--json',
    'number,url',
  ]);
  const existingPrs = JSON.parse(existingPrJson) as ReadonlyArray<{ number: number; url: string }>;

  let prNumber: number;
  let prUrl: string;
  if (existingPrs[0]) {
    prNumber = existingPrs[0].number;
    prUrl = existingPrs[0].url;
  } else {
    const body = [
      `Closes #${issueNumber}`,
      '',
      '## Summary',
      summary,
      '',
      '## Verification',
      '- `bun run verify` (`openapi:generate`, `db:migrate`, `typecheck`, `lint`, `test`) passed locally.',
    ].join('\n');

    prUrl = runOrThrow([
      'gh',
      'pr',
      'create',
      '--repo',
      repo,
      '--base',
      'main',
      '--head',
      currentBranch,
      '--title',
      prTitle,
      '--body',
      body,
    ]);
    const prViewJson = runOrThrow([
      'gh',
      'pr',
      'view',
      prUrl,
      '--repo',
      repo,
      '--json',
      'number,url',
    ]);
    const parsedPr = JSON.parse(prViewJson) as { number: number; url: string };
    prNumber = parsedPr.number;
    prUrl = parsedPr.url;
  }

  setIssueStatusLabels(repo, issueNumber, 'status:in-review');

  // Enable GitHub auto-merge; if main lacks branch-protection rulesets, wait for CI checks and merge once green
  const autoMergeRes = runSync([
    'gh',
    'pr',
    'merge',
    String(prNumber),
    '--repo',
    repo,
    '--auto',
    '--squash',
    '--delete-branch',
  ]);

  let mergeState = 'auto-merge-queued';
  if (autoMergeRes.exitCode !== 0) {
    console.log(
      `[pm] Branch protection auto-merge queue not active (${autoMergeRes.stderr || autoMergeRes.stdout}); waiting for GitHub Actions CI checks on PR #${prNumber}...`,
    );
    // Brief pause for GitHub Actions workflow registration
    Bun.sleepSync(4000);
    const checksRes = runSync([
      'gh',
      'pr',
      'checks',
      String(prNumber),
      '--repo',
      repo,
      '--watch',
      '--interval',
      '5',
    ]);
    if (checksRes.exitCode !== 0) {
      setIssueStatusLabels(repo, issueNumber, 'status:blocked');
      runSync([
        'gh',
        'issue',
        'comment',
        String(issueNumber),
        '--repo',
        repo,
        '--body',
        `Automated PR ${prUrl} failed GitHub Actions CI checks and was not merged. Marking \`status:blocked\` for inspection.`,
      ]);
      throw new Error(`CI checks failed on PR #${prNumber} (${prUrl})`);
    }

    runOrThrow([
      'gh',
      'pr',
      'merge',
      String(prNumber),
      '--repo',
      repo,
      '--squash',
      '--delete-branch',
    ]);
    mergeState = 'merged';
    trySyncSingleIssueToProject(repo, issueNumber);
  }

  removeWorktreeSafely(repoRoot, wtPath);
  runSync(['git', 'fetch', 'origin', 'main'], repoRoot);
  if (mergeState === 'merged') {
    runSync(['git', 'merge', '--ff-only', 'origin/main'], repoRoot);
  }

  console.log(
    JSON.stringify(
      {
        issueNumber,
        prNumber,
        prUrl,
        mergeState,
      },
      null,
      2,
    ),
  );
}

function cmdBlock(repoRoot: string, repo: string, args: ReadonlyArray<string>): void {
  const numRaw = args[0];
  const issueNumber = Number.parseInt(numRaw ?? '', 10);
  const reason = parseFlag(args, 'reason');
  if (!Number.isInteger(issueNumber) || issueNumber <= 0 || !reason) {
    throw new Error('Usage: bun run pm:block <issueNumber> --reason="Exact blocker details"');
  }

  runOrThrow([
    'gh',
    'issue',
    'comment',
    String(issueNumber),
    '--repo',
    repo,
    '--body',
    `### Automated Agent Blocker\n\n${reason}`,
  ]);
  setIssueStatusLabels(repo, issueNumber, 'status:blocked');

  const wtPath = worktreePathForIssue(repoRoot, issueNumber);
  removeWorktreeSafely(repoRoot, wtPath);
  console.log(`[pm] Marked #${issueNumber} as status:blocked and cleaned up worktree.`);
}

function main(): void {
  const [, , subcommand, ...rest] = process.argv;
  const repoRoot = resolveMainRepoRoot();
  const repo = resolveRepoSlug(repoRoot);

  switch (subcommand) {
    case 'setup-github':
      cmdSetupGithub(repo);
      break;
    case 'sync-project':
      cmdSyncProject(repo);
      break;
    case 'list':
      cmdList(repo, rest);
      break;
    case 'next':
      cmdNext(repoRoot, repo, rest);
      break;
    case 'claim':
      cmdClaim(repoRoot, repo, rest);
      break;
    case 'pr':
      cmdPr(repoRoot, repo, rest);
      break;
    case 'block':
      cmdBlock(repoRoot, repo, rest);
      break;
    default:
      console.error(
        'Usage: bun run scripts/pm.ts <setup-github|sync-project|list|next|claim|pr|block> [options]',
      );
      process.exit(1);
  }
}

main();
