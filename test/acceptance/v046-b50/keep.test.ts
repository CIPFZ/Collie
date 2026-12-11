// Acceptance tests for v046-b50 — [保持] scenarios K1–K2.
import { afterEach, describe, expect, it } from 'vitest';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import {
  BATCH,
  fooledReviewerScene,
  honestClaims,
  Sandbox,
  TEST_CMD,
  workerScene,
} from '../../support/sandbox.js';
import { formatWhy, loadRuns, projectWhy } from '../../../src/view.js';

const FENCE = '```';

/** Reviewer: PASS with test_gaps = ['S2 只断言了不报错'] (same as new.test.ts S1). */
function reviewerWithTestGaps(box: Sandbox): FakeScene {
  const body = {
    schema_version: 1,
    batch_id: BATCH,
    verdict: 'PASS',
    evidence: {
      commits_actual: [],
      verify_results: [{ cmd: TEST_CMD, exit_code: 0, summary: '47 passed, 0 failed' }],
      remote_has_head: true,
      ci_conclusion: 'success',
      ci_run_url: '',
      ci_branch_matched: true,
      deps_diff: [],
      spec_diff_lines: 0,
    },
    claim_mismatches: [],
    gaps: [],
    reason: 'pass with test_gaps',
    test_gaps: ['S2 只断言了不报错'],
  };
  return {
    expectRole: 'reviewer',
    effect: ({ cwd }: FakeSceneContext) => {
      box.reviewerCwd = cwd;
    },
    result: {
      exitCode: 0,
      finalText: `# 裁决\n\n通过但有测试空白。\n\n${FENCE}json\n${JSON.stringify(body, null, 2)}\n${FENCE}\n`,
    },
  };
}

async function runAndProject(
  box: Sandbox,
  reviewer: FakeScene,
): Promise<{ text: string; json: string }> {
  const runner = new FakeRunner([
    workerScene(box, { passing: 47, failing: 0, push: true, claims: honestClaims(47) }),
    reviewer,
  ]);
  await box.run(runner);
  const proj = projectWhy(loadRuns(box.root), BATCH);
  expect(proj).not.toBeNull();
  if (proj === null) throw new Error('projectWhy returned null');
  return { text: formatWhy(proj), json: JSON.stringify(proj) };
}

describe('K1: reviewer verdict without test_gaps', () => {
  let box: Sandbox | undefined;

  afterEach(() => {
    box?.dispose();
    box = undefined;
  });

  it('K1: no line starting with test_gaps: and no testGaps key in projection', async () => {
    box = await Sandbox.create();
    const { text, json } = await runAndProject(box, fooledReviewerScene(box, 'PASS'));
    const lines = text.split('\n');
    // sanity: the reviewer did run and is shown
    expect(lines.some((l) => l.startsWith('reviewer: PASS'))).toBe(true);
    expect(lines.filter((l) => l.startsWith('test_gaps:'))).toEqual([]);
    expect(json).not.toContain('testGaps');
  });
});

describe('K2: reviewer line still present with test_gaps', () => {
  let box: Sandbox | undefined;

  afterEach(() => {
    box?.dispose();
    box = undefined;
  });

  it('K2: formatWhy has a line starting with `reviewer: PASS`', async () => {
    box = await Sandbox.create();
    const { text } = await runAndProject(box, reviewerWithTestGaps(box));
    const lines = text.split('\n');
    expect(lines.some((l) => l.startsWith('reviewer: PASS'))).toBe(true);
  });
});
