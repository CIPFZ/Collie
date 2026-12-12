import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AUDIT_EXIT, runIdAt } from '../src/cli.js';
import type { FetchLike } from '../src/ci.js';
import { loadConfig, parseConfig } from '../src/config.js';
import { git, log } from '../src/git.js';
import { EVENTS_FILE_NAME, RUNS_RELATIVE_DIR } from '../src/journal.js';
import { REVIEWER_STREAM_FILE_NAME } from '../src/run.js';
import { FakeRunner } from '../src/runner/fake.js';
import {
  BATCH,
  fooledReviewerScene,
  honestClaims,
  Sandbox,
  workerScene,
} from './support/sandbox.js';
import { templateConfig } from './support/template-config.js';

const repoRoot = join(import.meta.dirname, '..');

describe('cli: init template', () => {
  it('template with name and repo passes schema validation', () => {
    const text = readFileSync(join(repoRoot, 'templates', 'collie.toml'), 'utf8')
      .replace('"{{name}}"', '"test-project"')
      .replace('"{{repo}}"', '"https://github.com/test-org/test-project"');
    expect(() => parseConfig(text, 'template')).not.toThrow();
  });
});

describe('cli: run ids', () => {
  it('derives a path-safe run id from the clock', () => {
    expect(runIdAt(new Date('2026-10-19T11:46:06.789Z'))).toBe('r-20261019114606');
  });
});

describe('cli: init, show and the R2 commits', () => {
  let box: Sandbox;

  beforeEach(async () => {
    box = await Sandbox.create();
  });

  afterEach(() => {
    box.dispose();
  });

  it('init refuses to overwrite an existing collie.toml', async () => {
    expect(await box.cli(['init'], undefined)).toBe(1);
    expect(box.output.join('')).toContain('already exists');
  });

  it('init derives the repo from an SSH origin and keeps .gitignore entries unique', async () => {
    await git(box.root, ['remote', 'set-url', 'origin', 'git@github.com:Acme/widgets.git']);
    expect(await box.cli(['init', '--force', '--name', 'widgets'], undefined)).toBe(0);
    const config = loadConfig(box.root);
    expect(config.project).toEqual({ name: 'widgets', repo: 'https://github.com/Acme/widgets' });
    expect(config.limits).toEqual(templateConfig().limits);
    expect(
      box
        .read('.gitignore')
        .split('\n')
        .filter((l) => l === '.collie/runs/'),
    ).toHaveLength(1);
  });

  it('init asks for --repo when origin is not GitHub', async () => {
    await git(box.root, ['remote', 'set-url', 'origin', 'https://gitlab.example/a/b.git']);
    expect(await box.cli(['init', '--force'], undefined)).toBe(1);
    expect(box.output.join('')).toContain('pass --repo <url>');
  });

  // SPEC 16.50: box.root already carries AGENT-* files for the roles, so these
  // tests use a fresh repository under box.dir as the init target.
  const MANUALS = ['AGENT-worker.md', 'AGENT-tester.md', 'AGENT-reviewer.md'];
  const INIT_ARGS = ['init', '--repo', 'https://github.com/acme/widgets', '--name', 'widgets'];

  async function freshRepo(name: string): Promise<string> {
    const dir = join(box.dir, name);
    mkdirSync(dir);
    await git(dir, ['init', '-q']);
    return dir;
  }

  function agentFiles(dir: string): string[] {
    return readdirSync(dir).filter((f) => f.startsWith('AGENT-'));
  }

  it('init copies the manuals from manualsDir, not from the Collie root (SPEC 16.50, v046-b78)', async () => {
    const target = await freshRepo('own-source');
    const manualsDir = join(box.dir, 'manuals');
    mkdirSync(manualsDir);
    for (const m of MANUALS) {
      writeFileSync(join(manualsDir, m), `# ${m} written by this test\n\nnot the Collie copy\n`);
      expect(readFileSync(join(manualsDir, m)).equals(readFileSync(join(repoRoot, m)))).toBe(false);
    }
    expect(await box.cli(INIT_ARGS, undefined, { cwd: target, manualsDir })).toBe(0);
    for (const m of MANUALS) {
      expect(readFileSync(join(target, m)).equals(readFileSync(join(manualsDir, m)))).toBe(true);
    }
  });

  it('init names every missing manual, one line each, and writes nothing (SPEC 16.50, v046-b78)', async () => {
    const target = await freshRepo('two-missing');
    const manualsDir = join(box.dir, 'manuals');
    mkdirSync(manualsDir);
    writeFileSync(join(manualsDir, 'AGENT-worker.md'), '# worker\n');
    expect(await box.cli(INIT_ARGS, undefined, { cwd: target, manualsDir })).toBe(1);
    const reported = box.output
      .join('')
      .split('\n')
      .filter((l) => MANUALS.some((m) => l.includes(m)));
    expect(reported).toHaveLength(2);
    expect(reported.filter((l) => l.includes('AGENT-tester.md'))).toHaveLength(1);
    expect(reported.filter((l) => l.includes('AGENT-reviewer.md'))).toHaveLength(1);
    expect(reported.some((l) => l.includes('AGENT-worker.md'))).toBe(false);
    expect(existsSync(join(target, '.collie'))).toBe(false);
    expect(existsSync(join(target, '.gitignore'))).toBe(false);
    expect(agentFiles(target)).toEqual([]);
  });

  it('init writes no manual on the paths that write nothing (SPEC 16.50, v046-b78)', async () => {
    // Path 1: .collie/collie.toml exists and --force is not given.
    const existing = await freshRepo('has-config');
    mkdirSync(join(existing, '.collie'));
    const config = '# an existing config, left as is\n';
    writeFileSync(join(existing, '.collie', 'collie.toml'), config);
    expect(await box.cli(INIT_ARGS, undefined, { cwd: existing })).toBe(1);
    expect(box.output.join('')).toContain('already exists');
    expect(readFileSync(join(existing, '.collie', 'collie.toml'), 'utf8')).toBe(config);
    expect(agentFiles(existing)).toEqual([]);

    // Path 2: origin is not a GitHub URL and --repo is not given.
    box.output.length = 0;
    const gitlab = await freshRepo('gitlab-origin');
    await git(gitlab, ['remote', 'add', 'origin', 'https://gitlab.example/a/b.git']);
    expect(await box.cli(['init', '--name', 'widgets'], undefined, { cwd: gitlab })).toBe(1);
    expect(box.output.join('')).toContain('pass --repo <url>');
    expect(agentFiles(gitlab)).toEqual([]);
  });

  it('show prints acceptance commands in their parsed form', async () => {
    expect(await box.cli(['show', BATCH], undefined)).toBe(0);
    const shown = box.output.join('');
    expect(shown).toContain('acceptance commands (parsed, run these verbatim):');
    expect(shown).toContain('   sh run-tests.sh');
    expect(shown).toContain('== report.md ==\n(none)');
  });

  it('show rejects an unknown batch with exit 1', async () => {
    expect(await box.cli(['show', 'v99-b99'], undefined)).toBe(1);
  });

  it('show prints scenarios and interfaces when the batch has them', async () => {
    // Replace the sandbox backlog with one that has scenarios and interfaces.
    const backlogWithScenarios = [
      '# backlog',
      '',
      '## 队列总览',
      '',
      '| 优先级 | 批次 | 标题 | 依赖 | 状态 |',
      '|---|---|---|---|---|',
      `| 1 | ${BATCH} | 示例功能 | — | running |`,
      '',
      `## ${BATCH} 示例功能`,
      '',
      '优先级：1　依赖：无',
      '',
      '条目：',
      '1. 实现 feature.txt 并补测试',
      '',
      '验收标准：',
      '',
      '| 说明 | 命令 | 期望 |',
      '|---|---|---|',
      '| 全部测试通过 | `sh run-tests.sh` | exit 0 |',
      '| 功能文件存在 | `test -f feature.txt` | exit 0 |',
      '',
      '情形：',
      '- S1 [新] 新增行为 A',
      '- K1 [保持] 现有行为不变',
      '',
      '接口：',
      '- src/feature.ts exportName',
    ].join('\n');
    box.write('docs/backlog.md', backlogWithScenarios);
    expect(await box.cli(['show', BATCH], undefined)).toBe(0);
    const shown = box.output.join('');
    expect(shown).toContain('S1');
    expect(shown).toContain('新');
    expect(shown).toContain('新增行为 A');
    expect(shown).toContain('K1');
    expect(shown).toContain('保持');
    expect(shown).toContain('现有行为不变');
    expect(shown).toContain('src/feature.ts exportName');
  });

  it('run commits the task envelope before the worker and verdict + progress after', async () => {
    const before = (await git(box.root, ['rev-parse', 'HEAD'])).trim();
    const r = new FakeRunner([
      workerScene(box, { passing: 2, failing: 0, push: true, claims: honestClaims(2, true) }),
      fooledReviewerScene(box),
    ]);
    expect(await box.run(r)).toBe(0);
    const subjects = (await log(box.root, before, 'HEAD')).map((c) => c.subject);
    expect(subjects).toEqual([
      `docs: issue ${BATCH} task envelope`,
      'feat: add feature with tests',
      `report(collie): ${BATCH}`,
      `progress: ${BATCH} PASS`,
    ]);
    expect(
      (await git(box.root, ['show', '--name-only', '--format=', 'HEAD'])).trim().split('\n').sort(),
    ).toEqual([`.collie/batches/${BATCH}/verdict.md`, 'docs/progress.md']);
  });

  it('run keeps the hand-written part of docs/progress.md', async () => {
    const r = new FakeRunner([
      workerScene(box, { passing: 2, failing: 0, push: true, claims: honestClaims(2, true) }),
      fooledReviewerScene(box),
    ]);
    await box.run(r);
    const progress = box.read('docs/progress.md');
    expect(progress.startsWith('# 进度\n\n人工维护的内容，Collie 不得改动。\n')).toBe(true);
    expect(progress).toContain(`### ${BATCH} · r-20261019120000 · PASS`);
  });

  it('run --runner fake uses an unscripted fake that fails loudly (wiring check)', async () => {
    expect(await box.cli(['run', BATCH, '--runner', 'fake'], undefined)).toBe(20);
    expect(box.events().find((e) => e.event === 'worker.crashed')).toMatchObject({
      error: expect.stringContaining('script exhausted') as unknown,
    });
  });

  it('escalation path summary does not print "rule 0:" (v03-b03-fix)', async () => {
    // A worker that produces no report triggers the escalation path.
    const r = new FakeRunner([{ result: { exitCode: 0 } }]);
    const code = await box.run(r);
    expect(code).toBe(20);
    const output = box.output.join('');
    // Must NOT contain "rule 0:" in the summary line.
    expect(output).not.toContain('rule 0:');
    // Must contain the new "上报：无 report" format.
    expect(output).toContain('上报：无 report');
  });

  it('run rejects an unknown --runner', async () => {
    expect(await box.cli(['run', BATCH, '--runner', 'gpt'], undefined)).toBe(1);
    expect(box.output.join('')).toContain('unknown runner "gpt"');
  });

  it('smoke succeeds with a fake runner that returns a RunResult', async () => {
    const r = new FakeRunner([
      {
        result: {
          exitCode: 0,
          sessionId: 'smoke-session',
          usage: { inputTokens: 100, outputTokens: 50 },
        },
      },
    ]);
    expect(await box.cli(['smoke'], r)).toBe(0);
    const output = box.output.join('');
    expect(output).toContain('smoke ok');
    expect(output).toContain('exitCode=0');
    expect(output).toContain('sessionId=smoke-session');
    expect(output).toContain('usage=');
  });

  it('smoke returns exit 1 when the runner throws', async () => {
    const r = new FakeRunner([{ error: new Error('cannot connect') }]);
    expect(await box.cli(['smoke'], r)).toBe(1);
    const output = box.output.join('');
    expect(output).toContain('smoke failed');
    expect(output).toContain('cannot connect');
  });

  it('smoke exits 1 when the runner returns a non-zero exit code', async () => {
    // SPEC 14.33: non-zero exitCode → stderr "smoke failed: exitCode=1",
    // no "smoke ok", CI is never queried.
    let ciQueried = false;
    const fetchSpy: FetchLike = (...args) => {
      ciQueried = true;
      return box.fetch(...args);
    };
    const r = new FakeRunner([
      { expectRole: 'worker', result: { exitCode: 1, stopReason: 'error' as const } },
    ]);
    const code = await box.cli(['smoke'], r, { fetch: fetchSpy });
    expect(code).toBe(1);
    const output = box.output.join('');
    expect(output).toContain('smoke failed: exitCode=1');
    expect(output).not.toContain('smoke ok');
    expect(ciQueried).toBe(false);
  });
});

describe('cli: audit reviewer tool whitelist (SPEC 11.2 v03-b02)', () => {
  let box: Sandbox;

  beforeEach(async () => {
    box = await Sandbox.create();
  });

  afterEach(() => {
    box.dispose();
  });

  const RUN_ID = 'r-20261019120000';

  /** Write a reviewer.stream.ndjson with the given lines as raw JSON. */
  function writeStream(lines: unknown[]): void {
    const dir = join(box.root, RUNS_RELATIVE_DIR, RUN_ID);
    mkdirSync(dir, { recursive: true });
    const content = lines.map((l) => JSON.stringify(l)).join('\n') + '\n';
    writeFileSync(join(dir, REVIEWER_STREAM_FILE_NAME), content);
  }

  it('exit 0 when init tools match reviewer whitelist', async () => {
    const config = loadConfig(box.root);
    const tools = config.agent.reviewer.allowed_tools;
    writeStream([
      { type: 'system', subtype: 'init', tools },
      { type: 'result', subtype: 'success' },
    ]);
    expect(await box.cli(['audit', RUN_ID], undefined)).toBe(AUDIT_EXIT.MATCH);
    expect(box.output.join('')).toContain('tools match');
  });

  it('exit 1 when init tools do not match reviewer whitelist', async () => {
    writeStream([
      {
        type: 'system',
        subtype: 'init',
        tools: ['Read', 'Glob', 'Grep', 'Bash', 'Write', 'Edit', 'WebFetch'],
      },
      { type: 'result', subtype: 'success' },
    ]);
    expect(await box.cli(['audit', RUN_ID], undefined)).toBe(AUDIT_EXIT.MISMATCH);
    const output = box.output.join('');
    expect(output).toContain('mismatch');
    expect(output).toContain('extra: WebFetch');
  });

  it('exit 2 when reviewer.stream.ndjson is missing', async () => {
    expect(await box.cli(['audit', RUN_ID], undefined)).toBe(AUDIT_EXIT.NO_DATA);
    // SPEC (v03-b03-fix): message says "nothing to audit" for escalation/crash path.
    expect(box.output.join('')).toContain('nothing to audit');
  });

  it('exit 2 when no init message exists in the stream', async () => {
    writeStream([
      { type: 'assistant', content: [{ type: 'text', text: 'hello' }] },
      { type: 'result', subtype: 'success' },
    ]);
    expect(await box.cli(['audit', RUN_ID], undefined)).toBe(AUDIT_EXIT.NO_DATA);
    expect(box.output.join('')).toContain('no init message');
  });
});

describe('cli: show --queue (v03-b04-fix)', () => {
  let box: Sandbox;

  beforeEach(async () => {
    box = await Sandbox.create();
  });

  afterEach(() => {
    box.dispose();
  });

  it('prints the queue journal timeline for a given q-run_id', async () => {
    const qRunId = 'q-20261019120000';
    const dir = join(box.root, RUNS_RELATIVE_DIR, qRunId);
    mkdirSync(dir, { recursive: true });
    const events = [
      {
        ts: '2026-10-19T12:00:00Z',
        run_id: qRunId,
        event: 'queue.batch_started',
        batch_id: 'v99-b01',
        batch_run_id: 'r-20261019120000',
        attempt: 1,
        why: 'new',
      },
      {
        ts: '2026-10-19T12:00:01Z',
        run_id: qRunId,
        event: 'queue.finished',
        reason: 'exhausted',
        batches: [{ batch_id: 'v99-b01', run_id: 'r-20261019120000', verdict: 'PASS' }],
        paused_count: 0,
      },
    ];
    writeFileSync(
      join(dir, EVENTS_FILE_NAME),
      events.map((e) => JSON.stringify(e)).join('\n') + '\n',
    );
    expect(await box.cli(['show', '--queue', qRunId], undefined)).toBe(0);
    const output = box.output.join('');
    expect(output).toContain('queue.batch_started');
    expect(output).toContain('queue.finished');
    expect(output).toContain(qRunId);
  });

  it('returns exit 1 when no journal exists for the queue run id', async () => {
    expect(await box.cli(['show', '--queue', 'q-99999999999999'], undefined)).toBe(1);
    expect(box.output.join('')).toContain('no journal found');
  });
});
