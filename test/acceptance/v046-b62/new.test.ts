// v046-b62 [新]: the template grants the reviewer Write and Edit (SPEC 16.32).
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runReviewer, type ReviewerInput } from '../../../src/roles/reviewer.js';
import {
  ClaudeRunner,
  type ClaudeQuery,
  type ClaudeQueryParams,
} from '../../../src/runner/claude.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import { templateConfig } from '../../support/template-config.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const SIX = ['Read', 'Glob', 'Grep', 'Bash', 'Write', 'Edit'];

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
  root = mkdtempSync(join(tmpdir(), 'collie-b62-new-'));
  copyFileSync(join(repoRoot, 'AGENT-reviewer.md'), join(root, 'AGENT-reviewer.md'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function scripted(): { query: ClaudeQuery; calls: ClaudeQueryParams[] } {
  const calls: ClaudeQueryParams[] = [];
  const query: ClaudeQuery = async function* (params) {
    calls.push(params);
    await Promise.resolve();
    yield {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: '# verdict',
      session_id: 'session-1',
      usage: { input_tokens: 1, output_tokens: 1 },
      total_cost_usd: 0,
    };
  };
  return { query, calls };
}

describe('v046-b62 new', () => {
  it('S1: template reviewer allowed_tools is exactly the six tools in order', () => {
    expect(templateConfig().agent.reviewer.allowed_tools).toEqual(SIX);
  });

  it('S2: runReviewer with the template config passes six tools and the scratch-write prompt line', async () => {
    const config = templateConfig();
    const runner = new FakeRunner([{ result: { exitCode: 0 } }]);
    await expect(runReviewer(runner, config, input, root)).resolves.not.toThrow();
    expect(runner.calls).toHaveLength(1);
    expect(runner.calls[0]?.allowedTools).toEqual(SIX);
    const prompt = runner.calls[0]?.prompt ?? '';
    expect(prompt).toContain('你可以在当前目录里写临时文件做实验');
    expect(prompt).not.toContain('你没有写文件的工具');
  });

  it('S3: ClaudeRunner as reviewer with template tools sends six tools and disallows MultiEdit/NotebookEdit', async () => {
    const config = templateConfig();
    const { query, calls } = scripted();
    await new ClaudeRunner(config, { query }).run({
      role: 'reviewer',
      prompt: 'review',
      systemPrompt: 'system',
      allowedTools: config.agent.reviewer.allowed_tools,
      cwd: '/repo',
      maxTurns: config.agent.reviewer.max_turns,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options?.tools).toEqual(SIX);
    expect(calls[0]?.options?.allowedTools).toEqual(SIX);
    expect(calls[0]?.options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit']);
  });
});
