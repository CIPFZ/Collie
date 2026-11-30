// Acceptance tests for v046-b49 — [新] scenarios S1–S6.
// The reviewer may be granted Write/Edit (to experiment in its own working
// directory); touching the main working tree escalates the run.
import { appendFileSync, copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runReviewer, type ReviewerInput } from '../../../src/roles/reviewer.js';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { Verdict } from '../../../src/schema/index.js';
import { BATCH, honestClaims, Sandbox, TEST_CMD, workerScene } from '../../support/sandbox.js';
import { templateConfig } from '../../support/template-config.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const FENCE = '```';
const WRITE_TOOLS = ['Read', 'Glob', 'Grep', 'Bash', 'Write', 'Edit'];

// ---------------------------------------------------------------------------
// S1: runReviewer accepts a whitelist with Write and Edit
// ---------------------------------------------------------------------------

describe('S1: runReviewer with Write/Edit in the whitelist', () => {
  const config = templateConfig();
  const input: ReviewerInput = {
    batch_id: 'v01-b03',
    base_sha: '96d2c1c0000000000000000000000000000000aa',
    head_sha: '080377c8e7829a2298b7e8b54c031138da69785e',
    items: ['verify + git + ci'],
    acceptance: [{ desc: '全部测试通过', cmd: 'npm test', expect: 'exit_zero' }],
    spec_paths: ['SPEC.md#4.2'],
  };
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'collie-b49-s1-'));
    copyFileSync(join(repoRoot, 'AGENT-reviewer.md'), join(root, 'AGENT-reviewer.md'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('S1: does not throw and passes exactly the six tools, in order, to the runner', async () => {
    const widened = {
      ...config,
      agent: {
        ...config.agent,
        reviewer: { ...config.agent.reviewer, allowed_tools: [...WRITE_TOOLS] },
      },
    };
    const runner = new FakeRunner([{ result: { exitCode: 0 } }]);
    await expect(runReviewer(runner, widened, input, root)).resolves.toBeDefined();
    expect(runner.calls).toHaveLength(1);
    expect(runner.calls[0]?.allowedTools).toEqual(WRITE_TOOLS);
  });
});

// ---------------------------------------------------------------------------
// Sandbox scenarios S2–S6
// ---------------------------------------------------------------------------

function passVerdictText(): string {
  const body: Verdict = {
    schema_version: 1,
    batch_id: BATCH,
    verdict: 'PASS',
    evidence: {
      commits_actual: [],
      verify_results: [{ cmd: TEST_CMD, exit_code: 0, summary: '3 passed, 0 failed' }],
      remote_has_head: true,
      ci_conclusion: 'success',
      ci_run_url: '',
      ci_branch_matched: true,
      deps_diff: [],
      spec_diff_lines: 0,
    },
    claim_mismatches: [],
    gaps: [],
    reason: 'all acceptance commands pass',
  };
  return `# 裁决\n\n都对。\n\n${FENCE}json\n${JSON.stringify(body, null, 2)}\n${FENCE}\n`;
}

/** A reviewer that runs `act` before returning a valid PASS verdict. */
function actingReviewerScene(act: (ctx: FakeSceneContext) => void): FakeScene {
  return {
    expectRole: 'reviewer',
    effect: (ctx: FakeSceneContext) => {
      act(ctx);
    },
    result: { exitCode: 0, finalText: passVerdictText() },
  };
}

/** Replaces the allowed_tools line of the [agent.reviewer] section only. */
async function grantReviewerWriteTools(box: Sandbox): Promise<void> {
  const toml = box.read('.collie/collie.toml');
  const lines = toml.split('\n');
  let section = '';
  let replaced = 0;
  const out = lines.map((line) => {
    const header = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (header) section = header[1] ?? '';
    if (section === 'agent.reviewer' && /^\s*allowed_tools\s*=/.test(line)) {
      replaced++;
      return `allowed_tools = ${JSON.stringify(WRITE_TOOLS)}`;
    }
    return line;
  });
  expect(replaced).toBe(1);
  box.write('.collie/collie.toml', out.join('\n'));
  await box.commitAll('chore: grant reviewer Write/Edit');
}

function worker(box: Sandbox): FakeScene {
  return workerScene(box, { passing: 3, failing: 0, push: true, claims: honestClaims(3) });
}

describe('reviewer with write tools in the sandbox', () => {
  let box: Sandbox;

  beforeEach(async () => {
    box = await Sandbox.create();
    await grantReviewerWriteTools(box);
  });

  afterEach(() => {
    box.dispose();
  });

  it('S2: a new file in the main tree escalates (exit 20, reason reviewer_touched_main_tree … stray.txt)', async () => {
    const runner = new FakeRunner([
      worker(box),
      actingReviewerScene(() => {
        box.write('stray.txt', 'oops\n', box.root);
      }),
    ]);
    expect(await box.run(runner)).toBe(20);
    const escalated = box.events().filter((e) => e.event === 'escalated');
    expect(escalated.length).toBeGreaterThan(0);
    const reasons = escalated.map((e) => String((e as unknown as { reason?: unknown }).reason));
    const hit = reasons.find((r) => r.startsWith('reviewer_touched_main_tree'));
    expect(hit).toBeDefined();
    expect(hit).toContain('stray.txt');
  });

  it('S3: editing tracked SPEC.md in the main tree escalates and SPEC.md is restored', async () => {
    const before = box.read('SPEC.md');
    let touched = false;
    const runner = new FakeRunner([
      worker(box),
      actingReviewerScene(() => {
        appendFileSync(join(box.root, 'SPEC.md'), 'reviewer was here\n');
        touched = true;
      }),
    ]);
    expect(await box.run(runner)).toBe(20);
    // The reviewer really ran and modified SPEC.md; the restore is Collie's doing.
    expect(touched).toBe(true);
    expect(box.read('SPEC.md')).toBe(before);
  });

  it('S4: writing probe.txt in its own cwd is fine (exit 0, run.finished PASS)', async () => {
    let probeCwd: string | undefined;
    const runner = new FakeRunner([
      worker(box),
      actingReviewerScene(({ cwd }) => {
        probeCwd = cwd;
        box.write('probe.txt', 'experiment\n', cwd);
      }),
    ]);
    expect(await box.run(runner)).toBe(0);
    expect(probeCwd).toBeDefined();
    const finished = box.events().filter((e) => e.event === 'run.finished');
    expect(finished.at(-1)).toMatchObject({ verdict: 'PASS' });
  });

  it('S5: the reviewer prompt invites scratch files and drops the no-write-tools line', async () => {
    const runner = new FakeRunner([worker(box), actingReviewerScene(() => undefined)]);
    await box.run(runner);
    const call = runner.calls[1];
    expect(call?.role).toBe('reviewer');
    expect(call?.prompt).toContain('你可以在当前目录里写临时文件做实验');
    expect(call?.prompt).not.toContain('你没有写文件的工具');
  });

  it('S6: the untracked stray.txt is still in the main tree after the run', async () => {
    let wrote = false;
    const runner = new FakeRunner([
      worker(box),
      actingReviewerScene(() => {
        box.write('stray.txt', 'oops\n', box.root);
        wrote = true;
      }),
    ]);
    expect(await box.run(runner)).toBe(20);
    expect(wrote).toBe(true);
    expect(existsSync(join(box.root, 'stray.txt'))).toBe(true);
  });
});
