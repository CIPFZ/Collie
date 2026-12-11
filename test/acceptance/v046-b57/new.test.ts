// v046-b57 new behaviour: an existing pinned R2 directory that is no longer
// intact (tracked file deleted / changed, or `.git` removed) is brought back to
// the pinned commit before it is reused. Helpers follow test/follow.test.ts.
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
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

const OK: SpawnResult = { exitCode: 0, stdout: '', stderr: '' };

interface Call {
  cmd: readonly string[];
  cwd: string;
  mode: OutputMode;
}

const PREFLIGHT_OK = JSON.stringify({ ok: true, checks: [{ name: 'worktree_clean', ok: true }] });

describe('v046-b57 pinned dir repair (new)', { timeout: 300_000 }, () => {
  let box: Sandbox;
  let parent: string;
  let pinnedSha: string;
  let pinnedPath: string;
  let queueSeq = 0;

  function makeSpawn(calls: Call[]): SpawnFn {
    // eslint-disable-next-line @typescript-eslint/require-await -- test fake
    return async (cmd, cwd, mode) => {
      calls.push({ cmd, cwd, mode });
      const cmdStr = cmd.join(' ');
      if (cmd[0] === 'npm' && cmd[1] === 'ci') return OK;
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

  async function runOnce(calls: Call[]): Promise<void> {
    const clock = createFakeClock();
    await follow({
      root: box.root,
      once: true,
      now: clock.now,
      sleep: clock.sleep,
      spawn: makeSpawn(calls),
      sendNotify: () => Promise.resolve(),
      out: () => {
        /* noop */
      },
      pinnedParentDir: parent,
    });
  }

  /** Move to a new base commit (pinned version unchanged) and push it. */
  async function newBase(): Promise<void> {
    const head = (await git(box.root, ['rev-parse', 'HEAD'])).trim();
    box.write('docs/ops/next.md', nextRunMd(head, pinnedSha, 4), box.root);
    // only next.md: follow's own state files must stay out of this commit
    await git(box.root, ['add', 'docs/ops/next.md']);
    await git(box.root, ['commit', '-q', '-m', 'ops: next -> run again']);
    await git(box.root, ['push', '-q', 'origin', 'main']);
  }

  beforeEach(async () => {
    queueSeq = 0;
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

    const calls: Call[] = [];
    await runOnce(calls);
    expect(existsSync(join(pinnedPath, 'templates', 'collie.toml'))).toBe(true);
  });

  afterEach(() => {
    box.dispose();
  });

  function expectQueueStartedFromPinned(calls: Call[]): void {
    const cont = calls.filter((c) => c.cmd.includes('--continue'));
    expect(cont.length).toBe(1);
    expect(cont[0]?.cmd).toContain(join(pinnedPath, 'src', 'cli.ts'));
  }

  it('S1: deleted tracked file is restored from the pinned commit, queue still starts', async () => {
    unlinkSync(join(pinnedPath, 'templates', 'collie.toml'));
    expect(existsSync(join(pinnedPath, 'templates', 'collie.toml'))).toBe(false);

    await newBase();
    const calls: Call[] = [];
    await runOnce(calls);

    const expected = await git(box.root, ['show', `${pinnedSha}:templates/collie.toml`]);
    expect(existsSync(join(pinnedPath, 'templates', 'collie.toml'))).toBe(true);
    expect(readFileSync(join(pinnedPath, 'templates', 'collie.toml'), 'utf8')).toBe(expected);
    expectQueueStartedFromPinned(calls);
  });

  it('S2: changed tracked file is restored to the pinned content', async () => {
    writeFileSync(join(pinnedPath, 'src', 'git.ts'), 'export const tampered = true;\n');

    await newBase();
    const calls: Call[] = [];
    await runOnce(calls);

    const expected = await git(box.root, ['show', `${pinnedSha}:src/git.ts`]);
    expect(readFileSync(join(pinnedPath, 'src', 'git.ts'), 'utf8')).toBe(expected);
    expectQueueStartedFromPinned(calls);
  });

  it('S3: removed .git file → dir is a worktree at the pinned commit again', async () => {
    unlinkSync(join(pinnedPath, '.git'));

    await newBase();
    const calls: Call[] = [];
    await runOnce(calls);

    const head = (await git(pinnedPath, ['rev-parse', 'HEAD'])).trim();
    expect(head).toMatch(/^[0-9a-f]{40}$/);
    expect(head).toBe(pinnedSha);
    expectQueueStartedFromPinned(calls);
  });
});
