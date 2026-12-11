// Acceptance tests for v046-b59 — [保持] scenarios K1–K5.
// The deferred test_gaps pause must not weaken the existing stops: clean queues
// still exit 0, --max still stops, gaps and audit_mismatch still stop at once,
// and single-batch mode never consults the gate.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from '../../../src/git.js';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { Event, Report } from '../../../src/schema/index.js';
import { BATCH, honestClaims, Sandbox, TEST_CMD } from '../../support/sandbox.js';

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
// Worker: honest claims, one green test, pushes
// ---------------------------------------------------------------------------

let workerSeq = 0;

function batchWorker(box: Sandbox, batchId: string): FakeScene {
  return {
    expectRole: 'worker',
    effect: async ({ cwd }: FakeSceneContext) => {
      workerSeq++;
      box.write('feature.txt', `feature ${String(workerSeq)}\n`, cwd);
      box.write('tests/t000.sh', 'exit 0\n', cwd);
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
// K1: a clean queue still exits 0 with reason exhausted and no pause
// ---------------------------------------------------------------------------

describe('K1: two clean PASSes exhaust the queue', { timeout: 300_000 }, () => {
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

  it('K1: exit 0, no queue.paused, finished reason exhausted', async () => {
    const runner = new FakeRunner([
      batchWorker(box, A),
      reviewerScene(A),
      batchWorker(box, B),
      reviewerScene(B),
    ]);
    const code = await box.cli(['run', '--continue', '--max', '3'], runner);
    expect(code).toBe(0);

    const journal = queueJournal(box);
    expect(journal.filter((e) => e.event === 'queue.paused')).toHaveLength(0);

    const finished = journal.filter((e) => e.event === 'queue.finished');
    expect(finished).toHaveLength(1);
    expect(finished[0]?.reason).toBe('exhausted');
  });
});

// ---------------------------------------------------------------------------
// K2: --max 1 still stops after the single batch that carried test_gaps
// ---------------------------------------------------------------------------

describe('K2: --max 1 with test_gaps stops after that batch', { timeout: 300_000 }, () => {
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

  it('K2: only A runs, one queue.paused for A, reason paused, exit 30', async () => {
    const runner = new FakeRunner([
      batchWorker(box, A),
      reviewerScene(A, { testGaps: ['A 的用例没覆盖失败路径'] }),
    ]);
    const code = await box.cli(['run', '--continue', '--max', '1'], runner);
    expect(code).toBe(30);

    const journal = queueJournal(box);

    const started = journal.filter((e) => e.event === 'queue.batch_started');
    expect(started).toHaveLength(1);
    expect(started[0]?.batch_id).toBe(A);

    const paused = journal.filter((e) => e.event === 'queue.paused');
    expect(paused).toHaveLength(1);
    expect(paused[0]?.batch_id).toBe(A);

    const finished = journal.filter((e) => e.event === 'queue.finished');
    expect(finished).toHaveLength(1);
    expect(finished[0]?.reason).toBe('paused');
  });
});

// ---------------------------------------------------------------------------
// K3: reviewer gaps still stop the queue at once
// ---------------------------------------------------------------------------

describe('K3: non-empty gaps stop the queue on the spot', { timeout: 300_000 }, () => {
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

  it('K3: exit 30, only A ran, queue.paused reasons include gaps', async () => {
    const runner = new FakeRunner([
      batchWorker(box, A),
      reviewerScene(A, { gaps: ['验收标准没覆盖并发'], testGaps: ['A 的用例没覆盖失败路径'] }),
    ]);
    const code = await box.cli(['run', '--continue', '--max', '3'], runner);
    expect(code).toBe(30);

    const journal = queueJournal(box);

    const started = journal.filter((e) => e.event === 'queue.batch_started');
    expect(started).toHaveLength(1);
    expect(started[0]?.batch_id).toBe(A);

    const paused = journal.filter((e) => e.event === 'queue.paused');
    expect(paused).toHaveLength(1);
    const reasons = paused[0]?.reasons;
    expect(Array.isArray(reasons)).toBe(true);
    expect(reasons).toContain('gaps');
  });
});

// ---------------------------------------------------------------------------
// K4: a reviewer tool audit mismatch still stops the queue at once
// ---------------------------------------------------------------------------

describe('K4: audit mismatch stops the queue on the spot', { timeout: 300_000 }, () => {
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

  it('K4: B used one extra tool, exit 30 with reasons ["audit_mismatch"]', async () => {
    const runner = new FakeRunner([
      batchWorker(box, A),
      reviewerScene(A),
      batchWorker(box, B),
      reviewerScene(B, { extraTool: true }),
    ]);
    const code = await box.cli(['run', '--continue', '--max', '3'], runner);
    expect(code).toBe(30);

    const journal = queueJournal(box);
    const auditPaused = journal.filter((e) => e.event === 'queue.paused' && e.batch_id === B);
    expect(auditPaused).toHaveLength(1);
    expect(auditPaused[0]?.reasons).toEqual(['audit_mismatch']);
  });
});

// ---------------------------------------------------------------------------
// K5: single-batch mode never consults the gate
// ---------------------------------------------------------------------------

describe('K5: single-batch mode ignores test_gaps', { timeout: 300_000 }, () => {
  let box: Sandbox;

  beforeEach(async () => {
    box = await Sandbox.create();
    workerSeq = 0;
  });

  afterEach(() => {
    box.dispose();
  });

  it('K5: run <batch> with a test_gaps PASS exits 0', async () => {
    const runner = new FakeRunner([
      batchWorker(box, BATCH),
      reviewerScene(BATCH, { testGaps: ['S2 的用例只断言了不报错'] }),
    ]);
    const code = await box.run(runner);
    expect(code).toBe(0);
  });
});
