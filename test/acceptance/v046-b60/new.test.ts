// v046-b60 new behaviour (SPEC 16.37): the bash_deny splitter also treats an
// unquoted `)` as a separator, strips shell keywords at the start of a segment,
// and ignores `#` comments. Every case runs through the reviewer hook built from
// the template config.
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

async function call(hook: HookFn, command: string): Promise<HookOut | undefined> {
  return (await hook(bashInput(command), 'tu_1', {
    signal: AbortSignal.timeout(5000),
  })) as HookOut | undefined;
}

function deniedEvents(events: unknown[]): DeniedEvent[] {
  return events.filter(
    (e) => typeof e === 'object' && e !== null && (e as DeniedEvent).event === 'tool.denied',
  ) as DeniedEvent[];
}

/** Runs one command through the reviewer hook and collects the event stream. */
async function runCommand(command: string): Promise<{ out?: HookOut; denied: DeniedEvent[] }> {
  const events: unknown[] = [];
  const hook = await getHook('reviewer', (e) => events.push(e));
  const out = await call(hook, command);
  return { ...(out === undefined ? {} : { out }), denied: deniedEvents(events) };
}

/** The command must be refused: one tool.denied for the whole command. */
async function expectDenied(command: string): Promise<void> {
  const { out, denied } = await runCommand(command);
  expect(out?.hookSpecificOutput?.permissionDecision).toBe('deny');
  expect(denied).toHaveLength(1);
  expect(denied[0]?.command).toBe(command);
}

/** The command must be allowed through: no deny, no tool.denied event. */
async function expectNotDenied(command: string): Promise<void> {
  const { out, denied } = await runCommand(command);
  expect(out?.hookSpecificOutput?.permissionDecision).not.toBe('deny');
  expect(denied).toHaveLength(0);
}

describe('v046-b60 new: ")", leading keywords and comments in bash_deny segments (SPEC 16.37)', () => {
  it('S1: "(git stash)" is denied', async () => {
    await expectDenied('(git stash)');
  });

  it('S2: "if true; then git push; fi" is denied', async () => {
    await expectDenied('if true; then git push; fi');
  });

  it('S3: "for x in a; do git push; done" is denied', async () => {
    await expectDenied('for x in a; do git push; done');
  });

  it('S4: "{ git push; }" is denied', async () => {
    await expectDenied('{ git push; }');
  });

  it('S5: "time git push" is denied', async () => {
    await expectDenied('time git push');
  });

  it('S5: "! git push" is denied', async () => {
    await expectDenied('! git push');
  });

  it('S6: a comment line does not hide the next line\'s "git push origin main"', async () => {
    await expectDenied("# don't do this\ngit push origin main");
  });

  it('S7: "echo hi # ; git push" is not denied (the rest of the line is a comment)', async () => {
    await expectNotDenied('echo hi # ; git push');
  });

  it('S8: "case a in a) git push;; esac" is denied', async () => {
    await expectDenied('case a in a) git push;; esac');
  });

  it('S9: "echo $(git push)" is denied', async () => {
    await expectDenied('echo $(git push)');
  });
});
