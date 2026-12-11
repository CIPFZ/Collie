// Acceptance tests for v046-b51 — [新] scenarios S1–S2.
// The reviewer's disallowedTools must be exactly ['MultiEdit', 'NotebookEdit'].
import { describe, expect, it } from 'vitest';
import {
  ClaudeRunner,
  type ClaudeQuery,
  type ClaudeQueryParams,
} from '../../../src/runner/claude.js';
import type { RunOptions } from '../../../src/runner/index.js';
import { templateConfig } from '../../support/template-config.js';

const config = templateConfig();
const SIX_TOOLS = ['Read', 'Glob', 'Grep', 'Bash', 'Write', 'Edit'];
/** Template config with the reviewer whitelist widened to the six tools (the runner rejects tools beyond it). */
const writableReviewerConfig: typeof config = {
  ...config,
  agent: {
    ...config.agent,
    reviewer: { ...config.agent.reviewer, allowed_tools: [...SIX_TOOLS] },
  },
};

const success = (): unknown => ({
  type: 'result',
  subtype: 'success',
  is_error: false,
  result: '# verdict',
  session_id: 'session-1',
  usage: { input_tokens: 1200, output_tokens: 300 },
  total_cost_usd: 0.25,
});

function scripted(messages: unknown[]): { query: ClaudeQuery; calls: ClaudeQueryParams[] } {
  const calls: ClaudeQueryParams[] = [];
  const query: ClaudeQuery = async function* (params) {
    calls.push(params);
    await Promise.resolve();
    for (const message of messages) yield message;
  };
  return { query, calls };
}

function reviewerOpts(allowedTools: string[]): RunOptions {
  return {
    role: 'reviewer',
    prompt: 'review the batch',
    systemPrompt: 'system',
    allowedTools,
    cwd: '/repo',
    maxTurns: config.agent.reviewer.max_turns,
  };
}

describe('v046-b51 new: reviewer disallowedTools', () => {
  it('S1: reviewer with Write/Edit allowed → disallowedTools is exactly [MultiEdit, NotebookEdit]', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(writableReviewerConfig, { query }).run(reviewerOpts([...SIX_TOOLS]));
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit']);
  });

  it('S2: reviewer with template tools → disallowedTools is exactly [MultiEdit, NotebookEdit]', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(
      reviewerOpts([...config.agent.reviewer.allowed_tools]),
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit']);
  });
});
