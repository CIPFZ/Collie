// Acceptance tests for v046-b53 — [新] scenarios S1–S6:
// a short (7-char) head_sha in report.md is resolved to the full 40-char sha
// before it reaches journal events, the reviewer prompt, the rule 9 rerun task
// and the rule9_same_head comparison.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FetchLike } from '../../../src/ci.js';
import { git } from '../../../src/git.js';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { Report } from '../../../src/schema/index.js';
import { formatWhy, loadRuns, projectWhy } from '../../../src/view.js';
import {
  BATCH,
  fooledReviewerScene,
  honestClaims,
  Sandbox,
  TEST_CMD,
} from '../../support/sandbox.js';

const FENCE = '```';
const SHORT = 7;

function reportMd(report: Report, note: string): string {
  return `# 批次 ${BATCH} 汇报\n\n## 做了什么\n${note}\n\n## 测试结果\n见 claims。\n\n## 偏离或疑问\n无\n\n## 下一步建议\n无\n\n${FENCE}json\n${JSON.stringify(report, null, 2)}\n${FENCE}\n`;
}

/**
 * Worker that really commits code + tests and pushes; the report's head_sha
 * and claims.commits carry the code commit's sha, shortened when `short`.
 * The full 40-char sha is pushed onto `shas`.
 */
function committingWorker(
  box: Sandbox,
  shas: string[],
  opts: { short: boolean; ciPassed: boolean },
): FakeScene {
  return {
    expectRole: 'worker',
    effect: async ({ cwd }: FakeSceneContext) => {
      box.write('feature.txt', `feature ${String(shas.length + 1)}\n`, cwd);
      box.write('tests/t000.sh', 'exit 0\n', cwd);
      box.write('tests/t001.sh', 'exit 0\n', cwd);
      const head = await box.commitAll('feat: add feature with tests', cwd);
      shas.push(head);
      const claimed = opts.short ? head.slice(0, SHORT) : head;
      const report: Report = {
        schema_version: 1,
        batch_id: BATCH,
        head_sha: claimed,
        claims: { commits: [claimed], ...honestClaims(2, opts.ciPassed) },
        open_questions: [],
      };
      box.write(`.collie/batches/${BATCH}/report.md`, reportMd(report, '完成。'), cwd);
      await box.commitAll(`report(collie): ${BATCH}`, cwd);
      await git(cwd, ['push', '-q', 'origin', 'main']);
    },
    result: { exitCode: 0 },
  };
}

/**
 * Rerun worker that makes no new code commit: reuses shas[0] in the report
 * (shortened when `short`), pushes, and records the task.md it was handed.
 */
function sameHeadWorker(
  box: Sandbox,
  shas: string[],
  opts: { short: boolean; seenTask?: string[] },
): FakeScene {
  return {
    expectRole: 'worker',
    effect: async ({ cwd }: FakeSceneContext) => {
      opts.seenTask?.push(readFileSync(join(cwd, '.collie', 'batches', BATCH, 'task.md'), 'utf8'));
      const head = shas[0];
      if (head === undefined) throw new Error('first worker must run before the rerun');
      const claimed = opts.short ? head.slice(0, SHORT) : head;
      const report: Report = {
        schema_version: 1,
        batch_id: BATCH,
        head_sha: claimed,
        claims: { commits: [claimed], ...honestClaims(2, false) },
        open_questions: [],
      };
      box.write(`.collie/batches/${BATCH}/report.md`, reportMd(report, '重跑，无新提交。'), cwd);
      await box.commitAll(`report(collie): ${BATCH}`, cwd);
      await git(cwd, ['push', '-q', 'origin', 'main']);
    },
    result: { exitCode: 0 },
  };
}

function pendingBacklog(): string {
  return [
    '# backlog',
    '',
    '## 队列总览',
    '',
    '| 优先级 | 批次 | 标题 | 依赖 | 状态 |',
    '|---|---|---|---|---|',
    `| 1 | ${BATCH} | 示例功能 | — | pending |`,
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
    `| 全部测试通过 | \`${TEST_CMD}\` | exit 0 |`,
    '| 功能文件存在 | `test -f feature.txt` | exit 0 |',
    '',
  ].join('\n');
}

/** GitHub Actions double that always reports a completed, failed run on main. */
function ciFailureFetch(): FetchLike {
  return (url) => {
    const sha = new URL(url).searchParams.get('head_sha') ?? '';
    const run = {
      id: 42,
      workflow_id: 1,
      name: 'ci',
      event: 'push',
      head_branch: 'main',
      head_sha: sha,
      status: 'completed',
      conclusion: 'failure',
      html_url: 'https://github.com/example/sandbox/actions/runs/42',
      created_at: '2026-11-21T07:00:00Z',
    };
    return Promise.resolve(new Response(JSON.stringify({ total_count: 1, workflow_runs: [run] })));
  };
}

async function queueBox(): Promise<Sandbox> {
  const box = await Sandbox.create();
  box.write('docs/backlog.md', pendingBacklog());
  await box.commitAll('chore: single pending batch');
  await git(box.root, ['push', '-q', 'origin', 'main']);
  return box;
}

let box: Sandbox | undefined;

afterEach(() => {
  box?.dispose();
  box = undefined;
});

/** S1–S3: one single-batch run with a short head_sha that the reviewer passes. */
async function shortShaRun(): Promise<{
  sb: Sandbox;
  code: number;
  full: string;
  runner: FakeRunner;
}> {
  const sb = await Sandbox.create();
  box = sb;
  const shas: string[] = [];
  const runner = new FakeRunner([
    committingWorker(sb, shas, { short: true, ciPassed: true }),
    fooledReviewerScene(sb, 'PASS'),
  ]);
  const code = await sb.run(runner);
  const full = shas[0];
  if (full === undefined) throw new Error('worker did not commit');
  expect(full).toMatch(/^[0-9a-f]{40}$/);
  return { sb, code, full, runner };
}

describe('v046-b53 short head_sha in a single-batch run', () => {
  it('S1: exit 0; ci.resolved and reviewer.started carry the full 40-char sha', async () => {
    const { sb, code, full } = await shortShaRun();
    expect(code).toBe(0);
    const events = sb.events();
    const ciResolved = events.filter((e) => e.event === 'ci.resolved');
    const started = events.filter((e) => e.event === 'reviewer.started');
    expect(ciResolved.length).toBeGreaterThanOrEqual(1);
    expect(started.length).toBeGreaterThanOrEqual(1);
    for (const e of [...ciResolved, ...started]) expect(e.head_sha).toBe(full);
  });

  it('S2: formatWhy has a line exactly `head_sha: <full sha>`', async () => {
    const { sb, full } = await shortShaRun();
    const proj = projectWhy(loadRuns(sb.root), BATCH);
    expect(proj).not.toBeNull();
    if (proj === null) throw new Error('projectWhy returned null');
    const lines = formatWhy(proj).split('\n');
    expect(lines).toContain(`head_sha: ${full}`);
  });

  it('S3: reviewer prompt range and git log/diff commands use full shas', async () => {
    const { sb, full, runner } = await shortShaRun();
    const selected = sb.events().find((e) => e.event === 'batch.selected');
    const base = typeof selected?.base_sha === 'string' ? selected.base_sha : '';
    expect(base).toMatch(/^[0-9a-f]{40}$/);
    const call = runner.calls[1];
    expect(call?.role).toBe('reviewer');
    const prompt = call?.prompt ?? '';
    const range = `${base}..${full}`;
    expect(prompt).toContain(`\`${range}\``);
    const lines = prompt.split('\n');
    expect(lines).toContain(`\`git log ${range} -- . ':(exclude).collie/batches'\``);
    expect(lines).toContain(`\`git diff ${range} -- . ':(exclude).collie/batches'\``);
  });
});

/** Lines of the "### 降级原因" subsection of a task body. */
function downgradeSection(task: string): string[] {
  const lines = task.split('\n');
  const start = lines.indexOf('### 降级原因');
  if (start < 0) return [];
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('#')) break;
    out.push(line);
  }
  return out;
}

describe('v046-b53 short head_sha in queue mode with CI failure', () => {
  it('S4: rule 9 FIX rerun task (attempt 2) lists the full head_sha', async () => {
    const sb = await queueBox();
    box = sb;
    const shas: string[] = [];
    const seenTask: string[] = [];
    // CI fails, so pre-arbitration (rule 9) skips the reviewer: no reviewer scene is consumed.
    const runner = new FakeRunner([
      committingWorker(sb, shas, { short: true, ciPassed: false }),
      sameHeadWorker(sb, shas, { short: false, seenTask }),
    ]);
    await sb.cli(['run', '--continue', '--max', '1'], runner, { fetch: ciFailureFetch() });

    const full = shas[0] ?? '';
    expect(full).toMatch(/^[0-9a-f]{40}$/);
    const first = sb.events().find((e) => e.event === 'run.finished');
    expect(first?.verdict).toBe('FIX');
    expect(sb.events().some((e) => e.event === 'verdict.downgraded' && e.rule === 9)).toBe(true);

    expect(seenTask).toHaveLength(1);
    const task = seenTask[0] ?? '';
    expect(task).toMatch(/^attempt:\s*2\s*$/m);
    const section = downgradeSection(task);
    expect(section.some((l) => l.startsWith('- 规则 9'))).toBe(true);
    expect(section).toContain(`- head_sha：${full}`);
  });

  async function sameHeadQueue(firstShort: boolean, secondShort: boolean): Promise<void> {
    const sb = await queueBox();
    box = sb;
    const shas: string[] = [];
    const runner = new FakeRunner([
      committingWorker(sb, shas, { short: firstShort, ciPassed: false }),
      sameHeadWorker(sb, shas, { short: secondShort }),
    ]);
    const code = await sb.cli(['run', '--continue', '--max', '1'], runner, {
      fetch: ciFailureFetch(),
    });
    const full = shas[0];
    expect(full).toMatch(/^[0-9a-f]{40}$/);

    const events = sb.events();
    expect(events.filter((e) => e.event === 'run.finished')).toHaveLength(2);
    expect(runner.calls.filter((c) => c.role === 'worker')).toHaveLength(2);
    const escalated = events.filter((e) => e.event === 'escalated');
    const sameHead = escalated.find((e) => e.reason === 'rule9_same_head');
    expect(sameHead).toBeDefined();
    expect(sameHead?.head_sha).toBe(full);
    expect(code).toBe(20);
    const row = sb
      .read('docs/backlog.md')
      .split('\n')
      .find((l) => l.startsWith('|') && l.includes(`| ${BATCH} |`));
    expect(row).toBeDefined();
    expect(row?.split('|').map((c) => c.trim())).toContain('blocked');
  }

  it('S5: 40-char then 7-char same head → rule9_same_head after 2 runs, exit 20, blocked', async () => {
    await sameHeadQueue(false, true);
  });

  it('S6: 7-char then 40-char same head → rule9_same_head after 2 runs, exit 20, blocked', async () => {
    await sameHeadQueue(true, false);
  });
});
