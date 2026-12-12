// v046-b69 new behaviour (SPEC 16.45): the default env allow list names three
// ANTHROPIC_ variables instead of ANTHROPIC_*, adds
// CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS (17 items), and an allow item with a
// `*` at both ends is rejected by parseConfig.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../../src/config.js';
import {
  ClaudeRunner,
  DEFAULT_ENV_ALLOW,
  type ClaudeQuery,
  type ClaudeQueryParams,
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

/** A query double that records its params and yields one success result. */
function scripted(): { query: ClaudeQuery; calls: ClaudeQueryParams[] } {
  const calls: ClaudeQueryParams[] = [];
  const query: ClaudeQuery = async function* (params) {
    calls.push(params);
    await Promise.resolve();
    yield success();
  };
  return { query, calls };
}

function opts(config: CollieConfig, role: AgentRole): RunOptions {
  const agent =
    role === 'worker'
      ? config.agent.worker
      : role === 'reviewer'
        ? config.agent.reviewer
        : config.agent.tester;
  if (agent === undefined) throw new Error(`template config has no agent.${role}`);
  return {
    role,
    prompt: 'do the batch',
    systemPrompt: 'system',
    allowedTools: agent.allowed_tools,
    cwd: '/repo',
    maxTurns: agent.max_turns,
  };
}

/** Sets (or deletes, for undefined) env vars for the duration of fn, then restores them. */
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

/** Runs one role and returns the params the query double received. */
async function paramsFor(config: CollieConfig, role: AgentRole): Promise<ClaudeQueryParams> {
  const { query, calls } = scripted();
  await new ClaudeRunner(config, { query }).run(opts(config, role));
  expect(calls).toHaveLength(1);
  const params = calls[0];
  if (params === undefined) throw new Error('query double was not called');
  return params;
}

/** options.env as handed to the SDK. */
async function envFor(
  config: CollieConfig,
  role: AgentRole,
): Promise<Record<string, string | undefined>> {
  const params = await paramsFor(config, role);
  const env = params.options?.env;
  expect(env).toBeDefined();
  return env ?? {};
}

function templateConfigToml(): string {
  const raw = readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'templates', 'collie.toml'),
    'utf8',
  );
  return raw
    .replace('"{{name}}"', JSON.stringify('test-project'))
    .replace('"{{repo}}"', JSON.stringify('https://github.com/test-org/test-project'));
}

const tomlWithAllow = (items: string[]): string =>
  `${templateConfigToml()}\n[env]\nallow = ${JSON.stringify(items)}\n`;

/** SPEC 3.1 [env] / 16.45: the default list after v046-b69 (17 items). */
const DEFAULT_17 = [
  'PATH',
  'HOME',
  'TMPDIR',
  'SHELL',
  'LANG',
  'TERM',
  'LC_*',
  '*_PROXY',
  '*_proxy',
  'NO_PROXY',
  'IS_SANDBOX',
  'SSH_AUTH_SOCK',
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_BASE_URL',
  'npm_config_*',
  'CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS',
];

describe('v046-b69 new: default list keeps only three ANTHROPIC_ names', () => {
  it('S1: without [env], ANTHROPIC_API_KEY/AUTH_TOKEN/BASE_URL pass, other ANTHROPIC_ variables do not', async () => {
    await withEnv(
      {
        ANTHROPIC_API_KEY: 'sk-b69-api-key',
        ANTHROPIC_AUTH_TOKEN: 'b69-auth-token',
        ANTHROPIC_BASE_URL: 'http://gateway.invalid:1',
        ANTHROPIC_DEFAULT_OPUS_MODEL: 'b69-opus',
        ANTHROPIC_SMALL_FAST_MODEL: 'b69-small',
        ANTHROPIC_CUSTOM_HEADERS: 'X-B69: 1',
      },
      async () => {
        const config = templateConfig();
        expect(config).not.toHaveProperty('env');
        const env = await envFor(config, 'worker');
        expect(env.ANTHROPIC_API_KEY).toBe('sk-b69-api-key');
        expect(env.ANTHROPIC_AUTH_TOKEN).toBe('b69-auth-token');
        expect(env.ANTHROPIC_BASE_URL).toBe('http://gateway.invalid:1');
        const keys = Object.keys(env);
        expect(keys).not.toContain('ANTHROPIC_DEFAULT_OPUS_MODEL');
        expect(keys).not.toContain('ANTHROPIC_SMALL_FAST_MODEL');
        expect(keys).not.toContain('ANTHROPIC_CUSTOM_HEADERS');
      },
    );
  });
});

describe('v046-b69 new: an allow item with * at both ends is rejected', () => {
  it('S2: parseConfig rejects allow = ["*A*"] and names the item', () => {
    // Control: the same config with a valid section parses, so the error is about the item.
    expect(() => parseConfig(tomlWithAllow(['PATH']), 'inline.toml')).not.toThrow();
    expect(() => parseConfig(tomlWithAllow(['*A*']), 'inline.toml')).toThrow('*A*');
  });
});

// K1 is filed as [保持], but two of its requirements are new in v046-b69 and
// fail on the current code: CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS passing
// through, and "removing any item of the default list makes the case fail"
// (NO_PROXY is also matched by *_PROXY, so only the list itself can guard it).
// The rest of K1 is in keep.test.ts. See MAP.md.
describe('v046-b69 new: K1 parts that only hold after this batch', () => {
  it('K1: without [env], CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS is passed, other CLAUDE_CODE_ variables are not', async () => {
    await withEnv(
      { CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS: '1', CLAUDE_CODE_PROBE_B69: 'probe' },
      async () => {
        const env = await envFor(templateConfig(), 'worker');
        expect(env.CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS).toBe('1');
        expect(Object.keys(env)).not.toContain('CLAUDE_CODE_PROBE_B69');
      },
    );
  });

  it('K1: DEFAULT_ENV_ALLOW is exactly the 17 items of SPEC 3.1 [env]', () => {
    expect(DEFAULT_ENV_ALLOW).toHaveLength(DEFAULT_17.length);
    expect([...DEFAULT_ENV_ALLOW].sort()).toEqual([...DEFAULT_17].sort());
  });
});
