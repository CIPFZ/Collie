// v046-b55 new behaviour: bash_deny applies to every segment of a compound
// command (&&, ;, newline, subshell), not only to the start of the whole string.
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
interface DeniedEvent {
  event: string;
  command?: string;
  pattern?: string;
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

async function getHook(role: AgentRole, onEvent?: (e: unknown) => void): Promise<HookFn> {
  const { query, calls } = scripted();
  const agent = role === 'tester' ? config.agent.tester : config.agent.reviewer;
  const runOpts: RunOptions = {
    role,
    prompt: 'p',
    systemPrompt: 's',
    allowedTools: agent?.allowed_tools ?? config.agent.reviewer.allowed_tools,
    cwd: '/repo',
    maxTurns: agent?.max_turns ?? config.agent.reviewer.max_turns,
    ...(onEvent === undefined ? {} : { onEvent }),
  };
  await new ClaudeRunner(config, { query }).run(runOpts);
  const hookFn = calls[0]?.options?.hooks?.PreToolUse?.[0]?.hooks[0];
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

const deny = config.agent.reviewer.bash_deny;

describe('v046-b55 new: bash_deny checks every segment of a compound command', () => {
  it('S1: "cd /tmp/x && git push origin main" is denied and records one tool.denied with git pattern', async () => {
    // Template reviewer bash_deny: first pattern is the git one, second the gh one.
    expect(deny).toHaveLength(2);
    expect(deny[0]).toMatch(/git/);
    expect(deny[1]).toMatch(/gh/);
    const events: unknown[] = [];
    const hook = await getHook('reviewer', (e) => events.push(e));
    const command = 'cd /tmp/x && git push origin main';
    const out = await call(hook, command);
    expect(out.hookSpecificOutput?.permissionDecision).toBe('deny');
    const denied = events.filter(
      (e) => typeof e === 'object' && e !== null && (e as DeniedEvent).event === 'tool.denied',
    ) as DeniedEvent[];
    expect(denied).toHaveLength(1);
    expect(denied[0]?.command).toBe(command);
    expect(denied[0]?.pattern).toBe(deny[0]);
  });

  it('S2: "npm test; git commit -m x" is denied', async () => {
    const hook = await getHook('reviewer');
    const out = await call(hook, 'npm test; git commit -m x');
    expect(out.hookSpecificOutput?.permissionDecision).toBe('deny');
  });

  it('S3: two lines "npm test" / "git stash" is denied', async () => {
    const hook = await getHook('reviewer');
    const out = await call(hook, 'npm test\ngit stash');
    expect(out.hookSpecificOutput?.permissionDecision).toBe('deny');
  });

  it('S4: "(cd sub && gh api repos)" is denied with the gh pattern', async () => {
    const events: unknown[] = [];
    const hook = await getHook('reviewer', (e) => events.push(e));
    const command = '(cd sub && gh api repos)';
    const out = await call(hook, command);
    expect(out.hookSpecificOutput?.permissionDecision).toBe('deny');
    const denied = events.filter(
      (e) => typeof e === 'object' && e !== null && (e as DeniedEvent).event === 'tool.denied',
    ) as DeniedEvent[];
    expect(denied).toHaveLength(1);
    expect(denied[0]?.pattern).toBe(deny[1]);
  });

  it('S5: tester hook denies "npm test; git commit -m x"', async () => {
    const hook = await getHook('tester');
    const out = await call(hook, 'npm test; git commit -m x');
    expect(out.hookSpecificOutput?.permissionDecision).toBe('deny');
  });
});
