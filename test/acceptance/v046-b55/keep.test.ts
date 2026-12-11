// v046-b55 keep: quoted text is not a command, read-only pipelines stay allowed,
// single-command decisions, deny reason and hook presence are unchanged.
import { describe, expect, it } from 'vitest';
import {
  ClaudeRunner,
  type ClaudeQuery,
  type ClaudeQueryParams,
  type HookInput,
} from '../../../src/runner/claude.js';
import type { AgentRole, RunOptions } from '../../../src/runner/index.js';
import { templateConfig } from '../../support/template-config.js';

const config = templateConfig();

type HookFn = (input: HookInput, id: string, opts: { signal: AbortSignal }) => Promise<unknown>;
interface HookOut {
  hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string };
}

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

async function runAs(
  role: AgentRole,
  cfg: typeof config = config,
): Promise<ClaudeQueryParams | undefined> {
  const { query, calls } = scripted();
  const agent = role === 'worker' ? cfg.agent.worker : cfg.agent.reviewer;
  const runOpts: RunOptions = {
    role,
    prompt: 'p',
    systemPrompt: 's',
    allowedTools: agent.allowed_tools,
    cwd: '/repo',
    maxTurns: agent.max_turns,
  };
  await new ClaudeRunner(cfg, { query }).run(runOpts);
  return calls[0];
}

async function getHook(): Promise<HookFn> {
  const params = await runAs('reviewer');
  const hookFn = params?.options?.hooks?.PreToolUse?.[0]?.hooks[0];
  expect(hookFn).toBeTypeOf('function');
  return hookFn as unknown as HookFn;
}

function bashInput(command: string): HookInput {
  return {
    hook_event_name: 'PreToolUse',
    tool_name: 'Bash',
    tool_input: { command },
    tool_use_id: 'tu_test',
  } as unknown as HookInput;
}

async function call(hook: HookFn, command: string): Promise<HookOut> {
  return (await hook(bashInput(command), 'tu_1', {
    signal: AbortSignal.timeout(5000),
  })) as HookOut;
}

describe('v046-b55 keep: bash_deny behaviour that must not change', () => {
  it('K1: quoted git commands inside echo are not denied', async () => {
    const hook = await getHook();
    expect((await call(hook, 'echo "a; git commit"')).hookSpecificOutput).toBeUndefined();
    expect((await call(hook, "echo 'git push'")).hookSpecificOutput).toBeUndefined();
  });

  it('K2: "npm test && git log --oneline | head -5" is not denied', async () => {
    const hook = await getHook();
    const out = await call(hook, 'npm test && git log --oneline | head -5');
    expect(out.hookSpecificOutput).toBeUndefined();
  });

  it('K3: single commands keep their decisions', async () => {
    const hook = await getHook();
    for (const cmd of ['git push origin main', 'git merge x', 'git stash', 'gh api repos']) {
      expect((await call(hook, cmd)).hookSpecificOutput?.permissionDecision, cmd).toBe('deny');
    }
    for (const cmd of [
      'git merge-base --is-ancestor a b',
      'git branch -v',
      'git log --oneline',
      'npm test',
    ]) {
      expect((await call(hook, cmd)).hookSpecificOutput, cmd).toBeUndefined();
    }
  });

  it('K4: deny reason names the first pattern', async () => {
    const hook = await getHook();
    const out = await call(hook, 'git push origin main');
    const first = config.agent.reviewer.bash_deny[0] ?? '';
    expect(first).not.toBe('');
    expect(out.hookSpecificOutput?.permissionDecisionReason).toBe(
      `command matches bash_deny pattern /${first}/`,
    );
  });

  it('K5: worker has no PreToolUse; reviewer with empty bash_deny has none either', async () => {
    const worker = await runAs('worker');
    expect(worker).toBeDefined();
    expect(worker?.options?.hooks?.PreToolUse).toBeUndefined();
    const noDeny: typeof config = {
      ...config,
      agent: { ...config.agent, reviewer: { ...config.agent.reviewer, bash_deny: [] } },
    };
    const reviewer = await runAs('reviewer', noDeny);
    expect(reviewer).toBeDefined();
    expect(reviewer?.options?.hooks?.PreToolUse).toBeUndefined();
  });
});
