// v046-b60 keep behaviour: the segmentation rules v046-b55 established must not
// change (quotes, `|`, `(`, deny reason/event shape, the known heredoc false
// positive). SPEC 16.34, 16.37.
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
const denyPatterns: readonly string[] = config.agent.reviewer.bash_deny;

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

describe('v046-b60 keep: quoting, separators and deny reporting stay as in v046-b55', () => {
  it('K1: echoing a double-quoted "a; git push origin main" is not denied', async () => {
    await expectNotDenied('echo "a; git push origin main"');
  });

  it("K2: echoing a single-quoted 'a; git commit' is not denied", async () => {
    await expectNotDenied("echo 'a; git commit'");
  });

  it('K3: a backslash-escaped double quote inside double quotes does not split', async () => {
    await expectNotDenied('echo "x\\"; git commit -m y"');
  });

  it('K4: "ls | gh api x" is denied', async () => {
    await expectDenied('ls | gh api x');
  });

  it('K4: "true || git push" is denied', async () => {
    await expectDenied('true || git push');
  });

  it('K5: "(gh api repos)" is denied', async () => {
    await expectDenied('(gh api repos)');
  });

  it('K6: "npm test && git log --oneline | head -5" is not denied', async () => {
    await expectNotDenied('npm test && git log --oneline | head -5');
  });

  it('K6: grep for "a; git push" in quotes is not denied', async () => {
    await expectNotDenied('grep -rn "a; git push" src');
  });

  it('K7: "echo a# ; git push" is denied ("#" not preceded by whitespace is no comment)', async () => {
    await expectDenied('echo a# ; git push');
  });

  it('K8: a quoted command substitution with ";" is not denied', async () => {
    await expectNotDenied('echo "$(echo a; git push)"');
  });

  it('K9: "git push origin main" is denied and reports the first pattern in reason and event', async () => {
    const first = denyPatterns[0];
    expect(first).toBeTypeOf('string');
    if (first === undefined) throw new Error('template reviewer bash_deny is empty');
    const command = 'git push origin main';
    const events: unknown[] = [];
    const hook = await getHook('reviewer', (e) => events.push(e));
    const out = await call(hook, command);
    expect(out?.hookSpecificOutput?.permissionDecision).toBe('deny');
    expect(out?.hookSpecificOutput?.permissionDecisionReason).toBe(
      `command matches bash_deny pattern /${first}/`,
    );
    const denied = deniedEvents(events);
    expect(denied).toHaveLength(1);
    expect(denied[0]?.command).toBe(command);
    expect(denied[0]?.pattern).toBe(first);
  });

  it('K10: a heredoc body with "git commit -m x" at column 0 is still denied (known false positive)', async () => {
    await expectDenied("cat > notes.md <<'EOF'\ngit commit -m x\nEOF");
  });
});
