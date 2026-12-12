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

// SPEC 16.48 (v046-b73): behaviour that must not change.
describe('K1: reviewer hook allows unlisted subcommands with global options', () => {
  it('K1: reviewer allows git -C . status', async () => {
    expect(await resultFor('reviewer', 'git -C . status')).toEqual({});
  });

  it('K1: reviewer allows git --no-pager log', async () => {
    expect(await resultFor('reviewer', 'git --no-pager log')).toEqual({});
  });

  it('K1: reviewer allows git -C . log --oneline --grep commit', async () => {
    expect(await resultFor('reviewer', 'git -C . log --oneline --grep commit')).toEqual({});
  });

  it('K1: reviewer allows git -C . restore src', async () => {
    expect(await resultFor('reviewer', 'git -C . restore src')).toEqual({});
  });

  it('K1: reviewer allows git restore src', async () => {
    expect(await resultFor('reviewer', 'git restore src')).toEqual({});
  });

  it('K1: reviewer allows git -C . fetch origin', async () => {
    expect(await resultFor('reviewer', 'git -C . fetch origin')).toEqual({});
  });

  it('K1: reviewer allows git -C . ls-remote origin main', async () => {
    expect(await resultFor('reviewer', 'git -C . ls-remote origin main')).toEqual({});
  });

  it('K1: reviewer allows git -C . merge-base --is-ancestor a b', async () => {
    expect(await resultFor('reviewer', 'git -C . merge-base --is-ancestor a b')).toEqual({});
  });

  it('K1: reviewer allows git --version', async () => {
    expect(await resultFor('reviewer', 'git --version')).toEqual({});
  });
});

describe('K2: existing list behaviour unchanged', () => {
  it('K2: reviewer denies cd x && git push', async () => {
    expect(await decisionFor('reviewer', 'cd x && git push')).toBe('deny');
  });

  it('K2: reviewer denies git checkout -- src', async () => {
    expect(await decisionFor('reviewer', 'git checkout -- src')).toBe('deny');
  });

  it('K2: reviewer denies git stash', async () => {
    expect(await decisionFor('reviewer', 'git stash')).toBe('deny');
  });

  it('K2: reviewer denies git branch -D x', async () => {
    expect(await decisionFor('reviewer', 'git branch -D x')).toBe('deny');
  });

  it('K2: reviewer denies gh api repos', async () => {
    expect(await decisionFor('reviewer', 'gh api repos')).toBe('deny');
  });

  it('K2: reviewer allows git merge-base --is-ancestor a b', async () => {
    expect(await resultFor('reviewer', 'git merge-base --is-ancestor a b')).toEqual({});
  });

  it('K2: reviewer allows git branch -v', async () => {
    expect(await resultFor('reviewer', 'git branch -v')).toEqual({});
  });
});
