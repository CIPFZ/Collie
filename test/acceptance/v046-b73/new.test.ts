import { describe, expect, it } from 'vitest';
import {
  ClaudeRunner,
  type ClaudeQuery,
  type ClaudeQueryParams,
  type HookInput,
} from '../../../src/runner/claude.js';
import { templateConfig } from '../../support/template-config.js';

const config = templateConfig();

type HookFn = (input: HookInput, id: string, opts: { signal: AbortSignal }) => Promise<unknown>;

const success = (): unknown => ({
  type: 'result',
  subtype: 'success',
  is_error: false,
  result: '# verdict',
  session_id: 'session-1',
  usage: { input_tokens: 1, output_tokens: 1 },
  total_cost_usd: 0,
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

/** Runs once as `role` with the template config and returns the PreToolUse hook. */
async function getHook(role: 'reviewer' | 'tester'): Promise<HookFn> {
  const agent = config.agent[role];
  if (agent === undefined) throw new Error(`template config has no [agent.${role}]`);
  const { query, calls } = scripted([success()]);
  await new ClaudeRunner(config, { query }).run({
    role,
    prompt: 'p',
    systemPrompt: 'system',
    allowedTools: agent.allowed_tools,
    cwd: '/repo',
    maxTurns: agent.max_turns,
  });
  const hookFn = calls[0]?.options?.hooks?.PreToolUse?.[0]?.hooks[0];
  expect(hookFn).toBeTypeOf('function');
  return hookFn as unknown as HookFn;
}

/** Feeds one Bash command to the role's hook and returns the hook's raw result. */
async function resultFor(role: 'reviewer' | 'tester', command: string): Promise<unknown> {
  const hookFn = await getHook(role);
  const input = {
    hook_event_name: 'PreToolUse',
    tool_name: 'Bash',
    tool_input: { command },
    tool_use_id: 'tu_b73',
  } as unknown as HookInput;
  return hookFn(input, 'tu_b73', { signal: AbortSignal.timeout(5000) });
}

/** Returns 'deny' when the hook rejects, undefined when it allows. */
async function decisionFor(
  role: 'reviewer' | 'tester',
  command: string,
): Promise<string | undefined> {
  const result = await resultFor(role, command);
  return (result as { hookSpecificOutput?: { permissionDecision?: string } }).hookSpecificOutput
    ?.permissionDecision;
}

// SPEC 16.48 (v046-b73): template bash_deny understands git global options; list gains switch, clean.
describe('S1: reviewer hook denies listed subcommands after global options', () => {
  it('S1: reviewer denies git -C . push', async () => {
    expect(await decisionFor('reviewer', 'git -C . push')).toBe('deny');
  });

  it('S1: reviewer denies git -C "$D/proj" push -q "$D/origin.git" HEAD:main', async () => {
    expect(
      await decisionFor('reviewer', 'git -C "$D/proj" push -q "$D/origin.git" HEAD:main'),
    ).toBe('deny');
  });

  it('S1: reviewer denies git -c core.hooksPath=/x -C . commit -m x', async () => {
    expect(await decisionFor('reviewer', 'git -c core.hooksPath=/x -C . commit -m x')).toBe('deny');
  });

  it('S1: reviewer denies git --no-pager --git-dir=/x push origin main', async () => {
    expect(await decisionFor('reviewer', 'git --no-pager --git-dir=/x push origin main')).toBe(
      'deny',
    );
  });

  it('S1: reviewer denies git --git-dir /x push origin main', async () => {
    expect(await decisionFor('reviewer', 'git --git-dir /x push origin main')).toBe('deny');
  });

  it('S1: reviewer denies git -C /data/workspace/collie-ops clean -fdx', async () => {
    expect(await decisionFor('reviewer', 'git -C /data/workspace/collie-ops clean -fdx')).toBe(
      'deny',
    );
  });

  it('S1: reviewer denies git -C . switch main', async () => {
    expect(await decisionFor('reviewer', 'git -C . switch main')).toBe('deny');
  });
});

describe('S2: reviewer hook denies switch and clean without options', () => {
  it('S2: reviewer denies git switch main', async () => {
    expect(await decisionFor('reviewer', 'git switch main')).toBe('deny');
  });

  it('S2: reviewer denies git switch -c tmp', async () => {
    expect(await decisionFor('reviewer', 'git switch -c tmp')).toBe('deny');
  });

  it('S2: reviewer denies git clean -fdx', async () => {
    expect(await decisionFor('reviewer', 'git clean -fdx')).toBe('deny');
  });
});

describe('S3: tester hook denies the same', () => {
  it('S3: tester denies git -C . push', async () => {
    expect(await decisionFor('tester', 'git -C . push')).toBe('deny');
  });

  it('S3: tester denies git switch main', async () => {
    expect(await decisionFor('tester', 'git switch main')).toBe('deny');
  });

  it('S3: tester denies git clean -fdx', async () => {
    expect(await decisionFor('tester', 'git clean -fdx')).toBe('deny');
  });
});
