// v046-b56 keep: behaviour that must not change when action lines gain ` at=`.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  follow,
  type FollowJson,
  type OutputMode,
  type SpawnFn,
  type SpawnResult,
} from '../../../src/follow.js';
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

function nextWaitMd(baseSha: string, matter: string): string {
  return ['状态：等所有者裁定', `基准提交：${baseSha}`, `裁定事项：${matter}`].join('\n');
}

function lines(output: string[]): string[] {
  return output.join('').split('\n');
}

describe('v046-b56 keep', { timeout: 300_000 }, () => {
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

  function runSpawn(): { spawn: SpawnFn; calls: Call[] } {
    const preflightJson = JSON.stringify({
      ok: true,
      checks: [{ name: 'worktree_clean', ok: true }],
    });
    const { spawn, calls } = createArgSpawn([
      { match: 'preflight', result: { exitCode: 0, stdout: preflightJson + '\n', stderr: '' } },
      { match: 'report --queue', result: { exitCode: 0, stdout: '# Report\n', stderr: '' } },
      {
        match: '--json',
        result: { exitCode: 0, stdout: JSON.stringify({ reason: 'limit' }) + '\n', stderr: '' },
      },
    ]);
    return { spawn: queueSpawn(spawn, 'q-20261211080514'), calls };
  }

  async function setupRun(): Promise<void> {
    box.write('docs/ops/next.md', nextRunMd(baseSha, baseSha, 4), box.root);
    await box.commitAll('ops: next -> run');
    await git(box.root, ['push', '-q', 'origin', 'main']);
  }

  /** The S1 call: interval 60, timeout 100, clock from START. */
  async function s1Call(clock: ReturnType<typeof createFakeClock>): Promise<{
    code: number;
    output: string[];
  }> {
    const output: string[] = [];
    const code = await follow({
      root: box.root,
      intervalSecs: 60,
      timeoutSecs: 100,
      now: clock.now,
      sleep: clock.sleep,
      spawn: runSpawn().spawn,
      sendNotify: () => Promise.resolve(),
      out: (t) => output.push(t),
      pinnedParentDir: pinnedDir,
    });
    return { code, output };
  }

  it('K1: dryRun prints exactly one `action: run` line without at=', async () => {
    await setupRun();
    const output: string[] = [];
    const clock = createFakeClock(START);
    const { spawn, calls } = runSpawn();
    await follow({
      root: box.root,
      dryRun: true,
      intervalSecs: 60,
      now: clock.now,
      sleep: clock.sleep,
      spawn,
      sendNotify: () => Promise.resolve(),
      out: (t) => output.push(t),
      pinnedParentDir: pinnedDir,
    });
    const nonEmpty = lines(output).filter((l) => l !== '');
    expect(nonEmpty).toHaveLength(1);
    expect(nonEmpty[0]?.startsWith('action: run')).toBe(true);
    expect(nonEmpty[0]).not.toContain('at=');
    expect(calls).toHaveLength(0);
  });

  it('K2: S1 call prints timeout line and unchanged run result line', async () => {
    await setupRun();
    const clock = createFakeClock(START);
    const { code, output } = await s1Call(clock);
    expect(code).toBe(0);
    const all = lines(output);
    expect(all).toContain('follow: timeout reached');
    const resultLines = all.filter((l) => l.startsWith('action: run baseSha='));
    expect(resultLines).toHaveLength(1);
    expect(resultLines[0]).toContain('exitCode=0');
    expect(resultLines[0]).toContain(`baseSha=${baseSha}`);
    expect(resultLines[0]).not.toContain(' at=');
  });

  it('K3: handled base → 3 wait lines with timeout 150, spawn never called', async () => {
    await setupRun();
    const clock = createFakeClock(START);
    await s1Call(clock);
    const state1 = JSON.parse(
      readFileSync(join(box.root, '.collie', 'follow.json'), 'utf8'),
    ) as FollowJson;
    expect(state1.handledBase).toBe(baseSha);

    const output: string[] = [];
    const { spawn, calls } = runSpawn();
    const code = await follow({
      root: box.root,
      intervalSecs: 60,
      timeoutSecs: 150,
      now: clock.now,
      sleep: clock.sleep,
      spawn,
      sendNotify: () => Promise.resolve(),
      out: (t) => output.push(t),
      pinnedParentDir: pinnedDir,
    });
    expect(code).toBe(0);
    const all = lines(output);
    expect(all.filter((l) => l.startsWith('follow: action=wait'))).toHaveLength(3);
    expect(all.filter((l) => l.startsWith('follow: action='))).toHaveLength(3);
    expect(calls).toHaveLength(0);
  });

  it('K4: 等所有者裁定 → notify_wait line; notify, follow.json, commits, push unchanged', async () => {
    box.write('docs/ops/next.md', nextWaitMd(baseSha, 'check v04'), box.root);
    await box.commitAll('ops: next -> wait');
    await git(box.root, ['push', '-q', 'origin', 'main']);
    const headBefore = (await git(box.root, ['rev-parse', 'HEAD'])).trim();
    const remoteBefore = (await git(box.remote, ['rev-parse', 'main'])).trim();

    const output: string[] = [];
    const notifications: string[] = [];
    const clock = createFakeClock(START);
    const { spawn, calls } = createArgSpawn([]);
    const code = await follow({
      root: box.root,
      once: true,
      intervalSecs: 60,
      now: clock.now,
      sleep: clock.sleep,
      spawn,
      // eslint-disable-next-line @typescript-eslint/require-await -- test fake
      sendNotify: async (text: string) => {
        notifications.push(text);
      },
      out: (t) => output.push(t),
      pinnedParentDir: pinnedDir,
    });
    expect(code).toBe(0);

    const actionLines = lines(output).filter((l) => l.startsWith('follow: action='));
    expect(actionLines).toHaveLength(1);
    expect(actionLines[0]).toMatch(/^follow: action=notify_wait( |$)/);

    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toContain('check v04');

    const state = JSON.parse(
      readFileSync(join(box.root, '.collie', 'follow.json'), 'utf8'),
    ) as FollowJson;
    expect(state.notified).toHaveLength(1);
    expect(state.handledBase).toBeNull();
    expect(state.pendingReport).toBeUndefined();

    expect((await git(box.root, ['rev-parse', 'HEAD'])).trim()).toBe(headBefore);
    expect((await git(box.remote, ['rev-parse', 'main'])).trim()).toBe(remoteBefore);
    expect(calls).toHaveLength(0);
  });
});
