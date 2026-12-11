// v046-b61 new behaviour: the env handed to the SDK (options.env) is built from
// an allow list — `[env].allow` in the config, or a built-in default list when
// the section is absent — instead of "everything except two tokens".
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

function scripted(): { query: ClaudeQuery; calls: ClaudeQueryParams[] } {
  const calls: ClaudeQueryParams[] = [];
  const query: ClaudeQuery = async function* (params) {
    calls.push(params);
    await Promise.resolve();
    yield success();
  };
  return { query, calls };
}

function configWithAllow(allow: string[]): CollieConfig {
  const withEnv = { ...templateConfig(), env: { allow } };
  // `env` is not on CollieConfig yet; a non-literal value carries it through.
  return withEnv;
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

async function envFor(
  config: CollieConfig,
  role: AgentRole,
): Promise<Record<string, string | undefined>> {
  const { query, calls } = scripted();
  await new ClaudeRunner(config, { query }).run(opts(config, role));
  const env = calls[0]?.options?.env;
  expect(env).toBeDefined();
  return env ?? {};
}

const BASE = {
  PATH: process.env.PATH ?? '/usr/bin:/bin',
  HOME: process.env.HOME ?? '/home/collie-test',
};

describe('v046-b61 new: options.env comes from [env].allow', () => {
  it('S1: allow = ["PATH", "HOME"] passes exactly PATH and HOME, values unchanged', async () => {
    await withEnv(
      {
        ...BASE,
        COLLIE_PROBE_A: 'probe-a',
        CLAUDE_CODE_PLUGIN_DIRS: '/plugins',
        GITHUB_TOKEN: 'ghp_s1_token',
      },
      async () => {
        const env = await envFor(configWithAllow(['PATH', 'HOME']), 'worker');
        expect(Object.keys(env).sort()).toEqual(['HOME', 'PATH']);
        expect(env.PATH).toBe(process.env.PATH);
        expect(env.HOME).toBe(process.env.HOME);
      },
    );
  });

  it('S2: allow = ["PROBE_*"] matches by prefix only', async () => {
    await withEnv({ ...BASE, PROBE_A: 'a', PROBE_B: 'b', OTHER_PROBE_A: 'other' }, async () => {
      const env = await envFor(configWithAllow(['PROBE_*']), 'worker');
      expect(Object.keys(env).sort()).toEqual(['PROBE_A', 'PROBE_B']);
      expect(env.PROBE_A).toBe('a');
      expect(env.PROBE_B).toBe('b');
    });
  });

  it('S3: allow = ["*_proxy"] matches by suffix, case-sensitively', async () => {
    await withEnv(
      {
        ...BASE,
        http_proxy: 'http://proxy.invalid:1',
        HTTPS_proxy: 'http://proxy.invalid:2',
        proxy_x: 'x',
      },
      async () => {
        const env = await envFor(configWithAllow(['*_proxy']), 'worker');
        expect(Object.keys(env).sort()).toEqual(['HTTPS_proxy', 'http_proxy'].sort());
        expect(env.http_proxy).toBe('http://proxy.invalid:1');
        expect(env.HTTPS_proxy).toBe('http://proxy.invalid:2');
      },
    );
  });

  it('S4: without an [env] section the default list drops COLLIE_* and CLAUDE_CODE_* but keeps PATH and HOME', async () => {
    await withEnv({ ...BASE, COLLIE_PROBE_X: 'x', CLAUDE_CODE_PROBE_S4: 'cc' }, async () => {
      const config = templateConfig();
      expect(config).not.toHaveProperty('env');
      const env = await envFor(config, 'worker');
      const keys = Object.keys(env);
      expect(keys).not.toContain('COLLIE_PROBE_X');
      expect(keys).not.toContain('CLAUDE_CODE_PROBE_S4');
      expect(keys).toContain('PATH');
      expect(keys).toContain('HOME');
    });
  });

  it('S5: GITHUB_TOKEN and GH_TOKEN are dropped even when allow lists them', async () => {
    await withEnv({ ...BASE, GITHUB_TOKEN: 'ghp_s5_token', GH_TOKEN: 'gho_s5_token' }, async () => {
      const env = await envFor(configWithAllow(['PATH', 'GITHUB_TOKEN', 'GH_TOKEN']), 'worker');
      const keys = Object.keys(env);
      expect(keys).not.toContain('GITHUB_TOKEN');
      expect(keys).not.toContain('GH_TOKEN');
      // The allow list is in force: only PATH survives.
      expect(keys).toEqual(['PATH']);
    });
  });

  it('S7: reviewer and tester also get exactly the allowed keys', async () => {
    await withEnv(
      { ...BASE, COLLIE_PROBE_A: 'probe-a', CLAUDE_CODE_PLUGIN_DIRS: '/plugins' },
      async () => {
        const config = configWithAllow(['PATH', 'HOME']);
        const reviewerEnv = await envFor(config, 'reviewer');
        expect(Object.keys(reviewerEnv).sort()).toEqual(['HOME', 'PATH']);
        const testerEnv = await envFor(config, 'tester');
        expect(Object.keys(testerEnv).sort()).toEqual(['HOME', 'PATH']);
      },
    );
  });
});

describe('v046-b61 new: parseConfig validates [env].allow', () => {
  const tomlWithAllow = (items: string[]): string => {
    const base = templateConfigToml();
    return `${base}\n[env]\nallow = ${JSON.stringify(items)}\n`;
  };

  it('S6: a well-formed [env] section is accepted (control)', () => {
    const parsed = parseConfig(tomlWithAllow(['PATH', 'LC_*', '*_proxy', 'A1_B']), 'inline.toml');
    const env = (parsed as unknown as { env?: { allow?: string[] } }).env;
    expect(env?.allow).toEqual(['PATH', 'LC_*', '*_proxy', 'A1_B']);
  });

  for (const bad of ['A*B', '1ABC', 'A-B']) {
    it(`S6: rejects allow item ${JSON.stringify(bad)} and names it`, () => {
      // A valid section must parse, so the rejection below is about the item.
      expect(() => parseConfig(tomlWithAllow(['PATH']), 'inline.toml')).not.toThrow();
      expect(() => parseConfig(tomlWithAllow(['PATH', bad]), 'inline.toml')).toThrow(bad);
    });
  }

  it('S6: rejects the empty allow item ""', () => {
    expect(() => parseConfig(tomlWithAllow(['PATH']), 'inline.toml')).not.toThrow();
    let message = '';
    expect(() => {
      try {
        parseConfig(tomlWithAllow(['PATH', '']), 'inline.toml');
      } catch (error) {
        message = error instanceof Error ? error.message : String(error);
        throw error;
      }
    }).toThrow();
    // The empty item has no text of its own; the message must point at env.allow.
    expect(message).toMatch(/env\.allow/);
  });
});

/** templates/collie.toml with the placeholders filled, as test/support does. */
function templateConfigToml(): string {
  const raw = readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'templates', 'collie.toml'),
    'utf8',
  );
  return raw
    .replace('"{{name}}"', JSON.stringify('test-project'))
    .replace('"{{repo}}"', JSON.stringify('https://github.com/test-org/test-project'));
}
