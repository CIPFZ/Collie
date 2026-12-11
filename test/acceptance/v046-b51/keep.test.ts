// Acceptance tests for v046-b51 — [保持] scenarios K1–K4.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ClaudeRunner,
  type ClaudeQuery,
  type ClaudeQueryParams,
} from '../../../src/runner/claude.js';
import type { RunOptions } from '../../../src/runner/index.js';
import type { FakeScene } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import { honestClaims, Sandbox, workerScene } from '../../support/sandbox.js';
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

function opts(overrides: Partial<RunOptions>): RunOptions {
  return {
    role: 'worker',
    prompt: 'do the batch',
    systemPrompt: 'system',
    allowedTools: config.agent.worker.allowed_tools,
    cwd: '/repo',
    maxTurns: config.agent.worker.max_turns,
    ...overrides,
  };
}

describe('v046-b51 keep: ClaudeRunner options', () => {
  it('K1: reviewer with six tools → options.tools and options.allowedTools are exactly those six', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(writableReviewerConfig, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: [...SIX_TOOLS],
        maxTurns: config.agent.reviewer.max_turns,
      }),
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options?.tools).toEqual(SIX_TOOLS);
    expect(calls[0]?.options?.allowedTools).toEqual(SIX_TOOLS);
  });

  it('K2: worker options have no disallowedTools key', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts({}));
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options).toBeDefined();
    expect(calls[0]?.options).not.toHaveProperty('disallowedTools');
  });

  it('K2: tester options have no disallowedTools key', async () => {
    const tester = config.agent.tester;
    expect(tester).toBeDefined();
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(
      opts({
        role: 'tester',
        allowedTools: tester?.allowed_tools ?? [],
        maxTurns: tester?.max_turns ?? 100,
      }),
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options).toBeDefined();
    expect(calls[0]?.options).not.toHaveProperty('disallowedTools');
  });
});

/** Gives the sandbox reviewer Write and Edit, committed. */
async function reviewerWithWriteTools(box: Sandbox): Promise<void> {
  const toml = box.read('.collie/collie.toml');
  const lines = toml.split('\n');
  const start = lines.findIndex((l) => l.trim() === '[agent.reviewer]');
  expect(start).toBeGreaterThanOrEqual(0);
  let replaced = false;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (line.trim().startsWith('[')) break;
    if (/^\s*allowed_tools\s*=/.test(line)) {
      lines[i] = `allowed_tools = ${JSON.stringify(SIX_TOOLS)}`;
      replaced = true;
      break;
    }
  }
  expect(replaced).toBe(true);
  box.write('.collie/collie.toml', lines.join('\n'));
  await box.commitAll('chore: reviewer may write');
}

function escalatedReasons(box: Sandbox): string[] {
  return box
    .events()
    .filter((e) => e.event === 'escalated')
    .map((e) => {
      const data = e as unknown as { reason?: unknown; data?: { reason?: unknown } };
      const reason = data.reason ?? data.data?.reason;
      return typeof reason === 'string' ? reason : '';
    });
}

describe('v046-b51 keep: reviewer touching the main tree', () => {
  let box: Sandbox | undefined;
  afterEach(() => {
    box?.dispose();
    box = undefined;
  });

  it('K3: reviewer writes stray.txt in the main tree then crashes → exit 20, escalated, file kept', async () => {
    box = await Sandbox.create();
    const sb = box;
    await reviewerWithWriteTools(sb);
    const reviewer: FakeScene = {
      expectRole: 'reviewer',
      effect: () => {
        sb.write('stray.txt', 'stray\n', sb.root);
      },
      error: new Error('reviewer crashed'),
    };
    const runner = new FakeRunner([
      workerScene(sb, { passing: 3, failing: 0, push: true, claims: honestClaims(3) }),
      reviewer,
    ]);
    const code = await sb.run(runner);
    expect(code).toBe(20);
    const hits = escalatedReasons(sb).filter(
      (r) => r.startsWith('reviewer_touched_main_tree') && r.includes('stray.txt'),
    );
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(existsSync(join(sb.root, 'stray.txt'))).toBe(true);
  });

  it('K4: reviewer appends to tracked SPEC.md, verdict unparseable → exit 20, escalated, SPEC.md restored', async () => {
    box = await Sandbox.create();
    const sb = box;
    await reviewerWithWriteTools(sb);
    const before = sb.read('SPEC.md');
    const reviewer: FakeScene = {
      expectRole: 'reviewer',
      effect: () => {
        sb.write('SPEC.md', `${before}reviewer was here\n`, sb.root);
      },
      result: { exitCode: 0, finalText: '# 裁决\n\n我看过了，没有结论块。\n' },
    };
    const runner = new FakeRunner([
      workerScene(sb, { passing: 3, failing: 0, push: true, claims: honestClaims(3) }),
      reviewer,
    ]);
    const code = await sb.run(runner);
    expect(code).toBe(20);
    const hits = escalatedReasons(sb).filter(
      (r) => r.startsWith('reviewer_touched_main_tree') && r.includes('SPEC.md'),
    );
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(sb.read('SPEC.md')).toBe(before);
  });
});
