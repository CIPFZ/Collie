// v046-b57 kept behaviour: pinned R2 dir reuse / creation / npm ci failure /
// location. Helpers follow test/follow.test.ts.
import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { follow, type OutputMode, type SpawnFn, type SpawnResult } from '../../../src/follow.js';
import { git } from '../../../src/git.js';
import { Sandbox } from '../../support/sandbox.js';

const SHA_PREFIX = 12;
const TOML_CONTENT = '[pinned]\nname = "pinned-template"\n';
const GIT_TS_CONTENT = 'export const pinnedMarker = "pinned git.ts";\n';

function nextRunMd(baseSha: string, pinnedSha: string, max: number): string {
  return [
    '状态：开跑',
    `基准提交：${baseSha}`,
    `固定版本：${pinnedSha}`,
    `批次上限：${String(max)}`,
  ].join('\n');
}

function createFakeClock(start = 0): { now: () => number; sleep: (ms: number) => Promise<void> } {
  let t = start;
  return {
    now: () => t,
    // eslint-disable-next-line @typescript-eslint/require-await -- test fake: synchronous but must match async signature
    sleep: async (ms: number) => {
      t += ms;
    },
  };
}

const SIXTY_SEC_MS = 60_000;
const FIVE_MIN_MS = 5 * 60_000;

const OK: SpawnResult = { exitCode: 0, stdout: '', stderr: '' };

interface Call {
  cmd: readonly string[];
  cwd: string;
  mode: OutputMode;
}

const PREFLIGHT_OK = JSON.stringify({ ok: true, checks: [{ name: 'worktree_clean', ok: true }] });

describe('v046-b57 pinned dir (keep)', { timeout: 300_000 }, () => {
  let box: Sandbox;
  let parent: string;
  let pinnedSha: string;
  let pinnedPath: string;
  let queueSeq = 0;
  let npmCiFailures = 0;

  function makeSpawn(calls: Call[]): SpawnFn {
    // eslint-disable-next-line @typescript-eslint/require-await -- test fake
    return async (cmd, cwd, mode) => {
      calls.push({ cmd, cwd, mode });
      const cmdStr = cmd.join(' ');
      if (cmd[0] === 'npm' && cmd[1] === 'ci') {
        if (npmCiFailures > 0) {
          npmCiFailures--;
          return { exitCode: 1, stdout: '', stderr: 'npm ci failed' };
        }
        return OK;
      }
      if (cmdStr.includes('preflight')) {
        return { exitCode: 0, stdout: PREFLIGHT_OK + '\n', stderr: '' };
      }
      if (cmd.includes('--continue')) {
        queueSeq++;
        mkdirSync(join(box.root, '.collie', 'runs', `q-2026121212000${String(queueSeq)}`), {
          recursive: true,
        });
        return { exitCode: 0, stdout: 'done\n', stderr: '' };
      }
      if (cmdStr.includes('report') && cmdStr.includes('--json')) {
        return { exitCode: 0, stdout: '{}', stderr: '' };
      }
      if (cmdStr.includes('report')) return { exitCode: 0, stdout: '# R\n', stderr: '' };
      return OK;
    };
  }

  async function runOnce(
    calls: Call[],
    clock = createFakeClock(),
    notifications: string[] = [],
  ): Promise<void> {
    await follow({
      root: box.root,
      once: true,
      now: clock.now,
      sleep: clock.sleep,
      spawn: makeSpawn(calls),
      // eslint-disable-next-line @typescript-eslint/require-await -- test fake
      sendNotify: async (text: string) => {
        notifications.push(text);
      },
      out: () => {
        /* noop */
      },
      pinnedParentDir: parent,
    });
  }

  async function newBase(): Promise<void> {
    const head = (await git(box.root, ['rev-parse', 'HEAD'])).trim();
    box.write('docs/ops/next.md', nextRunMd(head, pinnedSha, 4), box.root);
    // only next.md: follow's own state files must stay out of this commit
    await git(box.root, ['add', 'docs/ops/next.md']);
    await git(box.root, ['commit', '-q', '-m', 'ops: next -> run again']);
    await git(box.root, ['push', '-q', 'origin', 'main']);
  }

  const isNpmCi = (c: Call): boolean => c.cmd[0] === 'npm' && c.cmd[1] === 'ci';
  const continueCalls = (calls: Call[]): Call[] =>
    calls.filter((c) => c.cmd.includes('--continue'));

  beforeEach(async () => {
    queueSeq = 0;
    npmCiFailures = 0;
    box = await Sandbox.create();
    parent = join(box.dir, 'pinned');
    mkdirSync(parent, { recursive: true });
    box.write('templates/collie.toml', TOML_CONTENT, box.root);
    box.write('src/git.ts', GIT_TS_CONTENT, box.root);
    pinnedSha = await box.commitAll('chore: pinned version files');
    box.write('docs/ops/next.md', nextRunMd(pinnedSha, pinnedSha, 4), box.root);
    await box.commitAll('ops: next -> run');
    await git(box.root, ['push', '-q', 'origin', 'main']);
    pinnedPath = join(parent, `collie-r2-sandbox-${pinnedSha.slice(0, SHA_PREFIX)}`);
  });

  afterEach(() => {
    box.dispose();
  });

  it('K1: intact pinned dir is reused as is — untracked marker stays, no npm ci', async () => {
    await runOnce([]);
    expect(existsSync(pinnedPath)).toBe(true);
    writeFileSync(join(pinnedPath, 'marker.txt'), 'marker\n');

    await newBase();
    const calls: Call[] = [];
    await runOnce(calls);

    expect(existsSync(join(pinnedPath, 'marker.txt'))).toBe(true);
    expect(calls.some(isNpmCi)).toBe(false);
    // the second round really ran a queue from the same pinned dir
    const cont = continueCalls(calls);
    expect(cont.length).toBe(1);
    expect(cont[0]?.cmd).toContain(join(pinnedPath, 'src', 'cli.ts'));
  });

  it('K2: missing pinned dir is created at the pinned commit and npm ci runs once', async () => {
    expect(existsSync(pinnedPath)).toBe(false);
    const calls: Call[] = [];
    await runOnce(calls);

    const head = (await git(pinnedPath, ['rev-parse', 'HEAD'])).trim();
    expect(head).toMatch(/^[0-9a-f]{40}$/);
    expect(head).toBe(pinnedSha);
    const ci = calls.filter(isNpmCi);
    expect(ci.length).toBe(1);
    expect(ci[0]?.cwd).toBe(pinnedPath);
  });

  it('K3: npm ci failure → dir removed, one notification, backoff; after backoff builds and starts queue', async () => {
    npmCiFailures = 1;
    const clock = createFakeClock();
    const notifications: string[] = [];

    const calls1: Call[] = [];
    await runOnce(calls1, clock, notifications);
    expect(calls1.filter(isNpmCi).length).toBe(1);
    expect(existsSync(pinnedPath)).toBe(false);
    expect(notifications.filter((n) => n.includes('固定版本')).length).toBe(1);
    expect(continueCalls(calls1).length).toBe(0);

    // within backoff: nothing is attempted
    const calls2: Call[] = [];
    await runOnce(calls2, clock, notifications);
    expect(calls2.length).toBe(0);
    expect(existsSync(pinnedPath)).toBe(false);
    expect(notifications.filter((n) => n.includes('固定版本')).length).toBe(1);

    await clock.sleep(FIVE_MIN_MS + SIXTY_SEC_MS);
    const calls3: Call[] = [];
    await runOnce(calls3, clock, notifications);
    expect(calls3.filter(isNpmCi).length).toBe(1);
    expect(existsSync(pinnedPath)).toBe(true);
    const cont = continueCalls(calls3);
    expect(cont.length).toBe(1);
    expect(cont[0]?.cmd).toContain(join(pinnedPath, 'src', 'cli.ts'));
    expect(notifications.filter((n) => n.includes('固定版本')).length).toBe(1);
  });

  it('K4: pinned dir only inside the injected parent, none new in system tmpdir', async () => {
    const sysTmp = tmpdir();
    const before = new Set(readdirSync(sysTmp).filter((d) => d.startsWith('collie-r2-')));

    await runOnce([]);
    await newBase();
    await runOnce([]);

    expect(readdirSync(parent)).toContain(`collie-r2-sandbox-${pinnedSha.slice(0, SHA_PREFIX)}`);
    const after = readdirSync(sysTmp).filter((d) => d.startsWith('collie-r2-'));
    expect(after.filter((d) => !before.has(d))).toEqual([]);
  });

  it('K5: unrelated dir in the same parent survives the S1 round; no tracked file in main repo changed', async () => {
    const other = join(parent, 'unrelated-dir');
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, 'keep.txt'), 'keep me\n');

    await runOnce([]);
    unlinkSync(join(pinnedPath, 'templates', 'collie.toml'));
    await newBase();
    const calls: Call[] = [];
    await runOnce(calls);
    expect(continueCalls(calls).length).toBe(1);

    expect(existsSync(other)).toBe(true);
    expect(existsSync(join(other, 'keep.txt'))).toBe(true);
    const status = await git(box.root, ['status', '--porcelain']);
    const tracked = status
      .split('\n')
      .filter((l) => l.length > 0)
      .filter((l) => !l.startsWith('??'));
    expect(tracked).toEqual([]);
  });
});
