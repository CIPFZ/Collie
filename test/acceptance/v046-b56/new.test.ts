// v046-b56 new behaviour: `follow: action=` lines carry ` at=<ISO time>`.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { follow, type OutputMode, type SpawnFn, type SpawnResult } from '../../../src/follow.js';
import { git } from '../../../src/git.js';
import { Sandbox } from '../../support/sandbox.js';

const START = Date.UTC(2026, 11, 11, 8, 5, 14);

function nextRunMd(baseSha: string, pinnedSha: string, max: number): string {
  return [
    '状态：开跑',
    `基准提交：${baseSha}`,
    `固定版本：${pinnedSha}`,
    `批次上限：${String(max)}`,
  ].join('\n');
}

function createFakeClock(start: number): {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
} {
  let t = start;
  return {
    now: () => t,
    // eslint-disable-next-line @typescript-eslint/require-await -- test fake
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

function createArgSpawn(rules: { match: string; result: SpawnResult }[]): {
  spawn: SpawnFn;
  calls: Call[];
} {
  const calls: Call[] = [];
  // eslint-disable-next-line @typescript-eslint/require-await -- test fake
  const spawn: SpawnFn = async (cmd, cwd, mode) => {
    calls.push({ cmd, cwd, mode });
    const cmdStr = cmd.join(' ');
    for (const rule of rules) {
      if (cmdStr.includes(rule.match)) return rule.result;
    }
    return OK;
  };
  return { spawn, calls };
}

function lines(output: string[]): string[] {
  return output.join('').split('\n');
}

describe('v046-b56 new', { timeout: 300_000 }, () => {
  let box: Sandbox;
  let baseSha: string;
  let pinnedDir: string;

  beforeEach(async () => {
    box = await Sandbox.create();
    baseSha = (await git(box.root, ['rev-parse', 'HEAD'])).trim();
    pinnedDir = join(box.dir, 'pinned');
    mkdirSync(pinnedDir, { recursive: true });
  });

  afterEach(() => {
    box.dispose();
  });

  function queueSpawn(inner: SpawnFn, qRunId: string): SpawnFn {
    return async (cmd, cwd, mode) => {
      const result = await inner(cmd, cwd, mode);
      if (cmd.some((a) => a === '--continue')) {
        mkdirSync(join(box.root, '.collie', 'runs', qRunId), { recursive: true });
      }
      return result;
    };
  }

  it('S1: action lines carry at=<ISO time of the cycle>', async () => {
    box.write('docs/ops/next.md', nextRunMd(baseSha, baseSha, 4), box.root);
    await box.commitAll('ops: next -> run');
    await git(box.root, ['push', '-q', 'origin', 'main']);

    const preflightJson = JSON.stringify({
      ok: true,
      checks: [{ name: 'worktree_clean', ok: true }],
    });
    const { spawn } = createArgSpawn([
      { match: 'preflight', result: { exitCode: 0, stdout: preflightJson + '\n', stderr: '' } },
      { match: 'report --queue', result: { exitCode: 0, stdout: '# Report\n', stderr: '' } },
      {
        match: '--json',
        result: { exitCode: 0, stdout: JSON.stringify({ reason: 'limit' }) + '\n', stderr: '' },
      },
    ]);

    const output: string[] = [];
    const clock = createFakeClock(START);
    const code = await follow({
      root: box.root,
      intervalSecs: 60,
      timeoutSecs: 100,
      now: clock.now,
      sleep: clock.sleep,
      spawn: queueSpawn(spawn, 'q-20261211080514'),
      sendNotify: () => Promise.resolve(),
      out: (t) => output.push(t),
      pinnedParentDir: pinnedDir,
    });

    expect(code).toBe(0);
    const actionLines = lines(output).filter((l) => l.startsWith('follow: action='));
    expect(actionLines).toEqual([
      'follow: action=run at=2026-12-11T08:05:14.000Z',
      'follow: action=wait at=2026-12-11T08:06:14.000Z',
    ]);
  });
});
