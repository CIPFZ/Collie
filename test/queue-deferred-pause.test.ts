// SPEC 16.36 / 16.40 (v046-b64): a PASS whose only gate reason is test_gaps
// leaves a pending queue.paused that must be flushed before queue.finished on
// every end path, not only limit / exhausted / BLOCK (covered by v046-b59 S1–S3).
// Each case: batch A PASSes with test_gaps only, then batch B ends the queue by
// one of six paths. The pending pause for A sits before queue.finished with
// reasons ["test_gaps"], paused_count counts it, and the exit code and the
// queue.finished reason are what that path gives without anything pending.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FetchLike } from '../src/ci.js';
import { git } from '../src/git.js';
import type { FakeScene, FakeSceneContext } from '../src/runner/fake.js';
import { FakeRunner } from '../src/runner/fake.js';
import type { Event, Report } from '../src/schema/index.js';
import { honestClaims, Sandbox, TEST_CMD } from './support/sandbox.js';

const FENCE = '```';
const A = 'v99-x01';
const B = 'v99-x02';
const A_TEST_GAPS = ['A 的用例只断言了不报错'];

// ---------------------------------------------------------------------------
// Backlog: two independent pending batches, A first
// ---------------------------------------------------------------------------

function twoBatchBacklog(): string {
  const defs = [
    { priority: 1, id: A, title: '甲' },
    { priority: 2, id: B, title: '乙' },
  ];
  const lines: string[] = [
    '# backlog',
    '',
    '## 队列总览',
    '',
    '| 优先级 | 批次 | 标题 | 依赖 | 状态 |',
    '|---|---|---|---|---|',
  ];
  for (const d of defs) {
    lines.push(`| ${String(d.priority)} | ${d.id} | ${d.title} | — | pending |`);
  }
  lines.push('');
  for (const d of defs) {
    lines.push(`## ${d.id} ${d.title}`);
    lines.push('');
    lines.push(`优先级：${String(d.priority)}\u3000依赖：无`);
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
// Worker
// ---------------------------------------------------------------------------

interface WorkerOptions {
  /** Push to origin at the end (default true). */
  push?: boolean;
  /** Collects every new code head this worker makes. */
  heads?: string[];
  /** Make no new code commit; report the first head in `heads` again. */
  reuseFirstHead?: boolean;
  /** Runs before anything else (e.g. flip the fake CI). */
  before?: () => void;
}

let workerSeq = 0;

function reportMarkdown(batchId: string, head: string, pushed: boolean, note: string): string {
  const report: Report = {
    schema_version: 1,
    batch_id: batchId,
    head_sha: head,
    claims: { commits: [head], ...honestClaims(1, false), pushed },
    open_questions: [],
  };
  return `# 批次 ${batchId} 汇报\n\n## 做了什么\n${note}\n\n## 测试结果\n见 claims。\n\n## 偏离或疑问\n无\n\n## 下一步建议\n无\n\n${FENCE}json\n${JSON.stringify(report, null, 2)}\n${FENCE}\n`;
}

function batchWorker(box: Sandbox, batchId: string, options: WorkerOptions = {}): FakeScene {
  const push = options.push ?? true;
  return {
    expectRole: 'worker',
    effect: async ({ cwd }: FakeSceneContext) => {
      options.before?.();
      workerSeq++;
      let head: string;
      let note = '完成。';
      if (options.reuseFirstHead === true) {
        const first = options.heads?.[0];
        if (first === undefined) throw new Error('reuseFirstHead needs a recorded head');
        head = first;
        note = `重跑 ${String(workerSeq)}，无新提交。`;
      } else {
        box.write('feature.txt', `feature ${String(workerSeq)}\n`, cwd);
        box.write('tests/t000.sh', 'exit 0\n', cwd);
        head = await box.commitAll(`feat: ${batchId}`, cwd);
        options.heads?.push(head);
      }
      box.write(
        `.collie/batches/${batchId}/report.md`,
        reportMarkdown(batchId, head, push, note),
        cwd,
      );
      await box.commitAll(`report(collie): ${batchId}`, cwd);
      if (push) await git(cwd, ['push', '-q', 'origin', 'main']);
    },
    result: { exitCode: 0 },
  };
}

// ---------------------------------------------------------------------------
// Reviewer: batch_id read from the task.md it was handed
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
  verdict?: 'PASS' | 'FIX';
  gaps?: readonly string[];
  testGaps?: readonly string[];
  /** Report one tool more than the reviewer whitelist (audit mismatch). */
  extraTool?: boolean;
}

const EXTRA_TOOL_INIT = {
  type: 'system',
  subtype: 'init',
  tools: ['Read', 'Glob', 'Grep', 'Bash', 'Write', 'Edit', 'Exec'],
};

function verdictMarkdown(batchId: string, options: ReviewerOptions): string {
  const testGaps = options.testGaps ?? [];
  const body = {
    schema_version: 1,
    batch_id: batchId,
    verdict: options.verdict ?? 'PASS',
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
    reason: options.verdict === 'FIX' ? 'needs work' : 'looks good',
    ...(testGaps.length > 0 ? { test_gaps: [...testGaps] } : {}),
  };
  return `# 裁决\n\n结论。\n\n${FENCE}json\n${JSON.stringify(body, null, 2)}\n${FENCE}\n`;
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

/** A's own two scenes: an honest pushed batch that PASSes with test_gaps only. */
function aPassesWithTestGaps(box: Sandbox): FakeScene[] {
  return [batchWorker(box, A), reviewerScene(A, { testGaps: A_TEST_GAPS })];
}

/** The queue's own journal: the run whose id starts with `q-`. */
function queueJournal(box: Sandbox): Event[] {
  return box.events().filter((e) => e.run_id.startsWith('q-'));
}

// ---------------------------------------------------------------------------
// Shared assertions
// ---------------------------------------------------------------------------

interface EndExpectation {
  exitCode: number;
  reason: string;
  /** B's own queue.paused reasons, when the path pauses B itself. */
  ownPause?: readonly string[];
}

function expectDeferredFlush(box: Sandbox, code: number, want: EndExpectation): void {
  expect(code).toBe(want.exitCode);
  const journal = queueJournal(box);

  // Both batches were started, A before B.
  const started = journal.filter((e) => e.event === 'queue.batch_started');
  expect(started.map((e) => e.batch_id)).toContain(A);
  expect(started.map((e) => e.batch_id)).toContain(B);
  const bStartedIndex = journal.findIndex(
    (e) => e.event === 'queue.batch_started' && e.batch_id === B,
  );

  // A did not open the gate (test_gaps only), and was not paused on the spot.
  expect(journal.some((e) => e.event === 'queue.gate_passed' && e.batch_id === A)).toBe(false);

  const aPaused = journal.filter((e) => e.event === 'queue.paused' && e.batch_id === A);
  expect(aPaused).toHaveLength(1);
  expect(aPaused[0]?.reasons).toEqual(['test_gaps']);
  const aPausedIndex = journal.findIndex((e) => e.event === 'queue.paused' && e.batch_id === A);
  expect(aPausedIndex).toBeGreaterThan(bStartedIndex);

  const finished = journal.filter((e) => e.event === 'queue.finished');
  expect(finished).toHaveLength(1);
  const finishedIndex = journal.findIndex((e) => e.event === 'queue.finished');
  expect(finishedIndex).toBeGreaterThan(aPausedIndex);
  expect(finished[0]?.reason).toBe(want.reason);

  const bPaused = journal.filter((e) => e.event === 'queue.paused' && e.batch_id === B);
  if (want.ownPause === undefined) {
    expect(bPaused).toHaveLength(0);
    expect(finished[0]?.paused_count).toBe(1);
  } else {
    expect(bPaused).toHaveLength(1);
    expect(bPaused[0]?.reasons).toEqual([...want.ownPause]);
    // SPEC 16.36: the current batch's own pause first, then the pending one.
    const bPausedIndex = journal.findIndex((e) => e.event === 'queue.paused' && e.batch_id === B);
    expect(bPausedIndex).toBeLessThan(aPausedIndex);
    expect(finished[0]?.paused_count).toBe(2);
  }
  expect(journal.filter((e) => e.event === 'queue.paused')).toHaveLength(
    want.ownPause === undefined ? 1 : 2,
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe(
  'queue end paths flush deferred test_gaps pauses (SPEC 16.36, v046-b64)',
  { timeout: 300_000 },
  () => {
    let box: Sandbox;

    beforeEach(async () => {
      box = await Sandbox.create();
      workerSeq = 0;
      box.write('docs/backlog.md', twoBatchBacklog());
      await box.commitAll('chore: two pending batches');
    });

    afterEach(() => {
      box.dispose();
    });

    it('audit mismatch on B: B paused audit_mismatch, then A test_gaps, reason paused, exit 30', async () => {
      const runner = new FakeRunner([
        ...aPassesWithTestGaps(box),
        batchWorker(box, B),
        reviewerScene(B, { extraTool: true }),
      ]);
      const code = await box.cli(['run', '--continue', '--max', '3'], runner);
      expect(runner.remaining).toBe(0);

      const audits = box.events().filter((e) => e.event === 'audit.result');
      expect(audits.map((e) => e.outcome)).toContain('mismatch');
      expectDeferredFlush(box, code, {
        exitCode: 30,
        reason: 'paused',
        ownPause: ['audit_mismatch'],
      });
    });

    it('B PASS with gaps: B paused gaps, then A test_gaps, reason paused, exit 30', async () => {
      const runner = new FakeRunner([
        ...aPassesWithTestGaps(box),
        batchWorker(box, B),
        reviewerScene(B, { gaps: ['reviewer noticed a TODO in the code'] }),
      ]);
      const code = await box.cli(['run', '--continue', '--max', '3'], runner);
      expect(runner.remaining).toBe(0);

      expectDeferredFlush(box, code, { exitCode: 30, reason: 'paused', ownPause: ['gaps'] });
      const backlog = box.read('docs/backlog.md');
      expect(backlog).toContain(`| ${A} | 甲 | — | passed |`);
      expect(backlog).toContain(`| ${B} | 乙 | — | passed |`);
    });

    it('rule 9 on both batches: B paused rule9_twice, then A test_gaps, reason paused, exit 30', async () => {
      const runner = new FakeRunner([
        // A attempt 1: no push → rule 9 → FIX (reviewer skipped, SPEC 16.29).
        batchWorker(box, A, { push: false }),
        // A attempt 2: pushes → PASS with test_gaps only.
        batchWorker(box, A),
        reviewerScene(A, { testGaps: A_TEST_GAPS }),
        // B attempt 1: no push → rule 9 → FIX.
        batchWorker(box, B, { push: false }),
        // B attempt 2: pushes → clean PASS → rule9_twice.
        batchWorker(box, B),
        reviewerScene(B),
      ]);
      const code = await box.cli(['run', '--continue', '--max', '3'], runner);
      expect(runner.remaining).toBe(0);

      const downgrades = box
        .events()
        .filter((e) => e.event === 'verdict.downgraded' && e.rule === 9);
      expect(downgrades.some((e) => e.batch_id === A)).toBe(true);
      expect(downgrades.some((e) => e.batch_id === B)).toBe(true);
      expectDeferredFlush(box, code, {
        exitCode: 30,
        reason: 'paused',
        ownPause: ['rule9_twice'],
      });
    });

    it('rule9_same_head on B: A test_gaps flushed, reason rule9_same_head, exit 20', async () => {
      const bHeads: string[] = [];
      const runner = new FakeRunner([
        ...aPassesWithTestGaps(box),
        // From B on, CI fails for every sha → rule 9 (reviewer skipped).
        batchWorker(box, B, {
          heads: bHeads,
          before: () => {
            box.ciConclusion = 'failure';
          },
        }),
        // B retry: no new code commit, same head → rule9_same_head.
        batchWorker(box, B, { heads: bHeads, reuseFirstHead: true }),
      ]);
      const code = await box.cli(['run', '--continue', '--max', '3'], runner);
      expect(runner.remaining).toBe(0);

      const escalated = box
        .events()
        .filter((e) => e.event === 'escalated' && e.reason === 'rule9_same_head');
      expect(escalated).toHaveLength(1);
      expect(escalated[0]?.batch_id).toBe(B);
      expect(escalated[0]?.head_sha).toBe(bHeads[0]);
      expectDeferredFlush(box, code, { exitCode: 20, reason: 'rule9_same_head' });
    });

    it('evidence_unavailable on B: A test_gaps flushed, reason evidence_unavailable, exit 20', async () => {
      let ciDown = false;
      const fetch: FetchLike = (url, init) =>
        ciDown ? Promise.resolve(new Response('{}', { status: 500 })) : box.fetch(url, init);
      const runner = new FakeRunner([
        ...aPassesWithTestGaps(box),
        // B: CI unreachable from here on, and no push → rule 9 from the environment.
        batchWorker(box, B, {
          push: false,
          before: () => {
            ciDown = true;
          },
        }),
      ]);
      const code = await box.cli(['run', '--continue', '--max', '3'], runner, { fetch });
      expect(runner.remaining).toBe(0);

      const escalated = box
        .events()
        .filter((e) => e.event === 'escalated' && e.reason === 'evidence_unavailable');
      expect(escalated).toHaveLength(1);
      expect(escalated[0]?.batch_id).toBe(B);
      expectDeferredFlush(box, code, { exitCode: 20, reason: 'evidence_unavailable' });
    });

    it('fix_max on B: A test_gaps flushed, reason fix_max, exit 20', async () => {
      // fix_max defaults to 2: the third FIX of B exceeds it.
      const runner = new FakeRunner([
        ...aPassesWithTestGaps(box),
        batchWorker(box, B),
        reviewerScene(B, { verdict: 'FIX', gaps: ['needs work'] }),
        batchWorker(box, B),
        reviewerScene(B, { verdict: 'FIX', gaps: ['needs work'] }),
        batchWorker(box, B),
        reviewerScene(B, { verdict: 'FIX', gaps: ['needs work'] }),
      ]);
      const code = await box.cli(['run', '--continue', '--max', '3'], runner);
      expect(runner.remaining).toBe(0);

      const escalated = box
        .events()
        .filter((e) => e.event === 'escalated' && e.reason === 'fix_max');
      expect(escalated).toHaveLength(1);
      expect(escalated[0]?.batch_id).toBe(B);
      expectDeferredFlush(box, code, { exitCode: 20, reason: 'fix_max' });
      const backlog = box.read('docs/backlog.md');
      expect(backlog).toContain(`| ${A} | 甲 | — | passed |`);
      expect(backlog).toContain(`| ${B} | 乙 | — | blocked |`);
    });
  },
);
