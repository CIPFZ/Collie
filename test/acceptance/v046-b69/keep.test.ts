// v046-b69 keep (SPEC 16.45): the default list still passes one variable per
// item and nothing outside it; allow = [] is still rejected; a configured
// [env] still wins; the SDK options keep the same keys; CI tokens never pass.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../../src/config.js';
import {
  ClaudeRunner,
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

function configWithAllow(allow: string[]): CollieConfig {
  const withAllow = { ...templateConfig(), env: { allow } };
  return withAllow;
}

/** One variable per default-list item that the current code already passes. */
const PER_ITEM: Record<string, string> = {
  PATH: process.env.PATH ?? '/usr/bin:/bin',
  HOME: process.env.HOME ?? '/home/collie-test',
  TMPDIR: process.env.TMPDIR ?? '/tmp',
  SHELL: process.env.SHELL ?? '/bin/sh',
  LANG: process.env.LANG ?? 'C.UTF-8',
  TERM: process.env.TERM ?? 'dumb',
  LC_ALL: 'C.UTF-8',
  HTTP_PROXY: 'http://proxy.invalid:3128',
  http_proxy: 'http://proxy.invalid:3129',
  NO_PROXY: 'localhost,127.0.0.1',
  IS_SANDBOX: '1',
  SSH_AUTH_SOCK: '/tmp/collie-b69-ssh-agent.sock',
  ANTHROPIC_API_KEY: 'sk-b69-k1-api-key',
  ANTHROPIC_AUTH_TOKEN: 'b69-k1-auth-token',
  ANTHROPIC_BASE_URL: 'http://gateway.invalid:2',
  npm_config_REGISTRY: 'http://registry.invalid/',
};

const OUTSIDE: Record<string, string> = {
  npm_lifecycle_event: 'test',
  npm_package_name: 'collie',
  NODE: '/usr/bin/node',
  INIT_CWD: '/repo',
  CLAUDE_CODE_PROBE_B69: 'probe',
};

describe('v046-b69 keep: default list without [env]', () => {
  it('K1: every default-list item passes its variable unchanged; npm_lifecycle_*, npm_package_*, NODE, INIT_CWD and other CLAUDE_CODE_* do not', async () => {
    await withEnv({ ...PER_ITEM, ...OUTSIDE }, async () => {
      const config = templateConfig();
      expect(config).not.toHaveProperty('env');
      const env = await envFor(config, 'worker');
      for (const [key, value] of Object.entries(PER_ITEM)) {
        expect(env[key], key).toBe(value);
      }
      const keys = Object.keys(env);
      for (const key of Object.keys(OUTSIDE)) {
        expect(keys, key).not.toContain(key);
      }
    });
  });
});

describe('v046-b69 keep: [env].allow validation', () => {
  it('K2: parseConfig rejects allow = []', () => {
    expect(() => parseConfig(tomlWithAllow(['PATH']), 'inline.toml')).not.toThrow();
    expect(() => parseConfig(tomlWithAllow([]), 'inline.toml')).toThrow();
  });
});

describe('v046-b69 keep: a configured [env] wins over the default list', () => {
  it('K3: allow = ["ANTHROPIC_*"] passes ANTHROPIC_DEFAULT_OPUS_MODEL', async () => {
    await withEnv({ ANTHROPIC_DEFAULT_OPUS_MODEL: 'b69-k3-opus' }, async () => {
      const env = await envFor(configWithAllow(['ANTHROPIC_*']), 'worker');
      expect(env.ANTHROPIC_DEFAULT_OPUS_MODEL).toBe('b69-k3-opus');
    });
  });
});

describe('v046-b69 keep: SDK option keys are unchanged', () => {
  const BASE_KEYS = [
    'settingSources',
    'model',
    'maxTurns',
    'systemPrompt',
    'tools',
    'allowedTools',
    'cwd',
    'abortController',
    'permissionMode',
    'allowDangerouslySkipPermissions',
    'env',
    'spawnClaudeCodeProcess',
  ];
  const expected: Record<AgentRole, string[]> = {
    worker: BASE_KEYS,
    tester: [...BASE_KEYS, 'hooks'],
    reviewer: [...BASE_KEYS, 'hooks', 'disallowedTools'],
  };

  for (const role of ['worker', 'tester', 'reviewer'] as const) {
    it(`K4: ${role} options have exactly the current keys`, async () => {
      const params = await paramsFor(templateConfig(), role);
      expect(Object.keys(params.options ?? {}).sort()).toEqual([...expected[role]].sort());
    });
  }
});

describe('v046-b69 keep: CI tokens never reach options.env', () => {
  it('K5: GITHUB_TOKEN and GH_TOKEN are not in options.env', async () => {
    await withEnv({ GITHUB_TOKEN: 'ghp_b69_k5_token', GH_TOKEN: 'gho_b69_k5_token' }, async () => {
      const env = await envFor(templateConfig(), 'worker');
      const keys = Object.keys(env);
      expect(keys).not.toContain('GITHUB_TOKEN');
      expect(keys).not.toContain('GH_TOKEN');
    });
  });
});
