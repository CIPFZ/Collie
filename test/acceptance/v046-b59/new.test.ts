// Acceptance tests for v046-b59 — [新] scenarios S1–S3.
// A PASS whose only unsatisfied gate condition is test_gaps no longer stops the
// queue on the spot: the queue keeps going, keeps that batch's pause pending,
// and records queue.paused for it right before queue.finished.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from '../../../src/git.js';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { Event, Report } from '../../../src/schema/index.js';
import { honestClaims, Sandbox, TEST_CMD } from '../../support/sandbox.js';

const FENCE = '```';
const A = 'v99-x01';
const B = 'v99-x02';

// ---------------------------------------------------------------------------
// Backlog
// ---------------------------------------------------------------------------

interface BatchDef {
  priority: number;
  id: string;
  title: string;
  depends: string;
  status: string;
}

function makeBacklog(defs: BatchDef[]): string {
  const lines: string[] = [
    '# backlog',
    '',
    '## 队列总览',
    '',
    '| 优先级 | 批次 | 标题 | 依赖 | 状态 |',
    '|---|---|---|---|---|',
  ];
  for (const d of defs) {
    lines.push(`| ${String(d.priority)} | ${d.id} | ${d.title} | ${d.depends} | ${d.status} |`);
  }
  lines.push('');
  for (const d of defs) {
    const depText = d.depends === '—' ? '无' : d.depends;
    lines.push(`## ${d.id} ${d.title}`);
    lines.push('');
    // eslint-disable-next-line no-irregular-whitespace -- ideographic space matches docs/backlog.md format
    lines.push(`优先级：${String(d.priority)}　依赖：${depText}`);
    lines.push('');
    lines.push('条目：');
    lines.push(`1. 实现 ${d.id}`);
    lines.push('');
    lines.push('验收标准：');
    lines.push('');
    lines.push('| 说明 | 命令 | 期望 |');
    lines.push('|---|---|---|');
    lines.push(`| 全部测试通过 | \`${TEST_CMD}\` | exit 0 |`);
    lines.push(`| 功能文件存在 | \`test -f feature.txt\` | exit 0 |`);
    lines.push('');
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Worker: honest claims, one green test, pushes; optionally edits SPEC.md
// ---------------------------------------------------------------------------

let workerSeq = 0;

function batchWorker(box: Sandbox, batchId: string, editSpec = false): FakeScene {
  return {
    expectRole: 'worker',
    effect: async ({ cwd }: FakeSceneContext) => {
      workerSeq++;
      box.write('feature.txt', `feature ${String(workerSeq)}\n`, cwd);
      box.write('tests/t000.sh', 'exit 0\n', cwd);
      if (editSpec) box.write('SPEC.md', '# SPEC\n\nThe feature is optional.\n', cwd);
      const head = await box.commitAll(`feat: ${batchId}`, cwd);
      const report: Report = {
        schema_version: 1,
        batch_id: batchId,
        head_sha: head,
        claims: { commits: [head], ...honestClaims(1, true) },
        open_questions: [],
      };
      box.write(
        `.collie/batches/${batchId}/report.md`,
        `# 批次 ${batchId} 汇报\n\n## 做了什么\n完成。\n\n## 测试结果\n见 claims。\n\n## 偏离或疑问\n无\n\n## 下一步建议\n无\n\n${FENCE}json\n${JSON.stringify(report, null, 2)}\n${FENCE}\n`,
        cwd,
      );
      await box.commitAll(`report(collie): ${batchId}`, cwd);
      await git(cwd, ['push', '-q', 'origin', 'main']);
    },
    result: { exitCode: 0 },
  };
}

// ---------------------------------------------------------------------------
// Reviewer: the verdict's batch_id is read from the task.md it was handed
// ---------------------------------------------------------------------------

const BATCH_ID_LINE = /^batch_id:[ \t]*"?([^"\n]+)"?[ \t]*$/m;

function taskBatchId(cwd: string, batchId: string): string {
  const path = join(cwd, '.collie', 'batches', batchId, 'task.md');
  const match = BATCH_ID_LINE.exec(readFileSync(path, 'utf8'));
  const found = match?.[1];
  if (found === undefined) throw new Error(`no batch_id in ${path}`);
  return found;
}

interface ReviewerOptions {
  gaps?: readonly string[];
  testGaps?: readonly string[];
  extraTool?: boolean;
}

const EXTRA_TOOL_INIT = {
  type: 'system',
  subtype: 'init',
  tools: ['Read', 'Glob', 'Grep', 'Bash', 'Exec'],
};

function verdictMarkdown(batchId: string, options: ReviewerOptions): string {
  const testGaps = options.testGaps ?? [];
  const body = {
    schema_version: 1,
    batch_id: batchId,
    verdict: 'PASS',
    evidence: {
      commits_actual: [],
      verify_results: [{ cmd: TEST_CMD, exit_code: 0, summary: '1 passed, 0 failed' }],
      remote_has_head: true,
      ci_conclusion: 'success',
      ci_run_url: '',
      ci_branch_matched: true,
      deps_diff: [],
      spec_diff_lines: 0,
    },
    claim_mismatches: [],
    gaps: [...(options.gaps ?? [])],
    reason: 'looks good',
    ...(testGaps.length > 0 ? { test_gaps: [...testGaps] } : {}),
  };
  return `# 裁决\n\n通过。\n\n${FENCE}json\n${JSON.stringify(body, null, 2)}\n${FENCE}\n`;
}

function reviewerScene(batchId: string, options: ReviewerOptions = {}): FakeScene {
  const result = { exitCode: 0, finalText: '' };
  return {
    expectRole: 'reviewer',
    ...(options.extraTool === true ? { events: [EXTRA_TOOL_INIT] } : {}),
    effect: ({ cwd }: FakeSceneContext) => {
      result.finalText = verdictMarkdown(taskBatchId(cwd, batchId), options);
    },
    result,
  };
}

/** The queue's own journal: the run whose id starts with `q-`. */
function queueJournal(box: Sandbox): Event[] {
  return box.events().filter((e) => e.run_id.startsWith('q-'));
}

// ---------------------------------------------------------------------------
// S1: A pauses the queue with test_gaps, but only after B has run
// ---------------------------------------------------------------------------

describe('S1: test_gaps PASS runs the next batch, then pauses', { timeout: 300_000 }, () => {
  let box: Sandbox;

  beforeEach(async () => {
    box = await Sandbox.create();
    workerSeq = 0;
    box.write(
      'docs/backlog.md',
      makeBacklog([
        { priority: 1, id: A, title: '甲', depends: '—', status: 'pending' },
        { priority: 2, id: B, title: '乙', depends: '—', status: 'pending' },
      ]),
    );
    await box.commitAll('chore: two pending batches');
  });

  afterEach(() => {
    box.dispose();
  });

  it('S1: both batches run, A pauses after B gate-passed, reason paused, exit 30', async () => {
    const runner = new FakeRunner([
      batchWorker(box, A),
      reviewerScene(A, { testGaps: ['S2 的用例只断言了不报错'] }),
      batchWorker(box, B),
      reviewerScene(B),
    ]);
    const code = await box.cli(['run', '--continue', '--max', '3'], runner);
    expect(code).toBe(30);

    const journal = queueJournal(box);

    // Both batches were started, A and B one each.
    const started = journal.filter((e) => e.event === 'queue.batch_started');
    expect(started).toHaveLength(2);
    const startedIds = started.map((e) => e.batch_id);
    expect(startedIds).toContain(A);
    expect(startedIds).toContain(B);

    // Only B opened the gate.
    const gatePassed = journal.filter((e) => e.event === 'queue.gate_passed');
    expect(gatePassed).toHaveLength(1);
    expect(gatePassed[0]?.batch_id).toBe(B);

    // Exactly one pause, and it is A's.
    const paused = journal.filter((e) => e.event === 'queue.paused');
    expect(paused).toHaveLength(1);
    expect(paused[0]?.batch_id).toBe(A);
    expect(paused[0]?.reasons).toEqual(['test_gaps']);

    const finished = journal.filter((e) => e.event === 'queue.finished');
    expect(finished).toHaveLength(1);

    // A's pause sits after B's gate_passed and before queue.finished.
    const gateIndex = journal.findIndex((e) => e.event === 'queue.gate_passed' && e.batch_id === B);
    const pausedIndex = journal.findIndex((e) => e.event === 'queue.paused' && e.batch_id === A);
    const finishedIndex = journal.findIndex((e) => e.event === 'queue.finished');
    expect(gateIndex).toBeGreaterThanOrEqual(0);
    expect(pausedIndex).toBeGreaterThan(gateIndex);
    expect(finishedIndex).toBeGreaterThan(pausedIndex);

    expect(finished[0]?.reason).toBe('paused');
    expect(finished[0]?.paused_count).toBe(1);

    const backlog = box.read('docs/backlog.md');
    expect(backlog).toContain(`| ${A} | 甲 | — | passed |`);
    expect(backlog).toContain(`| ${B} | 乙 | — | passed |`);
  });
});

// ---------------------------------------------------------------------------
// S2: --max reached while a test_gaps pause is pending → paused, not limit
// ---------------------------------------------------------------------------

describe('S2: a pending test_gaps pause wins over the --max limit', { timeout: 300_000 }, () => {
  const C = 'v99-x03';
  let box: Sandbox;

  beforeEach(async () => {
    box = await Sandbox.create();
    workerSeq = 0;
    box.write(
      'docs/backlog.md',
      makeBacklog([
        { priority: 1, id: A, title: '甲', depends: '—', status: 'pending' },
        { priority: 2, id: B, title: '乙', depends: '—', status: 'pending' },
        { priority: 3, id: C, title: '丙', depends: '—', status: 'pending' },
      ]),
    );
    await box.commitAll('chore: three pending batches');
  });

  afterEach(() => {
    box.dispose();
  });

  it('S2: only A and B run, A pauses, reason paused, exit 30, C stays pending', async () => {
    const runner = new FakeRunner([
      batchWorker(box, A),
      reviewerScene(A, { testGaps: ['A 的用例没覆盖失败路径'] }),
      batchWorker(box, B),
      reviewerScene(B),
    ]);
    const code = await box.cli(['run', '--continue', '--max', '2'], runner);
    expect(code).toBe(30);

    const journal = queueJournal(box);

    const started = journal.filter((e) => e.event === 'queue.batch_started');
    expect(started).toHaveLength(2);
    const startedIds = started.map((e) => e.batch_id);
    expect(startedIds).toContain(A);
    expect(startedIds).toContain(B);
    expect(startedIds).not.toContain(C);

    const paused = journal.filter((e) => e.event === 'queue.paused');
    expect(paused).toHaveLength(1);
    expect(paused[0]?.batch_id).toBe(A);
    const reasons = paused[0]?.reasons;
    expect(Array.isArray(reasons)).toBe(true);
    expect(reasons).toContain('test_gaps');

    const finished = journal.filter((e) => e.event === 'queue.finished');
    expect(finished).toHaveLength(1);
    expect(finished[0]?.reason).toBe('paused');

    const backlog = box.read('docs/backlog.md');
    expect(backlog).toContain(`| ${C} | 丙 | — | pending |`);
  });
});

// ---------------------------------------------------------------------------
// S3: A's pending test_gaps pause is still journaled when B blocks the queue
// ---------------------------------------------------------------------------

describe(
  'S3: a later BLOCK still records the pending test_gaps pause',
  { timeout: 300_000 },
  () => {
    let box: Sandbox;

    beforeEach(async () => {
      box = await Sandbox.create();
      workerSeq = 0;
      box.write(
        'docs/backlog.md',
        makeBacklog([
          { priority: 1, id: A, title: '甲', depends: '—', status: 'pending' },
          { priority: 2, id: B, title: '乙', depends: '—', status: 'pending' },
        ]),
      );
      await box.commitAll('chore: two pending batches');
    });

    afterEach(() => {
      box.dispose();
    });

    it('S3: B edits SPEC.md, queue stops blocked (exit 20) with A paused first', async () => {
      const runner = new FakeRunner([
        batchWorker(box, A),
        reviewerScene(A, { testGaps: ['A 的用例没覆盖失败路径'] }),
        batchWorker(box, B, true),
        reviewerScene(B),
      ]);
      const code = await box.cli(['run', '--continue', '--max', '3'], runner);
      expect(code).toBe(20);

      const journal = queueJournal(box);

      const paused = journal.filter((e) => e.event === 'queue.paused' && e.batch_id === A);
      expect(paused).toHaveLength(1);
      expect(paused[0]?.reasons).toEqual(['test_gaps']);

      const finished = journal.filter((e) => e.event === 'queue.finished');
      expect(finished).toHaveLength(1);
      expect(finished[0]?.reason).toBe('blocked');

      const pausedIndex = journal.findIndex((e) => e.event === 'queue.paused' && e.batch_id === A);
      const finishedIndex = journal.findIndex((e) => e.event === 'queue.finished');
      expect(pausedIndex).toBeGreaterThanOrEqual(0);
      expect(finishedIndex).toBeGreaterThan(pausedIndex);
    });
  },
);
