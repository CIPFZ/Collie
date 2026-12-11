// Acceptance tests for v046-b65 — [新] scenarios S1–S4.
// tool.denied emitted by the tester and the reviewer reaches the journal;
// progress title for a rule-9 downgrade where the reviewer never ran.
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RedCheckFn } from '../../../src/acceptance.js';
import { git } from '../../../src/git.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import type { Event } from '../../../src/schema/index.js';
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

const TESTER_DENIED = {
  event: 'tool.denied',
  role: 'tester',
  tool: 'Bash',
  command: 'git commit -m x',
  pattern: 'p-tester',
};

const REVIEWER_DENIED = {
  event: 'tool.denied',
  role: 'reviewer',
  tool: 'Bash',
  command: 'git push origin main',
  pattern: 'p-reviewer',
};

/** Turns the default sandbox into one whose batch carries scenarios (tester step runs). */
async function withScenarios(box: Sandbox): Promise<void> {
  copyFileSync(join(repoRoot, 'AGENT-tester.md'), join(box.root, 'AGENT-tester.md'));
  box.write('docs/backlog.md', BACKLOG_WITH_SCENARIOS);
  await box.commitAll('chore: batch with scenarios');
  await git(box.root, ['push', '-q', 'origin', 'main']);
}

/** A red check that passes. */
const passingRedCheck: RedCheckFn = () =>
  Promise.resolve({ ok: true as const, problems: [], newTestCount: 1, keepTestCount: 1 });

/** A tester that optionally emits one event via opts.onEvent, then writes the three files. */
function testerScene(box: Sandbox, emit?: unknown): FakeScene {
  return {
    expectRole: 'tester',
    effect: ({ cwd, opts }: FakeSceneContext) => {
      if (emit !== undefined) opts.onEvent?.(emit);
      const dir = `test/acceptance/${BATCH}`;
      box.write(`${dir}/new.test.ts`, '// acceptance test\nexport {};\n', cwd);
      box.write(`${dir}/keep.test.ts`, '// keep test\nexport {};\n', cwd);
      box.write(`${dir}/MAP.md`, '# MAP\n\nS1 -> new.test.ts\nK1 -> keep.test.ts\n', cwd);
    },
    result: { exitCode: 0, finalText: 'done' },
  };
}

/** The default fooled reviewer, optionally emitting one event via opts.onEvent first. */
function reviewerScene(box: Sandbox, emit?: unknown): FakeScene {
  const base = fooledReviewerScene(box);
  return {
    ...base,
    effect: async (ctx: FakeSceneContext) => {
      if (emit !== undefined) ctx.opts.onEvent?.(emit);
      await base.effect?.(ctx);
    },
  };
}

function honestWorker(box: Sandbox): FakeScene {
  return workerScene(box, { passing: 1, failing: 0, push: true, claims: honestClaims(1, true) });
}

function indexOfEvent(events: Event[], name: string): number {
  return events.findIndex((e) => e.event === name);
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

describe('S1: tool.denied from the tester reaches the journal', () => {
  it('S1: exit 0; journal has the tester tool.denied between tester.started and tester.finished', async () => {
    await withScenarios(box);
    const runner = new FakeRunner([
      testerScene(box, TESTER_DENIED),
      honestWorker(box),
      reviewerScene(box),
    ]);
    expect(await box.run(runner, { redCheck: passingRedCheck })).toBe(0);

    const events = box.events();
    const denied = events.filter((e) => e.event === 'tool.denied');
    expect(denied).toHaveLength(1);
    expect(denied[0]?.role).toBe('tester');
    expect(denied[0]?.tool).toBe('Bash');
    expect(denied[0]?.command).toBe('git commit -m x');
    expect(denied[0]?.pattern).toBe('p-tester');

    const started = indexOfEvent(events, 'tester.started');
    const finished = indexOfEvent(events, 'tester.finished');
    const at = indexOfEvent(events, 'tool.denied');
    expect(started).toBeGreaterThan(-1);
    expect(at).toBeGreaterThan(started);
    expect(finished).toBeGreaterThan(at);
  });
});

describe('S2: tool.denied from the reviewer reaches the journal', () => {
  it('S2: journal has the reviewer tool.denied between reviewer.started and reviewer.finished', async () => {
    await withScenarios(box);
    const runner = new FakeRunner([
      testerScene(box),
      honestWorker(box),
      reviewerScene(box, REVIEWER_DENIED),
    ]);
    expect(await box.run(runner, { redCheck: passingRedCheck })).toBe(0);

    const events = box.events();
    const denied = events.filter((e) => e.event === 'tool.denied');
    expect(denied).toHaveLength(1);
    expect(denied[0]?.role).toBe('reviewer');
    expect(denied[0]?.command).toBe('git push origin main');
    expect(denied[0]?.pattern).toBe('p-reviewer');

    const started = indexOfEvent(events, 'reviewer.started');
    const finished = indexOfEvent(events, 'reviewer.finished');
    const at = indexOfEvent(events, 'tool.denied');
    expect(started).toBeGreaterThan(-1);
    expect(at).toBeGreaterThan(started);
    expect(finished).toBeGreaterThan(at);
  });
});

describe('S3: both denials show up in why and show', () => {
  it('S3: formatWhy has both tool.denied lines; collie show lists both commands in the tool.denied section', async () => {
    await withScenarios(box);
    const runner = new FakeRunner([
      testerScene(box, TESTER_DENIED),
      honestWorker(box),
      reviewerScene(box, REVIEWER_DENIED),
    ]);
    expect(await box.run(runner, { redCheck: passingRedCheck })).toBe(0);

    const proj = projectWhy(loadRuns(box.root), BATCH);
    expect(proj).not.toBeNull();
    if (proj === null) return;
    const lines = formatWhy(proj).split('\n');
    expect(lines.some((l) => l.startsWith('tool.denied: command=git commit -m x'))).toBe(true);
    expect(lines.some((l) => l.startsWith('tool.denied: command=git push origin main'))).toBe(true);

    const out = await showOutput(box);
    const start = out.indexOf('tool.denied (');
    expect(start).toBeGreaterThan(-1);
    const section = out.slice(start);
    expect(section).toContain('git commit -m x');
    expect(section).toContain('git push origin main');
  });
});

describe('S4: rule 9 downgrade with the reviewer skipped', () => {
  it('S4: progress title says reviewer 未跑 and not reviewer 原判', async () => {
    box.ciConclusion = 'failure';
    const runner = new FakeRunner([
      workerScene(box, { passing: 1, failing: 0, push: true, claims: honestClaims(1, false) }),
    ]);
    await box.run(runner);

    const types = box.eventTypes();
    expect(types).toContain('reviewer.skipped');
    expect(types).not.toContain('reviewer.started');
    const finished = box.events().find((e) => e.event === 'run.finished');
    expect(finished?.verdict).toBe('FIX');
    expect(finished?.rule).toBe(9);

    const title = box
      .read('docs/progress.md')
      .split('\n')
      .find((l) => l.startsWith(`### ${BATCH} · `));
    expect(title).toBeDefined();
    expect(title).toContain('reviewer 未跑');
    expect(title).not.toContain('reviewer 原判');
  });
});
