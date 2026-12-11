// Acceptance tests for v046-b65 — [保持] scenarios K1–K3.
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RedCheckFn } from '../../../src/acceptance.js';
import { git } from '../../../src/git.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { renderEntry, type ProgressEntry } from '../../../src/progress.js';
import { formatWhy, loadRuns, projectWhy } from '../../../src/view.js';
import {
  BATCH,
  fooledReviewerScene,
  honestClaims,
  Sandbox,
  TEST_CMD,
  workerScene,
} from '../../support/sandbox.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');

const BACKLOG_WITH_SCENARIOS = `# backlog

## 队列总览

| 优先级 | 批次 | 标题 | 依赖 | 状态 |
|---|---|---|---|---|
| 1 | ${BATCH} | 示例功能 | — | running |

## ${BATCH} 示例功能

优先级：1\u3000依赖：无

条目：
1. 实现 feature.txt 并补测试

验收标准：

| 说明 | 命令 | 期望 |
|---|---|---|
| 全部测试通过 | \`${TEST_CMD}\` | exit 0 |
| 功能文件存在 | \`test -f feature.txt\` | exit 0 |

情形：
- S1 [新] 新增功能 A
- K1 [保持] 已有功能 B

接口：
- src/feature.ts featureFunc
`;

const passingRedCheck: RedCheckFn = () =>
  Promise.resolve({ ok: true as const, problems: [], newTestCount: 1, keepTestCount: 1 });

function testerScene(box: Sandbox): FakeScene {
  return {
    expectRole: 'tester',
    effect: ({ cwd }: FakeSceneContext) => {
      const dir = `test/acceptance/${BATCH}`;
      box.write(`${dir}/new.test.ts`, '// acceptance test\nexport {};\n', cwd);
      box.write(`${dir}/keep.test.ts`, '// keep test\nexport {};\n', cwd);
      box.write(`${dir}/MAP.md`, '# MAP\n\nS1 -> new.test.ts\nK1 -> keep.test.ts\n', cwd);
    },
    result: { exitCode: 0, finalText: 'done' },
  };
}

async function showOutput(box: Sandbox): Promise<string> {
  box.output.length = 0;
  await box.cli(['show', BATCH], undefined);
  return box.output.join('');
}

let box: Sandbox;

beforeEach(async () => {
  box = await Sandbox.create();
});

afterEach(() => {
  box.dispose();
});

describe('K1: worker tool.denied still recorded', () => {
  it('K1: journal has the worker tool.denied and collie show lists it', async () => {
    const base = workerScene(box, {
      passing: 1,
      failing: 0,
      push: true,
      claims: honestClaims(1, true),
    });
    const worker = {
      ...base,
      effect: async (ctx: FakeSceneContext) => {
        ctx.opts.onEvent?.({
          event: 'tool.denied',
          role: 'worker',
          tool: 'Bash',
          command: 'git push',
          pattern: 'p-worker',
        });
        await base.effect?.(ctx);
      },
    } as FakeScene;
    expect(await box.run(new FakeRunner([worker, fooledReviewerScene(box)]))).toBe(0);

    const denied = box.events().filter((e) => e.event === 'tool.denied');
    expect(denied).toHaveLength(1);
    expect(denied[0]?.role).toBe('worker');
    expect(denied[0]?.tool).toBe('Bash');
    expect(denied[0]?.command).toBe('git push');
    expect(denied[0]?.pattern).toBe('p-worker');

    const out = await showOutput(box);
    const start = out.indexOf('tool.denied (');
    expect(start).toBeGreaterThan(-1);
    expect(out.slice(start)).toContain('git push');
  });
});

describe('K2: no denials, no tool.denied', () => {
  it('K2: batch with scenarios, no role emits tool.denied: journal and formatWhy have none', async () => {
    copyFileSync(join(repoRoot, 'AGENT-tester.md'), join(box.root, 'AGENT-tester.md'));
    box.write('docs/backlog.md', BACKLOG_WITH_SCENARIOS);
    await box.commitAll('chore: batch with scenarios');
    await git(box.root, ['push', '-q', 'origin', 'main']);

    const runner = new FakeRunner([
      testerScene(box),
      workerScene(box, { passing: 1, failing: 0, push: true, claims: honestClaims(1, true) }),
      fooledReviewerScene(box),
    ]);
    expect(await box.run(runner, { redCheck: passingRedCheck })).toBe(0);
    expect(runner.calls.map((c) => c.role)).toEqual(['tester', 'worker', 'reviewer']);

    expect(box.eventTypes()).not.toContain('tool.denied');
    const proj = projectWhy(loadRuns(box.root), BATCH);
    expect(proj).not.toBeNull();
    if (proj === null) return;
    const lines = formatWhy(proj).split('\n');
    expect(lines.some((l) => l.startsWith('tool.denied:'))).toBe(false);
  });
});

describe('K3: rule 6 downgrade title unchanged', () => {
  // A reviewer-ran-then-rule-6 run cannot be produced end to end: the
  // pre-arbitration (SPEC 16.29) sees the same evidence and claims and skips the
  // reviewer. So the title is checked on the entry R2 writes after the reviewer ran.
  it('K3: progress title is FIX（reviewer 原判 PASS，规则 6 降级）', () => {
    const entry = {
      batchId: BATCH,
      runId: 'r-1',
      at: '2026-10-19T12:00:00.000Z',
      decision: {
        final: 'FIX',
        original: 'PASS',
        rule: 6,
        reason: 'claimed test counts differ',
        mismatches: [
          {
            rule: 6,
            field: 'tests',
            claimed: { passed: 4, failed: 0 },
            actual: { passed: 5, failed: 0 },
          },
        ],
        failedAcceptance: [],
        downgraded: true,
      },
      evidence: {
        commits_actual: ['dbe90a4036e360312e0f6d3aab6131937ca9161a'],
        verify_results: [{ cmd: TEST_CMD, exit_code: 0, summary: '5 passed, 0 failed' }],
        remote_has_head: true,
        ci_conclusion: 'success',
        ci_run_url: '',
        ci_branch_matched: true,
        deps_diff: [],
        spec_diff_lines: 0,
      },
    };
    const title = renderEntry(entry as unknown as ProgressEntry).split('\n')[0];
    expect(title).toBe(`### ${BATCH} · r-1 · FIX（reviewer 原判 PASS，规则 6 降级）`);
  });
});
