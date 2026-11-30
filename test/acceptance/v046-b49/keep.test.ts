// Acceptance tests for v046-b49 — [保持] scenarios K1–K2.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runReviewer, type ReviewerInput } from '../../../src/roles/reviewer.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import { fooledReviewerScene, honestClaims, Sandbox, workerScene } from '../../support/sandbox.js';
import { templateConfig } from '../../support/template-config.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');

describe('K1: MultiEdit / NotebookEdit are still refused', () => {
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
    root = mkdtempSync(join(tmpdir(), 'collie-b49-k1-'));
    copyFileSync(join(repoRoot, 'AGENT-reviewer.md'), join(root, 'AGENT-reviewer.md'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it.each(['MultiEdit', 'NotebookEdit'])(
    'K1: refuses a whitelist containing %s and never calls the runner',
    async (tool) => {
      const tainted = {
        ...config,
        agent: {
          ...config.agent,
          reviewer: {
            ...config.agent.reviewer,
            allowed_tools: ['Read', 'Glob', 'Grep', 'Bash', tool],
          },
        },
      };
      const runner = new FakeRunner([{ result: { exitCode: 0 } }]);
      await expect(runReviewer(runner, tainted, input, root)).rejects.toThrow(
        'reviewer must not have write tools',
      );
      expect(runner.calls).toHaveLength(0);
    },
  );
});

describe('K2: default sandbox reviewer has no write tools', () => {
  let box: Sandbox;

  beforeEach(async () => {
    box = await Sandbox.create();
  });

  afterEach(() => {
    box.dispose();
  });

  it('K2: PASS exits 0 and the reviewer prompt says it has no write tools', async () => {
    const runner = new FakeRunner([
      workerScene(box, { passing: 3, failing: 0, push: true, claims: honestClaims(3) }),
      fooledReviewerScene(box),
    ]);
    expect(await box.run(runner)).toBe(0);
    const call = runner.calls[1];
    expect(call?.role).toBe('reviewer');
    expect(call?.prompt).toContain('你没有写文件的工具');
  });
});
