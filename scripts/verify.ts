import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';

function parseDotEnvFile(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) {
    return {};
  }
  const parsed: Record<string, string> = {};
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const rawValue = line.slice(eqIndex + 1).trim();
    const unquoted =
      (rawValue.startsWith('"') && rawValue.endsWith('"')) ||
      (rawValue.startsWith("'") && rawValue.endsWith("'"))
        ? rawValue.slice(1, -1)
        : rawValue;
    parsed[key] = unquoted;
  }
  return parsed;
}

function buildVerificationEnv(cwd: string): Record<string, string> {
  const fromExample = parseDotEnvFile(join(cwd, '.env.example'));
  const fromDotEnv = parseDotEnvFile(join(cwd, '.env'));

  const merged: Record<string, string> = {
    DATABASE_URL: 'postgresql://qrim:qrim@localhost:5432/qrim',
    BETTER_AUTH_SECRET: 'qrim-local-dev-secret-minimum-32-characters!!',
    BETTER_AUTH_URL: 'http://localhost:8080',
    CORS_ORIGIN: 'http://localhost:3000',
    ...fromExample,
    ...fromDotEnv,
  };

  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === 'string' && v.length > 0) {
      merged[k] = v;
    }
  }

  // Fallback HOME to /tmp if $HOME/.nuxtrc throws EPERM inside restricted sandboxes
  const home = merged.HOME;
  if (home) {
    try {
      const nuxtrcPath = join(home, '.nuxtrc');
      if (existsSync(nuxtrcPath)) {
        readFileSync(nuxtrcPath);
      }
    } catch {
      merged.HOME = '/tmp';
    }
  }

  return merged;
}

function isTcpOpen(host: string, port: number, timeoutMs = 1200): Promise<boolean> {
  return new Promise((resolvePromise) => {
    const socket = connect({ host, port });
    let settled = false;
    const finish = (ok: boolean): void => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolvePromise(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

async function ensurePostgresReady(cwd: string, env: Record<string, string>): Promise<void> {
  const dbUrl = env.DATABASE_URL ?? 'postgresql://qrim:qrim@localhost:5432/qrim';
  let host = '127.0.0.1';
  let port = 5432;
  try {
    const parsed = new URL(dbUrl);
    host = parsed.hostname || '127.0.0.1';
    port = parsed.port ? Number.parseInt(parsed.port, 10) : 5432;
  } catch {
    // keep default localhost:5432
  }

  if (await isTcpOpen(host, port)) {
    return;
  }

  console.log(
    `[verify] PostgreSQL not reachable on ${host}:${port}; attempting docker compose up -d postgres...`,
  );
  const startProc = Bun.spawnSync(['docker', 'compose', 'up', '-d', 'postgres'], {
    cwd,
    env,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if (startProc.exitCode !== 0) {
    throw new Error(
      `PostgreSQL is not reachable on ${host}:${port} and 'docker compose up -d postgres' failed.`,
    );
  }

  for (let attempt = 1; attempt <= 15; attempt += 1) {
    if (await isTcpOpen(host, port)) {
      return;
    }
    await Bun.sleep(1000);
  }

  throw new Error(`Timed out waiting for PostgreSQL on ${host}:${port}`);
}

function runStep(
  label: string,
  cmd: ReadonlyArray<string>,
  cwd: string,
  env: Record<string, string>,
): void {
  console.log(`\n==> [verify] ${label}`);
  const proc = Bun.spawnSync([...cmd], {
    cwd,
    env,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if (proc.exitCode !== 0) {
    throw new Error(`Verification step "${label}" failed with exit code ${proc.exitCode}`);
  }
}

function checkOasdiffIfInstalled(
  cwd: string,
  env: Record<string, string>,
  allowBreaking: boolean,
): void {
  if (allowBreaking) {
    return;
  }
  const whichProc = Bun.spawnSync(['which', 'oasdiff'], {
    cwd,
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (whichProc.exitCode !== 0) {
    console.log(
      '\n==> [verify] oasdiff not installed locally (breaking-change diff will run in GitHub Actions CI)',
    );
    return;
  }

  const baseSpecProc = Bun.spawnSync(['git', 'show', 'origin/main:apps/api/openapi.json'], {
    cwd,
    env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (baseSpecProc.exitCode !== 0) {
    return;
  }

  const tmpBasePath = '/tmp/qrim-base-openapi.json';
  Bun.write(tmpBasePath, baseSpecProc.stdout);
  runStep(
    'OpenAPI breaking-change check (oasdiff)',
    ['oasdiff', 'breaking', tmpBasePath, 'apps/api/openapi.json'],
    cwd,
    env,
  );
}

async function main(): Promise<void> {
  const cwd = process.cwd();
  const allowBreaking = process.argv.includes('--allow-breaking');
  const skipDb = process.argv.includes('--skip-db');
  const env = buildVerificationEnv(cwd);

  runStep(
    'Regenerate OpenAPI spec & @qrim/client SDK',
    ['bun', 'run', 'openapi:generate'],
    cwd,
    env,
  );
  checkOasdiffIfInstalled(cwd, env, allowBreaking);

  if (!skipDb) {
    await ensurePostgresReady(cwd, env);
    runStep('Apply Drizzle SQL migrations', ['bun', 'run', 'db:migrate'], cwd, env);
  }

  runStep('TypeScript strict check across all workspaces', ['bun', 'run', 'typecheck'], cwd, env);
  runStep('Biome format & lint check', ['bun', 'run', 'lint'], cwd, env);
  runStep('Unit & integration tests', ['bun', 'run', 'test'], cwd, env);

  // If apps/web defines a "test" script (added in Web Foundation slice), run it too
  const webPkgPath = join(cwd, 'apps', 'web', 'package.json');
  if (existsSync(webPkgPath)) {
    const webPkg = JSON.parse(readFileSync(webPkgPath, 'utf8')) as {
      scripts?: Record<string, string>;
    };
    if (webPkg.scripts?.test) {
      runStep(
        'Frontend unit & composable tests (@qrim/web)',
        ['bun', '--filter', '@qrim/web', 'test'],
        cwd,
        env,
      );
    }
  }

  console.log('\n[verify] All verification checks passed.');
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`\n[verify] FAILED: ${msg}`);
  process.exit(1);
});
