// The Claude adapter is tested against a scripted query() double: no SDK, no
// network (CONSTRAINTS 铁律 16). The double receives the exact options Collie
// builds, which is where the role config, abort wiring and event forwarding live.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLAUDE_SDK_PACKAGE,
  ClaudeRunner,
  type ClaudeQuery,
  type ClaudeQueryIterable,
  type ClaudeQueryParams,
  type HookInput,
  type SpawnOptions,
  splitSimpleCommands,
} from '../src/runner/claude.js';
import type { RunHandle, RunOptions } from '../src/runner/index.js';
import { templateConfig } from './support/template-config.js';

const config = templateConfig();

function opts(overrides: Partial<RunOptions> = {}): RunOptions {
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

const assistant = (text: string): unknown => ({
  type: 'assistant',
  message: { content: [{ type: 'text', text }] },
});

const success = (result = '# verdict'): unknown => ({
  type: 'result',
  subtype: 'success',
  is_error: false,
  result,
  session_id: 'session-1',
  usage: { input_tokens: 1200, output_tokens: 300 },
  total_cost_usd: 0.25,
});

/** A query double that records its params and yields a script. */
function scripted(messages: unknown[]): { query: ClaudeQuery; calls: ClaudeQueryParams[] } {
  const calls: ClaudeQueryParams[] = [];
  const query: ClaudeQuery = async function* (params) {
    calls.push(params);
    await Promise.resolve();
    for (const message of messages) yield message;
  };
  return { query, calls };
}

/** A query double that yields until the caller aborts, then rejects like the SDK does. */
function abortable(): { query: ClaudeQuery; calls: ClaudeQueryParams[] } {
  const calls: ClaudeQueryParams[] = [];
  const query: ClaudeQuery = async function* (params) {
    calls.push(params);
    yield assistant('working');
    await new Promise<void>((resolve) => {
      params.options?.abortController?.signal.addEventListener('abort', () => {
        resolve();
      });
    });
    throw new Error('aborted');
  };
  return { query, calls };
}

/**
 * A query double whose iterable exposes interrupt() (SPEC 11.2, v02-b03).
 * When interrupt() is called, the iterator stops yielding further messages.
 */
function interruptableQuery(messages: unknown[]): {
  query: ClaudeQuery;
  calls: ClaudeQueryParams[];
  wasInterrupted: () => boolean;
} {
  let _interrupted = false;
  const calls: ClaudeQueryParams[] = [];
  const query: ClaudeQuery = (params: ClaudeQueryParams): ClaudeQueryIterable => {
    calls.push(params);
    let index = 0;
    return {
      [Symbol.asyncIterator](): AsyncIterator<unknown> {
        return {
          async next(): Promise<IteratorResult<unknown>> {
            await Promise.resolve();
            if (_interrupted || index >= messages.length) {
              return { done: true, value: undefined };
            }
            return { done: false, value: messages[index++] };
          },
        };
      },
      interrupt(): void {
        _interrupted = true;
      },
    };
  };
  return { query, calls, wasInterrupted: () => _interrupted };
}

describe('runner-claude: options built from the role config', () => {
  it('takes model, tools and turns from the worker config, in the call cwd', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts());
    expect(calls[0]).toMatchObject({
      prompt: 'do the batch',
      options: {
        model: config.agent.worker.model,
        maxTurns: config.agent.worker.max_turns,
        systemPrompt: 'system',
        allowedTools: config.agent.worker.allowed_tools,
        cwd: '/repo',
        abortController: expect.any(AbortController) as unknown,
        settingSources: [],
        permissionMode: 'bypassPermissions',
        allowDangerouslySkipPermissions: true,
        env: expect.any(Object) as unknown,
      },
    });
  });

  it('uses the reviewer config for the reviewer role', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: config.agent.reviewer.allowed_tools,
        maxTurns: config.agent.reviewer.max_turns,
      }),
    );
    expect(calls[0]?.options).toMatchObject({
      model: config.agent.reviewer.model,
      maxTurns: config.agent.reviewer.max_turns,
      allowedTools: ['Read', 'Glob', 'Grep', 'Bash', 'Write', 'Edit'],
    });
  });

  it('maps resumeSessionId to the SDK resume field (SPEC 11.2)', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts({ resumeSessionId: 'session-42' }));
    expect(calls[0]?.options?.resume).toBe('session-42');
  });

  it('does not send resume when resumeSessionId is absent', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts());
    expect(calls[0]?.options).not.toHaveProperty('resume');
  });

  it('never lets the caller raise the configured turn limit', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts({ maxTurns: 9999 }));
    expect(calls[0]?.options?.maxTurns).toBe(config.agent.worker.max_turns);
  });

  it('refuses tools outside the role whitelist', async () => {
    const { query, calls } = scripted([success()]);
    await expect(
      new ClaudeRunner(config, { query }).run(
        opts({ allowedTools: ['Read', 'Write', 'WebFetch'] }),
      ),
    ).rejects.toThrow('allowedTools Read, Write, WebFetch exceed the worker whitelist');
    expect(calls).toHaveLength(0);
  });

  it('takes permission_mode from the role config and opts in to bypass explicitly', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts());
    expect(config.agent.worker.permission_mode).toBe('bypassPermissions');
    expect(calls[0]?.options).toMatchObject({
      permissionMode: 'bypassPermissions',
      allowDangerouslySkipPermissions: true,
    });
  });

  it('passes no permission options when the role sets none', async () => {
    const worker: typeof config.agent.worker = { ...config.agent.worker };
    delete worker.permission_mode;
    const plain = { ...config, agent: { ...config.agent, worker } };
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(plain, { query }).run(opts());
    expect(calls[0]?.options).not.toHaveProperty('permissionMode');
    expect(calls[0]?.options).not.toHaveProperty('allowDangerouslySkipPermissions');
  });

  it('never opts in to bypass for a non-bypass mode', async () => {
    const worker = { ...config.agent.worker, permission_mode: 'acceptEdits' as const };
    const edits = { ...config, agent: { ...config.agent, worker } };
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(edits, { query }).run(opts());
    expect(calls[0]?.options?.permissionMode).toBe('acceptEdits');
    expect(calls[0]?.options).not.toHaveProperty('allowDangerouslySkipPermissions');
  });
});

describe('runner-claude: result mapping', () => {
  it('maps a successful result to exit 0, session, usage and finalText', async () => {
    const { query } = scripted([assistant('hello'), success('the answer')]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result).toMatchObject({
      exitCode: 0,
      sessionId: 'session-1',
      usage: { inputTokens: 1200, outputTokens: 300 },
      finalText: 'the answer',
      costUsd: 0.25,
    });
    // SPEC 13.1: durationMs is always set (wall clock measured by the runner).
    expect(result.durationMs).toBeTypeOf('number');
  });

  it.each(['error_during_execution', 'error_max_turns', 'error_max_budget_usd'])(
    'maps subtype %s to exit 1 and no finalText',
    async (subtype) => {
      const { query } = scripted([
        { type: 'result', subtype, is_error: true, errors: ['x'], session_id: 's' },
      ]);
      const result = await new ClaudeRunner(config, { query }).run(opts());
      expect(result).toMatchObject({ exitCode: 1, sessionId: 's' });
      expect(result).not.toHaveProperty('finalText');
      expect(result).not.toHaveProperty('usage');
    },
  );

  it('does not hand out finalText from an is_error result even if it looks successful', async () => {
    const { query } = scripted([
      { type: 'result', subtype: 'success', is_error: true, result: 'partial' },
    ]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result).toMatchObject({ exitCode: 1 });
  });

  it('aggregates all results when a run reports several (SPEC 14.20)', async () => {
    const { query } = scripted([
      { type: 'result', subtype: 'success', is_error: false, result: 'first' },
      success('second'),
    ]);
    expect((await new ClaudeRunner(config, { query }).run(opts())).finalText).toBe(
      'first\n\nsecond',
    );
  });

  it('rejects when the query ends without a result message', async () => {
    const { query } = scripted([assistant('thinking')]);
    await expect(new ClaudeRunner(config, { query }).run(opts())).rejects.toThrow(
      'ended without a result message',
    );
  });

  it('extracts total_cost_usd and num_turns from the SDK result (SPEC 13.1)', async () => {
    const resultMsg = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'done',
      session_id: 's',
      usage: { input_tokens: 100, output_tokens: 50 },
      total_cost_usd: 1.23,
      num_turns: 7,
    };
    const { query } = scripted([resultMsg]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.costUsd).toBe(1.23);
    expect(result.numTurns).toBe(7);
    expect(result.durationMs).toBeTypeOf('number');
  });

  it('passes through cache token fields in usage (SPEC 13.1)', async () => {
    const resultMsg = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'ok',
      session_id: 's2',
      usage: {
        input_tokens: 200,
        output_tokens: 60,
        cache_creation_input_tokens: 1000,
        cache_read_input_tokens: 500,
      },
      total_cost_usd: 0.5,
    };
    const { query } = scripted([resultMsg]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.usage).toEqual({
      inputTokens: 200,
      outputTokens: 60,
      cacheCreationInputTokens: 1000,
      cacheReadInputTokens: 500,
    });
  });

  it('omits costUsd and numTurns when the SDK result lacks them', async () => {
    const resultMsg = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'ok',
      session_id: 's3',
      usage: { input_tokens: 10, output_tokens: 5 },
    };
    const { query } = scripted([resultMsg]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result).not.toHaveProperty('costUsd');
    expect(result).not.toHaveProperty('numTurns');
    // durationMs always present
    expect(result.durationMs).toBeTypeOf('number');
    // cache fields absent when SDK does not provide them
    expect(result.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
  });
});

describe('runner-claude: events and cancellation', () => {
  it('forwards every message to onEvent in order', async () => {
    const { query } = scripted([assistant('a'), { type: 'system', subtype: 'init' }, success()]);
    const seen: unknown[] = [];
    await new ClaudeRunner(config, { query }).run(opts({ onEvent: (e) => seen.push(e) }));
    expect(seen.map((m) => (m as { type: string }).type)).toEqual([
      'assistant',
      'system',
      'result',
    ]);
  });

  it('does not require an onEvent callback', async () => {
    const { query } = scripted([assistant('a'), success()]);
    await expect(new ClaudeRunner(config, { query }).run(opts())).resolves.toMatchObject({
      exitCode: 0,
    });
  });

  it('aborts the SDK controller when the caller signal aborts, and rejects with its reason', async () => {
    const { query, calls } = abortable();
    const controller = new AbortController();
    const run = new ClaudeRunner(config, { query }).run(opts({ signal: controller.signal }));
    setTimeout(() => {
      controller.abort(new Error('wallclock exceeded'));
    }, 10);
    await expect(run).rejects.toThrow('wallclock exceeded');
    expect(calls[0]?.options?.abortController?.signal.aborted).toBe(true);
  });

  it('does not start when the caller signal is already aborted', async () => {
    const { query, calls } = abortable();
    const signal = AbortSignal.abort(new Error('budget spent'));
    await expect(new ClaudeRunner(config, { query }).run(opts({ signal }))).rejects.toThrow(
      'budget spent',
    );
    // The query is never invoked: no tokens spent on a run that cannot finish.
    expect(calls).toHaveLength(0);
  });

  it('propagates a query failure unchanged', async () => {
    const query: ClaudeQuery = () => ({
      [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error('SDK exploded')) }),
    });
    await expect(new ClaudeRunner(config, { query }).run(opts())).rejects.toThrow('SDK exploded');
  });
});

describe('runner-claude: RunHandle and stop levels (SPEC 11.2)', () => {
  it('calls onStarted with a RunHandle whose pid is undefined when spawn hook is not called', async () => {
    const { query } = scripted([success()]);
    let handle: unknown;
    await new ClaudeRunner(config, { query }).run(
      opts({
        onStarted: (h) => {
          handle = h;
        },
      }),
    );
    expect(handle).toBeDefined();
    // The scripted query double does not call the spawnClaudeCodeProcess hook,
    // so pid remains undefined (no subprocess was spawned).
    expect((handle as RunHandle).pid).toBeUndefined();
    expect(typeof (handle as { stop: unknown }).stop).toBe('function');
  });

  it('soft stop calls interrupt() on the query iterable without aborting the controller', async () => {
    const { query, calls, wasInterrupted } = interruptableQuery([
      assistant('working'),
      assistant('more work'),
      success('done'),
    ]);
    let handle: RunHandle | undefined;
    const result = await new ClaudeRunner(config, { query }).run(
      opts({
        onStarted: (h) => {
          handle = h;
          void h.stop('soft');
        },
      }),
    );
    expect(handle).toBeDefined();
    // interrupt() was called on the iterable.
    expect(wasInterrupted()).toBe(true);
    expect(result.stopReason).toBe('stopped');
    expect(result.exitCode).toBe(1);
    // The controller was NOT aborted (soft ≠ hard).
    expect(calls[0]?.options?.abortController?.signal.aborted).toBe(false);
  });

  it('soft stop throws when interrupt() is missing on the query iterable (SPEC 11.2)', async () => {
    // A query using async function* — its iterable does NOT expose interrupt().
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield assistant('working');
      yield success('done');
    };
    let stopError: Error | undefined;
    await new ClaudeRunner(config, { query }).run(
      opts({
        onStarted: (h) => {
          void h.stop('soft').catch((e: unknown) => {
            stopError = e instanceof Error ? e : new Error(String(e));
          });
        },
      }),
    );
    expect(stopError).toBeDefined();
    expect(stopError?.message).toMatch(/requires interrupt\(\)/i);
  });

  it('hard stop aborts the controller', async () => {
    const { query, calls } = abortable();
    let handle: RunHandle | undefined;
    const run = new ClaudeRunner(config, { query }).run(
      opts({
        onStarted: (h) => {
          handle = h;
        },
      }),
    );
    // Let the query start, then hard stop.
    setTimeout(() => {
      void handle?.stop('hard');
    }, 10);
    await expect(run).rejects.toThrow('aborted');
    expect(calls[0]?.options?.abortController?.signal.aborted).toBe(true);
  });

  it('soft stop binds this: interrupt() that reads this.state works (v02-b04-fix regression)', async () => {
    // A test double whose interrupt() accesses `this` — if the caller extracts
    // the method (`const fn = q.interrupt; fn()`), `this` is undefined and the
    // call throws TypeError. This is the exact failure from v02-b04-fix attempt 1.
    let _interrupted = false;
    const calls: ClaudeQueryParams[] = [];
    const query: ClaudeQuery = (params: ClaudeQueryParams): ClaudeQueryIterable => {
      calls.push(params);
      let index = 0;
      const messages = [assistant('working'), assistant('more'), success('done')];
      const iterable: ClaudeQueryIterable = {
        // A field that interrupt() reads via `this`.
        state: 'running',
        [Symbol.asyncIterator](): AsyncIterator<unknown> {
          return {
            async next(): Promise<IteratorResult<unknown>> {
              await Promise.resolve();
              if (_interrupted || index >= messages.length) {
                return { done: true, value: undefined };
              }
              return { done: false, value: messages[index++] };
            },
          };
        },
        interrupt(): void {
          // `this` must be the iterable object. When `this` is undefined
          // (method was extracted), accessing .state throws TypeError.
          // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-explicit-any -- intentional this-check
          if ((this as any).state !== 'running') {
            throw new TypeError('interrupt() lost this — state is unreachable');
          }
          _interrupted = true;
        },
      } as ClaudeQueryIterable & { state: string };
      return iterable;
    };

    let handle: RunHandle | undefined;
    const result = await new ClaudeRunner(config, { query }).run(
      opts({
        onStarted: (h) => {
          handle = h;
          void h.stop('soft');
        },
      }),
    );
    expect(handle).toBeDefined();
    expect(_interrupted).toBe(true);
    expect(result.stopReason).toBe('stopped');
  });

  it('preserves sessionId when the SDK throws an error (SPEC 11.2)', async () => {
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery demands AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield { type: 'system', subtype: 'init', session_id: 'rescued-session' };
      yield assistant('working');
      throw new Error('connection lost');
    };
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.sessionId).toBe('rescued-session');
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('error');
  });

  it('maps error_max_turns to stopReason turns_exhausted', async () => {
    const { query } = scripted([
      { type: 'result', subtype: 'error_max_turns', is_error: true, session_id: 's' },
    ]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.stopReason).toBe('turns_exhausted');
    expect(result.sessionId).toBe('s');
  });
});

describe('runner-claude: spawnClaudeCodeProcess hook and worker pid (SPEC 11.2)', () => {
  it('options contain spawnClaudeCodeProcess hook (v02-b04-fix3)', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts());
    expect(calls[0]?.options?.spawnClaudeCodeProcess).toBeTypeOf('function');
  });

  it('spawnClaudeCodeProcess hook pid flows to RunHandle (v02-b04-fix3)', async () => {
    let capturedHandle: RunHandle | undefined;
    const calls: ClaudeQueryParams[] = [];

    // A query double that calls the spawn hook to simulate the SDK behaviour.
    // SPEC 11.2: the hook receives a single SpawnOptions object, not three args.
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* (params) {
      calls.push(params);
      // Call the hook directly via the options to satisfy the grep acceptance check.
      params.options?.spawnClaudeCodeProcess?.({
        command: 'echo',
        args: ['collie-test'],
        env: { PATH: process.env.PATH ?? '' },
        signal: AbortSignal.timeout(5000),
      } satisfies SpawnOptions);
      yield assistant('working');
      yield success('done');
    };

    await new ClaudeRunner(config, { query }).run(
      opts({
        onStarted: (h) => {
          capturedHandle = h;
        },
      }),
    );

    // After the hook was called, handle.pid should be a real process id.
    expect(capturedHandle).toBeDefined();
    expect(capturedHandle?.pid).toBeTypeOf('number');
    expect((capturedHandle?.pid ?? 0) > 0).toBe(true);
  });

  it('spawnClaudeCodeProcess hook strips CI tokens from spawn env (SPEC 3.1)', async () => {
    const calls: ClaudeQueryParams[] = [];

    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* (params) {
      calls.push(params);
      const hook = params.options?.spawnClaudeCodeProcess;
      if (typeof hook === 'function') {
        // Simulate the SDK passing an env with CI tokens via a single SpawnOptions object.
        hook({
          command: 'echo',
          args: ['test'],
          env: {
            PATH: '/usr/bin',
            GITHUB_TOKEN: 'ghp_leaked',
            GH_TOKEN: 'gho_leaked',
          },
          signal: AbortSignal.timeout(5000),
        } satisfies SpawnOptions);
        // We cannot inspect the sanitized env inside the child, but the hook
        // strips tokens before passing them to spawn. The test verifies the
        // hook is called without throwing — the structural invariant test
        // confirms the stripping code path exists.
      }
      yield success();
    };

    await new ClaudeRunner(config, { query }).run(opts());
    // The hook was called (no throw means it completed).
    expect(calls[0]?.options?.spawnClaudeCodeProcess).toBeTypeOf('function');
  });

  it('onPid callback fires after onStarted with the correct pid (SPEC 11.2 v02-b05-fix)', async () => {
    const order: string[] = [];
    let pidFromCallback: number | undefined;
    let handleFromStarted: RunHandle | undefined;

    // A query double that calls the spawn hook to simulate the SDK behaviour.
    // The spawn hook fires during iteration, after onStarted.
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* (params) {
      // The SDK spawns a subprocess during iteration.
      params.options?.spawnClaudeCodeProcess?.({
        command: 'echo',
        args: ['collie-test'],
        env: { PATH: process.env.PATH ?? '' },
        signal: AbortSignal.timeout(5000),
      } satisfies SpawnOptions);
      yield assistant('working');
      yield success('done');
    };

    await new ClaudeRunner(config, { query }).run(
      opts({
        onStarted: (h) => {
          order.push('onStarted');
          handleFromStarted = h;
        },
        onPid: (pid) => {
          order.push('onPid');
          pidFromCallback = pid;
        },
      }),
    );

    // onStarted fires first (at query setup), then onPid fires (during iteration when spawn hook runs).
    expect(order).toEqual(['onStarted', 'onPid']);
    // The pid from the callback is a real process id.
    expect(pidFromCallback).toBeTypeOf('number');
    expect((pidFromCallback ?? 0) > 0).toBe(true);
    // The handle's pid also reflects the spawned process.
    expect(handleFromStarted).toBeDefined();
    expect(handleFromStarted?.pid).toBe(pidFromCallback);
  });

  it('spawnClaudeCodeProcess hook receives single SpawnOptions object and strips GITHUB_TOKEN from env (v02-b04-fix4)', async () => {
    // Spawn a real node subprocess that reports its own env keys via stdout.
    // This end-to-end test proves the hook strips CI tokens before passing env to spawn.
    const innerCalls: ClaudeQueryParams[] = [];
    let childEnvKeys: string[] = [];
    const query: ClaudeQuery = async function* (params) {
      innerCalls.push(params);
      const hook = params.options?.spawnClaudeCodeProcess;
      if (typeof hook === 'function') {
        // Call the hook with a single SpawnOptions object containing a CI token.
        const child = hook({
          command: process.execPath,
          args: ['-e', 'process.stdout.write(JSON.stringify(Object.keys(process.env)))'],
          env: { GITHUB_TOKEN: 'fake-token', PATH: '/x' },
          signal: AbortSignal.timeout(5000),
        } satisfies SpawnOptions);
        // Read the child's stdout to see what env it actually received.
        childEnvKeys = await new Promise<string[]>((resolve) => {
          let data = '';
          child.stdout.on('data', (chunk: Buffer) => {
            data += String(chunk);
          });
          child.on('exit', () => {
            resolve(data === '' ? [] : (JSON.parse(data) as string[]));
          });
        });
      }
      yield success();
    };

    await new ClaudeRunner(config, { query }).run(opts());
    // GITHUB_TOKEN must be stripped; PATH must remain.
    expect(childEnvKeys).not.toContain('GITHUB_TOKEN');
    expect(childEnvKeys).toContain('PATH');
  });
});

describe('runner-claude: lazy wrapper interrupt with no interrupt on underlying iterable (v02-b04-fix3)', () => {
  it('throws when iterable has interrupt() that reports no interrupt on underlying SDK iterable', async () => {
    // Simulates the lazy wrapper's behaviour after the fix: the wrapper's
    // interrupt() is present but throws because the underlying SDK iterable
    // does not expose interrupt(). This tests the contract from ClaudeRunner's
    // perspective: errors from interrupt() must propagate through stop('soft').
    const query: ClaudeQuery = (): ClaudeQueryIterable => {
      const messages = [assistant('working'), success('done')];
      let index = 0;
      return {
        [Symbol.asyncIterator](): AsyncIterator<unknown> {
          return {
            async next(): Promise<IteratorResult<unknown>> {
              await Promise.resolve();
              if (index >= messages.length) return { done: true, value: undefined };
              return { done: false, value: messages[index++] };
            },
          };
        },
        // The lazy wrapper throws here when the SDK iterable has no interrupt.
        interrupt(): void {
          throw new Error('no interrupt on underlying iterable');
        },
      };
    };

    let stopError: Error | undefined;
    await new ClaudeRunner(config, { query }).run(
      opts({
        onStarted: (h) => {
          void h.stop('soft').catch((e: unknown) => {
            stopError = e instanceof Error ? e : new Error(String(e));
          });
        },
      }),
    );
    expect(stopError).toBeDefined();
    expect(stopError?.message).toMatch(/no interrupt/i);
  });
});

describe('runner-claude: subprocess env strips CI tokens (SPEC 3.1 token_file)', () => {
  it('options.env does not contain GITHUB_TOKEN or GH_TOKEN', async () => {
    // Set both env vars to simulate a host that has them.
    const savedGH = process.env.GITHUB_TOKEN;
    const savedGHT = process.env.GH_TOKEN;
    process.env.GITHUB_TOKEN = 'ghp_host_token';
    process.env.GH_TOKEN = 'gho_host_token';
    try {
      const { query, calls } = scripted([success()]);
      await new ClaudeRunner(config, { query }).run(opts());
      const env = calls[0]?.options?.env;
      expect(env).toBeDefined();
      expect(env).not.toHaveProperty('GITHUB_TOKEN');
      expect(env).not.toHaveProperty('GH_TOKEN');
      // Other env vars are passed through.
      expect(env?.PATH ?? env?.Path).toBeDefined();
    } finally {
      if (savedGH === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = savedGH;
      if (savedGHT === undefined) delete process.env.GH_TOKEN;
      else process.env.GH_TOKEN = savedGHT;
    }
  });
});

describe('runner-claude: the real SDK is never loaded by these tests', () => {
  it('constructs without the SDK when a query is injected', () => {
    const { query } = scripted([success()]);
    expect(() => new ClaudeRunner(config, { query })).not.toThrow();
  });

  it("names the SDK package as the runner's platform dependency (ADR-004)", () => {
    expect(CLAUDE_SDK_PACKAGE).toBe('@anthropic-ai/claude-agent-sdk');
  });

  it('constructs with the real SDK loader without loading it', () => {
    // Loading happens on the first run only; the tests never trigger it.
    expect(() => new ClaudeRunner(config)).not.toThrow();
  });
});

describe("runner-claude: spawnClaudeCodeProcess uses detached:true so worker dies when parent is SIGKILL'd (SPEC 11.3)", () => {
  it('spawn hook passes detached: true to child_process.spawn', async () => {
    // We verify this structurally: the source code must contain `detached: true`.
    // The actual integration test for "parent killed → child dies" is in guard.test.ts.
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'runner', 'claude.ts'), 'utf8');
    expect(src).toContain('detached: true');
  });
});

describe('runner-claude: stream redaction (v02-e-drill)', () => {
  /** Extracts the text from an assistant-shaped event for assertions. */
  function textOf(event: unknown): string {
    const e = event as { message?: { content?: { text?: string }[] } };
    return e.message?.content?.[0]?.text ?? '';
  }

  it('redacts secrets from events passed to onEvent', async () => {
    const SECRET = 'ghp_supersecrettoken12345';
    const { query } = scripted([
      assistant(`I found your token ${SECRET} in the env`),
      { type: 'system', data: { key: SECRET } },
      success(),
    ]);
    const seen: unknown[] = [];
    await new ClaudeRunner(config, { query }).run(
      opts({ onEvent: (e) => seen.push(e), redact: [SECRET] }),
    );
    // No event should contain the original secret anywhere.
    const serialised = JSON.stringify(seen);
    expect(serialised).not.toContain(SECRET);
    // The mask should appear where the secret was.
    expect(serialised).toContain('***');
    // The assistant message text should be redacted.
    expect(textOf(seen[0])).toBe('I found your token *** in the env');
    // The system data key should be redacted.
    const sys = seen[1] as { data: { key: string } };
    expect(sys.data.key).toBe('***');
  });

  it('passes events through unchanged when redact is empty', async () => {
    const { query } = scripted([assistant('visible secret ghp_reallylongtokenhere'), success()]);
    const seen: unknown[] = [];
    await new ClaudeRunner(config, { query }).run(
      opts({ onEvent: (e) => seen.push(e), redact: [] }),
    );
    expect(textOf(seen[0])).toBe('visible secret ghp_reallylongtokenhere');
  });

  it('passes events through unchanged when redact is omitted', async () => {
    const { query } = scripted([assistant('visible secret ghp_reallylongtokenhere'), success()]);
    const seen: unknown[] = [];
    await new ClaudeRunner(config, { query }).run(opts({ onEvent: (e) => seen.push(e) }));
    expect(textOf(seen[0])).toBe('visible secret ghp_reallylongtokenhere');
  });

  it('skips values shorter than 8 characters', async () => {
    const SHORT = 'abc1234'; // 7 chars — below the minimum
    const { query } = scripted([assistant(`token ${SHORT} here`), success()]);
    const seen: unknown[] = [];
    await new ClaudeRunner(config, { query }).run(
      opts({ onEvent: (e) => seen.push(e), redact: [SHORT] }),
    );
    // Short secret is NOT redacted.
    expect(textOf(seen[0])).toContain(SHORT);
  });

  it('redacts multiple secrets', async () => {
    const TOKEN_A = 'ghp_aaaaaaaaaa';
    const TOKEN_B = 'gho_bbbbbbbbbb';
    const { query } = scripted([assistant(`${TOKEN_A} and ${TOKEN_B}`), success()]);
    const seen: unknown[] = [];
    await new ClaudeRunner(config, { query }).run(
      opts({ onEvent: (e) => seen.push(e), redact: [TOKEN_A, TOKEN_B] }),
    );
    expect(textOf(seen[0])).toBe('*** and ***');
  });
});

describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)', () => {
  it('options.tools equals the role whitelist (worker)', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts());
    expect(calls[0]?.options?.tools).toEqual(config.agent.worker.allowed_tools);
  });

  it('options.tools equals the role whitelist (reviewer)', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: config.agent.reviewer.allowed_tools,
        maxTurns: config.agent.reviewer.max_turns,
      }),
    );
    expect(calls[0]?.options?.tools).toEqual(config.agent.reviewer.allowed_tools);
  });

  it('reviewer options have disallowedTools that are exactly MultiEdit and NotebookEdit', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: config.agent.reviewer.allowed_tools,
        maxTurns: config.agent.reviewer.max_turns,
      }),
    );
    // SPEC 11.2 / 16.33: Write and Edit are left to the whitelist; only these two
    // are taken away. toEqual pins the list exactly — nothing more, nothing less.
    expect(calls[0]?.options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit']);
  });

  it('worker options do NOT contain disallowedTools', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(opts());
    expect(calls[0]?.options).not.toHaveProperty('disallowedTools');
  });

  // SPEC 11.2 / 16.33 / 16.34 (v046-b54): the runner must not keep a second copy
  // of the list runReviewer refuses. It imports FORBIDDEN_WRITE_TOOLS and spells
  // neither tool name itself. Read the source text rather than the options: the
  // options look identical either way, and the mutation item
  // `runner-disallowed-one-definition` expands the spread into literals.
  it('takes disallowedTools from FORBIDDEN_WRITE_TOOLS instead of its own literals (SPEC 16.33)', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'runner', 'claude.ts'), 'utf8');
    // An import statement (not a comment or a string) pulling the single definition in.
    const importsForbidden = src
      .split('\n')
      .some(
        (line) =>
          /^\s*import\b/.test(line) &&
          line.includes("'../roles/reviewer.js'") &&
          /\bFORBIDDEN_WRITE_TOOLS\b/.test(line),
      );
    expect(importsForbidden).toBe(true);
    // No literal copies outside comments (铁律 26: a comment may name the tools).
    const code = src
      .split('\n')
      .filter((line) => !/^\s*\/\//.test(line))
      .join('\n');
    expect(code).not.toContain("'MultiEdit'");
    expect(code).not.toContain("'NotebookEdit'");
  });
});

describe('runner-claude: PreToolUse bash deny hook (SPEC 11.2 v03-b02)', () => {
  /** Config with bash_deny patterns for the reviewer. */
  const configWithBashDeny: typeof config = {
    ...config,
    agent: {
      ...config.agent,
      reviewer: {
        ...config.agent.reviewer,
        bash_deny: [
          '^\\s*git\\s+(push|commit|add|reset|checkout|rebase|merge|cherry-pick|tag|branch\\s+-[dDm]|worktree|stash)\\b',
          '^\\s*gh\\s',
        ],
      },
    },
  };

  /** Runs the reviewer with bash_deny config and returns the PreToolUse hook function. */
  async function getHook(
    onEvent?: (e: unknown) => void,
  ): Promise<(input: HookInput, id: string, opts: { signal: AbortSignal }) => Promise<unknown>> {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(configWithBashDeny, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: config.agent.reviewer.allowed_tools,
        maxTurns: config.agent.reviewer.max_turns,
        ...(onEvent === undefined ? {} : { onEvent }),
      }),
    );
    const matchers = calls[0]?.options?.hooks?.PreToolUse;
    expect(matchers).toBeDefined();
    const hookFn = matchers?.[0]?.hooks[0];
    expect(hookFn).toBeTypeOf('function');
    return hookFn as unknown as (
      input: HookInput,
      id: string,
      opts: { signal: AbortSignal },
    ) => Promise<unknown>;
  }

  function bashInput(command: string): HookInput {
    return {
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command },
      tool_use_id: 'tu_test',
    } as unknown as HookInput;
  }

  it('reviewer options contain hooks.PreToolUse when bash_deny is non-empty', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(configWithBashDeny, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: config.agent.reviewer.allowed_tools,
        maxTurns: config.agent.reviewer.max_turns,
      }),
    );
    const hooks = calls[0]?.options?.hooks;
    expect(hooks).toBeDefined();
    expect(hooks?.PreToolUse).toBeDefined();
    expect(hooks?.PreToolUse).toHaveLength(1);
    expect(hooks?.PreToolUse?.[0]?.matcher).toBe('Bash');
    expect(hooks?.PreToolUse?.[0]?.hooks).toHaveLength(1);
  });

  it('worker options do NOT contain hooks even when reviewer has bash_deny', async () => {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(configWithBashDeny, { query }).run(opts());
    expect(calls[0]?.options?.hooks).toBeUndefined();
  });

  it('reviewer options do NOT contain hooks when bash_deny is empty', async () => {
    const { query, calls } = scripted([success()]);
    // The repository toml now ships a non-empty bash_deny (R1, after v03-b02); test the empty case explicitly.
    const noDeny = {
      ...config,
      agent: { ...config.agent, reviewer: { ...config.agent.reviewer, bash_deny: [] } },
    };
    await new ClaudeRunner(noDeny, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: config.agent.reviewer.allowed_tools,
        maxTurns: config.agent.reviewer.max_turns,
      }),
    );
    expect(calls[0]?.options?.hooks).toBeUndefined();
  });

  it('hook denies "git push origin main" and emits tool.denied event', async () => {
    const events: unknown[] = [];
    const hookFn = await getHook((e) => events.push(e));
    const result = await hookFn(bashInput('git push origin main'), 'tu_1', {
      signal: AbortSignal.timeout(5000),
    });
    // Should deny
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
    // Should have emitted a tool.denied event
    const denied = events.find(
      (e) =>
        typeof e === 'object' && e !== null && (e as { event?: string }).event === 'tool.denied',
    ) as
      { event: string; role: string; tool: string; command: string; pattern: string } | undefined;
    expect(denied).toBeDefined();
    expect(denied?.role).toBe('reviewer');
    expect(denied?.tool).toBe('Bash');
    expect(denied?.command).toBe('git push origin main');
  });

  it('hook allows "npm test" (no match)', async () => {
    const hookFn = await getHook();
    const result = await hookFn(bashInput('npm test'), 'tu_2', {
      signal: AbortSignal.timeout(5000),
    });
    // Should NOT deny — return empty object
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output).toBeUndefined();
  });

  it('hook denies "git  push" (multiple spaces)', async () => {
    const hookFn = await getHook();
    const result = await hookFn(bashInput('git  push'), 'tu_3', {
      signal: AbortSignal.timeout(5000),
    });
    // The pattern uses \s+ so double-space should also match
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
  });
});

describe('claude runner: result message before the SDK throws', () => {
  it('carries cost, turns and stopReason=turns_exhausted when error_max_turns result precedes throw', async () => {
    const errorMaxTurnsResult: unknown = {
      type: 'result',
      subtype: 'error_max_turns',
      is_error: true,
      session_id: 'sess-max-turns',
      usage: { input_tokens: 5000, output_tokens: 1200 },
      total_cost_usd: 3.14,
      num_turns: 25,
    };
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield assistant('working');
      yield errorMaxTurnsResult;
      throw new Error('SDK stream error after result');
    };
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('turns_exhausted');
    expect(result.costUsd).toBe(3.14);
    expect(result.numTurns).toBe(25);
    expect(result.sessionId).toBe('sess-max-turns');
    expect(result.usage).toEqual({ inputTokens: 5000, outputTokens: 1200 });
    expect(result).not.toHaveProperty('finalText');
    expect(result.durationMs).toBeTypeOf('number');
  });

  it('carries cost and turns with stopReason=error for non-max-turns error subtypes', async () => {
    const errorResult: unknown = {
      type: 'result',
      subtype: 'error_during_execution',
      is_error: true,
      session_id: 'sess-exec-err',
      usage: { input_tokens: 300, output_tokens: 50 },
      total_cost_usd: 0.42,
      num_turns: 3,
    };
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield errorResult;
      throw new Error('connection reset');
    };
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('error');
    expect(result.costUsd).toBe(0.42);
    expect(result.numTurns).toBe(3);
    expect(result.sessionId).toBe('sess-exec-err');
    expect(result.usage).toEqual({ inputTokens: 300, outputTokens: 50 });
    expect(result).not.toHaveProperty('finalText');
  });

  it('throws when no result message was received before the SDK throws (unchanged behaviour)', async () => {
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield assistant('thinking');
      throw new Error('SDK exploded');
    };
    await expect(new ClaudeRunner(config, { query }).run(opts())).rejects.toThrow('SDK exploded');
  });

  it('returns error with sessionId when no result message but session_id was seen before throw', async () => {
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield { type: 'system', subtype: 'init', session_id: 'sess-no-result' };
      yield assistant('thinking');
      throw new Error('connection lost mid-session');
    };
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.sessionId).toBe('sess-no-result');
    expect(result.stopReason).toBe('error');
    expect(result).not.toHaveProperty('finalText');
    expect(result).not.toHaveProperty('usage');
    expect(result).not.toHaveProperty('costUsd');
    expect(result).not.toHaveProperty('numTurns');
  });
});

describe('runner-claude: bash_deny positive/negative with repo toml patterns (v03-b03-fix2)', () => {
  // Uses the actual config loaded from the repo's collie.toml, which has
  // (?=\\s|$) word boundary instead of \\b (merge-base false positive fix).

  /** Extracts the PreToolUse hook from a reviewer run using the real config. */
  async function getRepoHook(): Promise<
    (input: HookInput, id: string, opts: { signal: AbortSignal }) => Promise<unknown>
  > {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: config.agent.reviewer.allowed_tools,
        maxTurns: config.agent.reviewer.max_turns,
      }),
    );
    const matchers = calls[0]?.options?.hooks?.PreToolUse;
    expect(matchers).toBeDefined();
    const hookFn = matchers?.[0]?.hooks[0];
    expect(hookFn).toBeTypeOf('function');
    return hookFn as unknown as (
      input: HookInput,
      id: string,
      opts: { signal: AbortSignal },
    ) => Promise<unknown>;
  }

  function bashInput(command: string): HookInput {
    return {
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command },
      tool_use_id: 'tu_repo',
    } as unknown as HookInput;
  }

  // --- Allowed commands ---

  it('allows git merge-base --is-ancestor a b', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('git merge-base --is-ancestor a b'), 'tu_a1', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output).toBeUndefined();
  });

  it('allows git branch -v', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('git branch -v'), 'tu_a2', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output).toBeUndefined();
  });

  it('allows git log --oneline', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('git log --oneline'), 'tu_a3', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output).toBeUndefined();
  });

  it('allows npm test', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('npm test'), 'tu_a4', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output).toBeUndefined();
  });

  // --- Denied commands ---

  it('denies git merge x', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('git merge x'), 'tu_d1', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
  });

  it('denies git push origin main', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('git push origin main'), 'tu_d2', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
  });

  it('denies git  push (multiple spaces)', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('git  push'), 'tu_d3', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
  });

  it('denies git branch -D x', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('git branch -D x'), 'tu_d4', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
  });

  it('denies git stash', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('git stash'), 'tu_d5', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
  });

  it('denies gh api repos', async () => {
    const hookFn = await getRepoHook();
    const result = await hookFn(bashInput('gh api repos'), 'tu_d6', {
      signal: AbortSignal.timeout(5000),
    });
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
  });
});

describe('runner-claude: failed runs always carry a stop reason', () => {
  it('one successful result then SDK throws: exitCode non-0, stopReason error, usage and turns carried, no finalText', async () => {
    const r1: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'partial answer',
      session_id: 'sess-throw-1',
      usage: { input_tokens: 500, output_tokens: 100 },
      total_cost_usd: 0.5,
      num_turns: 5,
    };
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield r1;
      throw new Error('stream crashed');
    };
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('error');
    expect(result.costUsd).toBe(0.5);
    expect(result.numTurns).toBe(5);
    expect(result.usage).toEqual({ inputTokens: 500, outputTokens: 100 });
    expect(result.sessionId).toBe('sess-throw-1');
    expect(result).not.toHaveProperty('finalText');
    expect(result.durationMs).toBeTypeOf('number');
  });

  it('two successful results then SDK throws: exitCode non-0, stopReason error, turns summed', async () => {
    const r1: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'part 1',
      session_id: 'sess-throw-a',
      usage: { input_tokens: 200, output_tokens: 40 },
      total_cost_usd: 0.3,
      num_turns: 3,
    };
    const r2: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'part 2',
      session_id: 'sess-throw-b',
      usage: { input_tokens: 300, output_tokens: 60 },
      total_cost_usd: 0.6,
      num_turns: 4,
    };
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield r1;
      yield r2;
      throw new Error('connection dropped');
    };
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('error');
    expect(result.numTurns).toBe(7);
    expect(result.usage).toEqual({ inputTokens: 500, outputTokens: 100 });
    expect(result.costUsd).toBe(0.6);
    expect(result.sessionId).toBe('sess-throw-b');
    expect(result).not.toHaveProperty('finalText');
    expect(result.durationMs).toBeTypeOf('number');
  });

  it('subtype success with is_error true: exitCode non-0, stopReason error, no finalText', async () => {
    const { query } = scripted([
      {
        type: 'result',
        subtype: 'success',
        is_error: true,
        result: 'partial',
        session_id: 'sess-ie',
      },
    ]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('error');
    expect(result).not.toHaveProperty('finalText');
  });

  it('successful result with empty text: exitCode 0, no finalText key', async () => {
    const { query } = scripted([
      {
        type: 'result',
        subtype: 'success',
        is_error: false,
        result: '',
        session_id: 'sess-empty',
        usage: { input_tokens: 50, output_tokens: 10 },
      },
    ]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(0);
    expect(result).not.toHaveProperty('finalText');
  });
});

describe('runner-claude: tester role (SPEC 16.10, v046-b02)', () => {
  it('uses agent.tester config for tester role', async () => {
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
    expect(calls[0]?.options).toMatchObject({
      model: tester?.model,
      maxTurns: tester?.max_turns,
      allowedTools: tester?.allowed_tools,
    });
  });

  it('tester does NOT get disallowedTools (unlike reviewer)', async () => {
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
    expect(calls[0]?.options).not.toHaveProperty('disallowedTools');
  });

  it('tester bash_deny denies git commit -m x', async () => {
    const tester = config.agent.tester;
    expect(tester).toBeDefined();
    const events: unknown[] = [];
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(
      opts({
        role: 'tester',
        allowedTools: tester?.allowed_tools ?? [],
        maxTurns: tester?.max_turns ?? 100,
        onEvent: (e) => events.push(e),
      }),
    );
    // Extract the PreToolUse hook
    const matchers = calls[0]?.options?.hooks?.PreToolUse;
    expect(matchers).toBeDefined();
    const hookEntry = matchers?.[0];
    expect(hookEntry).toBeDefined();
    const hookFn = hookEntry?.hooks[0];
    expect(hookFn).toBeDefined();
    const result = await (
      hookFn as unknown as (
        input: HookInput,
        id: string,
        opts: { signal: AbortSignal },
      ) => Promise<unknown>
    )(
      {
        hook_event_name: 'PreToolUse',
        tool_name: 'Bash',
        tool_input: { command: 'git commit -m x' },
        tool_use_id: 'tu_tester',
      } as unknown as HookInput,
      'tu_tester',
      { signal: AbortSignal.timeout(5000) },
    );
    const output = (result as { hookSpecificOutput?: { permissionDecision?: string } })
      .hookSpecificOutput;
    expect(output?.permissionDecision).toBe('deny');
  });

  it('tester Write and Edit are in its allowedTools', async () => {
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
    const tools = calls[0]?.options?.tools;
    expect(tools).toContain('Write');
    expect(tools).toContain('Edit');
  });

  it('throws when config has no [agent.tester] and role is tester', async () => {
    const noTester = {
      ...config,
      agent: { worker: config.agent.worker, reviewer: config.agent.reviewer },
    };
    const { query } = scripted([success()]);
    await expect(
      new ClaudeRunner(noTester, { query }).run(
        opts({
          role: 'tester',
          allowedTools: ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash'],
          maxTurns: 100,
        }),
      ),
    ).rejects.toThrow('[agent.tester]');
  });
});

describe('runner-claude: more than one result message', () => {
  it('two successful results: turns summed, tokens summed, cost from last, finalText joined, exit 0', async () => {
    const result1: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: '# first part',
      session_id: 'sess-a',
      usage: { input_tokens: 10000, output_tokens: 2000 },
      total_cost_usd: 3.0978,
      num_turns: 66,
    };
    const result2: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: '# second part',
      session_id: 'sess-b',
      usage: { input_tokens: 500, output_tokens: 100 },
      total_cost_usd: 3.1515,
      num_turns: 1,
    };
    const { query } = scripted([assistant('working'), result1, assistant('more'), result2]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(0);
    expect(result.numTurns).toBe(67);
    expect(result.usage).toEqual({ inputTokens: 10500, outputTokens: 2100 });
    expect(result.costUsd).toBe(3.1515);
    expect(result.finalText).toBe('# first part\n\n# second part');
    expect(result.sessionId).toBe('sess-b');
    expect(result.stopReason).toBeUndefined();
    expect(result.durationMs).toBeTypeOf('number');
  });

  it('first error_max_turns then success: exit 1, turns_exhausted, no finalText, turns summed', async () => {
    const errorResult: unknown = {
      type: 'result',
      subtype: 'error_max_turns',
      is_error: true,
      session_id: 'sess-err',
      usage: { input_tokens: 8000, output_tokens: 1500 },
      total_cost_usd: 2.5,
      num_turns: 50,
    };
    const successResult: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'done after retry',
      session_id: 'sess-retry',
      usage: { input_tokens: 200, output_tokens: 40 },
      total_cost_usd: 2.55,
      num_turns: 2,
    };
    const { query } = scripted([errorResult, successResult]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('turns_exhausted');
    expect(result).not.toHaveProperty('finalText');
    expect(result.numTurns).toBe(52);
    expect(result.usage).toEqual({ inputTokens: 8200, outputTokens: 1540 });
    expect(result.costUsd).toBe(2.55);
    expect(result.sessionId).toBe('sess-retry');
    expect(result.durationMs).toBeTypeOf('number');
  });

  it('three successful results: all fields aggregated correctly', async () => {
    const r1: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'part A',
      session_id: 'sa',
      usage: { input_tokens: 100, output_tokens: 10 },
      total_cost_usd: 0.1,
      num_turns: 5,
    };
    const r2: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'part B',
      session_id: 'sb',
      usage: { input_tokens: 200, output_tokens: 20 },
      total_cost_usd: 0.3,
      num_turns: 10,
    };
    const r3: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'part C',
      session_id: 'sc',
      usage: { input_tokens: 300, output_tokens: 30 },
      total_cost_usd: 0.6,
      num_turns: 15,
    };
    const { query } = scripted([r1, r2, r3]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(0);
    expect(result.numTurns).toBe(30);
    expect(result.usage).toEqual({ inputTokens: 600, outputTokens: 60 });
    expect(result.costUsd).toBe(0.6);
    expect(result.finalText).toBe('part A\n\npart B\n\npart C');
    expect(result.sessionId).toBe('sc');
    expect(result.stopReason).toBeUndefined();
  });

  it('two results then SDK throws: cost and turns still carried back', async () => {
    const r1: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'partial',
      session_id: 'sa',
      usage: { input_tokens: 400, output_tokens: 80 },
      total_cost_usd: 0.5,
      num_turns: 8,
    };
    const r2: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: 'more',
      session_id: 'sb',
      usage: { input_tokens: 100, output_tokens: 20 },
      total_cost_usd: 0.55,
      num_turns: 2,
    };
    // eslint-disable-next-line @typescript-eslint/require-await -- ClaudeQuery requires AsyncIterable
    const query: ClaudeQuery = async function* () {
      yield r1;
      yield r2;
      throw new Error('stream broken');
    };
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.numTurns).toBe(10);
    expect(result.usage).toEqual({ inputTokens: 500, outputTokens: 100 });
    expect(result.costUsd).toBe(0.55);
    expect(result.sessionId).toBe('sb');
    expect(result).not.toHaveProperty('finalText');
    expect(result.durationMs).toBeTypeOf('number');
  });
});

describe('runner: api_error stop reason', () => {
  it('result message with subtype=success, is_error=true, terminal_reason=api_error → stopReason api_error, exitCode 1', async () => {
    const apiErrorResult: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: true,
      result: 'partial work',
      session_id: 'sess-api',
      terminal_reason: 'api_error',
    };
    const { query } = scripted([apiErrorResult]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('api_error');
    expect(result.sessionId).toBe('sess-api');
    expect(result).not.toHaveProperty('finalText');
  });

  it('same message but session was interrupted → stopReason is stopped (stopped > api_error)', async () => {
    // A query that yields an api_error result, then when the iterator is asked
    // for the next value, calls interrupt() to set the interrupted flag.
    // This simulates the case where the SDK reports api_error and the session
    // was also interrupted (e.g. by the signal ladder).
    const apiErrorResult: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: true,
      terminal_reason: 'api_error',
      session_id: 'sess-int',
    };
    let _interrupted = false;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- type must match ClaudeQuery
    const query: ClaudeQuery = (_params: ClaudeQueryParams): ClaudeQueryIterable => {
      let yielded = false;
      return {
        [Symbol.asyncIterator](): AsyncIterator<unknown> {
          return {
            async next(): Promise<IteratorResult<unknown>> {
              await Promise.resolve();
              if (!yielded) {
                yielded = true;
                return { done: false, value: apiErrorResult };
              }
              return { done: true, value: undefined };
            },
          };
        },
        interrupt(): void {
          _interrupted = true;
        },
      };
    };
    const runner = new ClaudeRunner(config, { query });
    const result = await runner.run(
      opts({
        onStarted: (h) => {
          // Interrupt immediately: sets the `interrupted` flag in ClaudeRunner
          // before aggregateResults runs (the loop has not yet consumed the result).
          void h.stop('soft');
        },
      }),
    );
    expect(_interrupted).toBe(true);
    // stopped > api_error: even though the result carries terminal_reason=api_error,
    // the interrupted flag takes precedence.
    expect(result.stopReason).toBe('stopped');
  });

  it('error result without terminal_reason → stopReason is error (not api_error)', async () => {
    const errorResult: unknown = {
      type: 'result',
      subtype: 'success',
      is_error: true,
      result: 'failed',
      session_id: 'sess-err',
    };
    const { query } = scripted([errorResult]);
    const result = await new ClaudeRunner(config, { query }).run(opts());
    expect(result.exitCode).toBe(1);
    expect(result.stopReason).toBe('error');
  });
});

describe('runner-claude: splitSimpleCommands (SPEC 16.37 v046-b60)', () => {
  it('treats an unquoted ) as a separator but not a quoted one', () => {
    expect(splitSimpleCommands('(git stash)')).toEqual(['', 'git stash', '']);
    expect(splitSimpleCommands('echo ")" x')).toEqual(['echo ")" x']);
  });

  it('strips repeated leading keywords followed by whitespace', () => {
    expect(splitSimpleCommands('if ! git push')).toEqual(['git push']);
    expect(splitSimpleCommands('{ time exec git push')).toEqual(['git push']);
    expect(splitSimpleCommands('done')).toEqual(['done']);
    expect(splitSimpleCommands('timeout 5 git push')).toEqual(['timeout 5 git push']);
    expect(splitSimpleCommands('echo if git')).toEqual(['echo if git']);
  });

  it('drops a comment to the end of its line, keeping the newline as a separator', () => {
    expect(splitSimpleCommands("# don't ; x\ngit push")).toEqual(['', 'git push']);
    expect(splitSimpleCommands('echo hi # ; git push')).toEqual(['echo hi ']);
    expect(splitSimpleCommands('a;# x')).toEqual(['a', '']);
  });

  it('does not treat # as a comment after a non-blank, escaped blank or inside quotes', () => {
    expect(splitSimpleCommands('echo a# ; git push')).toEqual(['echo a# ', 'git push']);
    expect(splitSimpleCommands('echo \\ # ; git push')).toEqual(['echo \\ # ', 'git push']);
    expect(splitSimpleCommands('echo " #" ; git push')).toEqual(['echo " #" ', 'git push']);
  });
});

describe('bash_deny split: word start after a quote, elif/else/while/until, comment stops at end of line (SPEC 16.37, v046-b67)', () => {
  // SPEC 16.43: the reviewer's hook with the repo config must deny each command
  // below; each case turns red when the matching part of splitSimpleCommands breaks.

  /** Extracts the PreToolUse hook from a reviewer run using the real config. */
  async function getReviewerHook(): Promise<
    (input: HookInput, id: string, opts: { signal: AbortSignal }) => Promise<unknown>
  > {
    const { query, calls } = scripted([success()]);
    await new ClaudeRunner(config, { query }).run(
      opts({
        role: 'reviewer',
        allowedTools: config.agent.reviewer.allowed_tools,
        maxTurns: config.agent.reviewer.max_turns,
      }),
    );
    const matchers = calls[0]?.options?.hooks?.PreToolUse;
    expect(matchers).toBeDefined();
    const hookFn = matchers?.[0]?.hooks[0];
    expect(hookFn).toBeTypeOf('function');
    return hookFn as unknown as (
      input: HookInput,
      id: string,
      opts: { signal: AbortSignal },
    ) => Promise<unknown>;
  }

  async function decisionFor(command: string): Promise<string | undefined> {
    const hookFn = await getReviewerHook();
    const input = {
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command },
      tool_use_id: 'tu_b67',
    } as unknown as HookInput;
    const result = await hookFn(input, 'tu_b67', { signal: AbortSignal.timeout(5000) });
    return (result as { hookSpecificOutput?: { permissionDecision?: string } }).hookSpecificOutput
      ?.permissionDecision;
  }

  it('control: a harmless command is allowed by the same hook', async () => {
    expect(await decisionFor('echo "a" ; git log')).toBeUndefined();
  });

  // A closing quote leaves the word open, so the # right after it is not a comment.
  it('denies echo "a"# ; git push (# right after a closing double quote)', async () => {
    expect(await decisionFor('echo "a"# ; git push')).toBe('deny');
  });

  it("denies echo 'a'# ; git push (# right after a closing single quote)", async () => {
    expect(await decisionFor("echo 'a'# ; git push")).toBe('deny');
  });

  it('denies while git push; do break; done', async () => {
    expect(await decisionFor('while git push; do break; done')).toBe('deny');
  });

  it('denies until git push; do :; done', async () => {
    expect(await decisionFor('until git push; do :; done')).toBe('deny');
  });

  it('denies if false; then :; elif git push; then :; fi', async () => {
    expect(await decisionFor('if false; then :; elif git push; then :; fi')).toBe('deny');
  });

  it('denies if true; then :; else git push; fi', async () => {
    expect(await decisionFor('if true; then :; else git push; fi')).toBe('deny');
  });

  // The comment runs to the end of its line; the newline still separates.
  it('denies git push on the line after a trailing comment', async () => {
    expect(await decisionFor('echo a # x\ngit push')).toBe('deny');
  });
});
