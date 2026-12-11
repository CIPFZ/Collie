// v046-b61 keep: CI tokens never reach the SDK or the spawned child, the other
// SDK options are unchanged without an [env] section, and PATH is passed as is.
import { describe, expect, it } from 'vitest';
import {
  ClaudeRunner,
  type ClaudeQuery,
  type ClaudeQueryParams,
  type SpawnOptions,
} from '../../../src/runner/claude.js';
import type { AgentRole, RunOptions } from '../../../src/runner/index.js';
import type { CollieConfig } from '../../../src/schema/index.js';
import { templateConfig } from '../../support/template-config.js';

const success = (): unknown => ({
  type: 'result',
  subtype: 'success',
  is_error: false,
  result: '# done',
  session_id: 'session-1',
  usage: { input_tokens: 1, output_tokens: 1 },
});

function scripted(): { query: ClaudeQuery; calls: ClaudeQueryParams[] } {
  const calls: ClaudeQueryParams[] = [];
  const query: ClaudeQuery = async function* (params) {
    calls.push(params);
    await Promise.resolve();
    yield success();
  };
  return { query, calls };
}

function agentOf(
  config: CollieConfig,
  role: AgentRole,
): { allowed_tools: string[]; max_turns: number; model: string } {
  const agent =
    role === 'worker'
      ? config.agent.worker
      : role === 'reviewer'
        ? config.agent.reviewer
        : config.agent.tester;
  if (agent === undefined) throw new Error(`template config has no agent.${role}`);
  return agent;
}

function opts(config: CollieConfig, role: AgentRole): RunOptions {
  const agent = agentOf(config, role);
  return {
    role,
    prompt: 'do the batch',
    systemPrompt: 'system',
    allowedTools: agent.allowed_tools,
    cwd: '/repo',
    maxTurns: agent.max_turns,
  };
}

async function withEnv<T>(
  vars: Record<string, string | undefined>,
  fn: () => Promise<T>,
): Promise<T> {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) saved[key] = process.env[key];
  for (const [key, value] of Object.entries(vars)) {
    if (value === undefined) Reflect.deleteProperty(process.env, key);
    else process.env[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = value;
    }
  }
}

describe('v046-b61 keep: CI tokens are stripped', () => {
  it('K1: options.env has no GITHUB_TOKEN / GH_TOKEN', async () => {
    await withEnv({ GITHUB_TOKEN: 'ghp_k1_token', GH_TOKEN: 'gho_k1_token' }, async () => {
      expect(process.env.PATH).toBeDefined();
      const config = templateConfig();
      const { query, calls } = scripted();
      await new ClaudeRunner(config, { query }).run(opts(config, 'worker'));
      const env = calls[0]?.options?.env;
      expect(env).toBeDefined();
      expect(env).not.toHaveProperty('GITHUB_TOKEN');
      expect(env).not.toHaveProperty('GH_TOKEN');
    });
  });

  it('K1: the spawnClaudeCodeProcess hook hands the child no GITHUB_TOKEN / GH_TOKEN', async () => {
    await withEnv({ GITHUB_TOKEN: 'ghp_k1_token', GH_TOKEN: 'gho_k1_token' }, async () => {
      const config = templateConfig();
      let childEnvKeys: string[] | undefined;
      const query: ClaudeQuery = async function* (params) {
        const hook = params.options?.spawnClaudeCodeProcess;
        expect(hook).toBeTypeOf('function');
        if (hook !== undefined) {
          const child = hook({
            command: process.execPath,
            args: ['-e', 'process.stdout.write(JSON.stringify(Object.keys(process.env)))'],
            env: {
              GITHUB_TOKEN: 'ghp_k1_spawn',
              GH_TOKEN: 'gho_k1_spawn',
              PATH: process.env.PATH ?? '/usr/bin',
            },
            signal: AbortSignal.timeout(5000),
          } satisfies SpawnOptions);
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
      await new ClaudeRunner(config, { query }).run(opts(config, 'worker'));
      expect(childEnvKeys).toBeDefined();
      expect(childEnvKeys).not.toContain('GITHUB_TOKEN');
      expect(childEnvKeys).not.toContain('GH_TOKEN');
    });
  });
});

describe('v046-b61 keep: other SDK options unchanged without [env]', () => {
  for (const role of ['worker', 'reviewer', 'tester'] as const) {
    it(`K2: ${role} gets tools, allowedTools, disallowedTools, settingSources, model, maxTurns as before`, async () => {
      const config = templateConfig();
      const agent = agentOf(config, role);
      const { query, calls } = scripted();
      await new ClaudeRunner(config, { query }).run(opts(config, role));
      const options = calls[0]?.options;
      expect(options?.tools).toEqual(agent.allowed_tools);
      expect(options?.allowedTools).toEqual(agent.allowed_tools);
      expect(options?.settingSources).toEqual([]);
      expect(options?.model).toBe(agent.model);
      expect(options?.maxTurns).toBe(agent.max_turns);
      if (role === 'reviewer') {
        expect(options?.disallowedTools).toEqual(['MultiEdit', 'NotebookEdit']);
      } else {
        expect(options).not.toHaveProperty('disallowedTools');
      }
    });
  }
});

describe('v046-b61 keep: PATH passed through verbatim', () => {
  it('K3: options.env.PATH is exactly process.env.PATH', async () => {
    const odd = `/collie/k3 bin:/opt/k3/::${process.env.PATH ?? '/usr/bin'}`;
    await withEnv({ PATH: odd }, async () => {
      const config = templateConfig();
      const { query, calls } = scripted();
      await new ClaudeRunner(config, { query }).run(opts(config, 'worker'));
      expect(calls[0]?.options?.env?.PATH).toBe(odd);
    });
  });
});
