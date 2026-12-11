// v046-b62 [保持]: reviewer still refuses MultiEdit/NotebookEdit; worker/tester tools and models unchanged.
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runReviewer, type ReviewerInput } from '../../../src/roles/reviewer.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import { templateConfig } from '../../support/template-config.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');

const input: ReviewerInput = {
  batch_id: 'v01-b03',
  base_sha: '96d2c1c0000000000000000000000000000000aa',
  head_sha: '080377c8e7829a2298b7e8b54c031138da69785e',
  items: ['reviewer role'],
  acceptance: [{ desc: '全部测试通过', cmd: 'npm test', expect: 'exit_zero' }],
  spec_paths: ['SPEC.md#3.5'],
};

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'collie-b62-keep-'));
  copyFileSync(join(repoRoot, 'AGENT-reviewer.md'), join(root, 'AGENT-reviewer.md'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('v046-b62 keep', () => {
  it.each(['MultiEdit', 'NotebookEdit'])(
    'K1: runReviewer refuses a whitelist containing %s without calling the runner',
    async (tool) => {
      const config = templateConfig();
      const tainted = {
        ...config,
        agent: {
          ...config.agent,
          reviewer: { ...config.agent.reviewer, allowed_tools: ['Read', tool] },
        },
      };
      const runner = new FakeRunner([{ result: { exitCode: 0 } }]);
      await expect(runReviewer(runner, tainted, input, root)).rejects.toThrow(tool);
      expect(runner.calls).toHaveLength(0);
    },
  );

  it('K2: worker and tester allowed_tools are unchanged', () => {
    const config = templateConfig();
    const expected = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash'];
    expect(config.agent.worker.allowed_tools).toEqual(expected);
    expect(config.agent.tester?.allowed_tools).toEqual(expected);
  });

  it('K3: all three roles use claude-opus-5-5 and the template never names claude-opus-4-6', () => {
    const config = templateConfig();
    expect(config.agent.worker.model).toBe('claude-opus-5-5');
    expect(config.agent.reviewer.model).toBe('claude-opus-5-5');
    expect(config.agent.tester?.model).toBe('claude-opus-5-5');
    const raw = readFileSync(join(repoRoot, 'templates', 'collie.toml'), 'utf8');
    expect(raw).not.toContain('claude-opus-4-6');
  });
});
