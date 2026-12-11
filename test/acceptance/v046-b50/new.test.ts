// Acceptance tests for v046-b50 — [新] scenarios S1–S2.
// The reviewer's test_gaps surface in `collie why` (formatWhy text and projectWhy JSON).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import { BATCH, honestClaims, Sandbox, TEST_CMD, workerScene } from '../../support/sandbox.js';

const VIEW_MODULE = '../../../src/view.js';
const FENCE = '```';

/** Reviewer: PASS with test_gaps = ['S2 只断言了不报错']. */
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

describe('S1 & S2: reviewer test_gaps in why output', () => {
  let box: Sandbox;
  let whyText: string;
  let projJson: string;

  beforeEach(async () => {
    box = await Sandbox.create();
    const runner = new FakeRunner([
      workerScene(box, { passing: 47, failing: 0, push: true, claims: honestClaims(47) }),
      reviewerWithTestGaps(box),
    ]);
    await box.run(runner);

    const mod = (await import(VIEW_MODULE)) as unknown as {
      loadRuns: (root: string) => unknown[];
      projectWhy: (runDataList: unknown[], batchId: string) => unknown;
      formatWhy: (proj: unknown) => string;
    };
    const proj = mod.projectWhy(mod.loadRuns(box.root), BATCH);
    whyText = mod.formatWhy(proj);
    projJson = JSON.stringify(proj);
  });

  afterEach(() => {
    box.dispose();
  });

  it('S1: formatWhy has a line exactly `test_gaps: ["S2 只断言了不报错"]`', () => {
    const lines = whyText.split('\n');
    expect(lines).toContain('test_gaps: ["S2 只断言了不报错"]');
  });

  it('S2: JSON.stringify(projectWhy) contains "testGaps":["S2 只断言了不报错"]', () => {
    expect(projJson).toContain('"testGaps":["S2 只断言了不报错"]');
  });
});
