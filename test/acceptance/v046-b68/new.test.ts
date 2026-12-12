// Acceptance tests for v046-b68 — [新] scenarios S1–S4 (push with a time limit,
// SPEC 12.1 / 16.44). The default for push_timeout_secs (K2, first half) is
// also here because it does not exist yet; see MAP.md.
//
// A remote whose `git push` hangs is built with git's `ext::` transport: the
// helper script forwards upload-pack (fetch / ls-remote) to the real bare repo
// and loops (bounded) for receive-pack. Every helper process carries the
// sandbox directory in its command line, so leftovers are found via /proc and
// killed in afterEach.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { follow, type SpawnFn } from '../../../src/follow.js';
import { git, GitError } from '../../../src/git.js';
import type { FakeScene } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { Event } from '../../../src/schema/index.js';
import { templateConfig } from '../../support/template-config.js';
import {
  BATCH,
  fooledReviewerScene,
  honestClaims,
  Sandbox,
  workerScene,
} from '../../support/sandbox.js';

// ---------------------------------------------------------------------------
// git.ts mock: `push` forwards to the real one unless S4 switches on the fake.
// ---------------------------------------------------------------------------

const pushState = vi.hoisted(() => ({ fake: false, calls: [] as unknown[][] }));

vi.mock('../../../src/git.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/git.js')>();
  const realPush = actual.push as unknown as (...args: unknown[]) => Promise<void>;
  return {
    ...actual,
    push: async (...args: unknown[]): Promise<void> => {
      if (pushState.fake) {
        pushState.calls.push(args);
        return;
      }
      await realPush(...args);
    },
  };
});

type PushWithTimeout = (
  cwd: string,
  remote: string,
  branch: string,
  timeoutMs: number,
) => Promise<void>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Pids (other than ours) whose command line contains `token`. */
function processesWith(token: string): number[] {
  const pids: number[] = [];
  let entries: string[];
  try {
    entries = readdirSync('/proc');
  } catch {
    return pids;
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    if (pid === process.pid) continue;
    let cmdline: string;
    try {
      cmdline = readFileSync(join('/proc', entry, 'cmdline'), 'utf8');
    } catch {
      continue;
    }
    if (cmdline.split('\0').join(' ').includes(token)) pids.push(pid);
  }
  return pids;
}

function killProcessesWith(token: string): void {
  for (const pid of processesWith(token)) {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already gone
    }
  }
}

/** Helper for git's ext:: transport: forwards fetch / ls-remote, hangs on push. */
const HANG_HELPER = `#!/bin/sh
case "$1" in
  git-receive-pack)
    i=0
    while [ "$i" -lt 600 ]; do sleep 1; i=$((i + 1)); done
    exit 1
    ;;
  *) exec git "\${1#git-}" "$2" ;;
esac
`;

/** Same forwarding, but push fails at once (exit 1, nothing received). */
const FAIL_HELPER = `#!/bin/sh
case "$1" in
  git-receive-pack) echo "push refused by test helper" >&2; exit 1 ;;
  *) exec git "\${1#git-}" "$2" ;;
esac
`;

async function extRemoteUrl(box: Sandbox, name: string, script: string): Promise<string> {
  const helper = join(box.dir, name);
  box.write(name, script, box.dir);
  await git(box.root, ['config', 'protocol.ext.allow', 'always']);
  return `ext::sh ${helper} %S ${box.remote}`;
}

/** ext:: url of a remote whose fetch / ls-remote work and whose push hangs. */
function hangingRemoteUrl(box: Sandbox): Promise<string> {
  return extRemoteUrl(box, 'hang-push-helper.sh', HANG_HELPER);
}

/** ext:: url of a remote whose fetch / ls-remote work and whose push fails at once. */
function failingRemoteUrl(box: Sandbox): Promise<string> {
  return extRemoteUrl(box, 'fail-push-helper.sh', FAIL_HELPER);
}

/** Adds `push_timeout_secs = secs` to [limits] of the sandbox config (not committed). */
function setPushTimeout(box: Sandbox, secs: number): void {
  const toml = box.read('.collie/collie.toml');
  const anchor = /^api_retry_wait_secs = .*$/m;
  expect(toml).toMatch(anchor);
  box.write(
    '.collie/collie.toml',
    toml.replace(anchor, (line) => `${line}\npush_timeout_secs = ${String(secs)}`),
  );
}

/** The sandbox batch as a pending queue entry, plus the config change, committed and pushed. */
async function prepareQueue(box: Sandbox, pushTimeoutSecs: number): Promise<void> {
  setPushTimeout(box, pushTimeoutSecs);
  const backlog = box
    .read('docs/backlog.md')
    .replace(`| ${BATCH} | 示例功能 | — | running |`, `| ${BATCH} | 示例功能 | — | pending |`);
  box.write('docs/backlog.md', backlog);
  await box.commitAll('chore: push timeout + pending batch');
  await git(box.root, ['push', '-q', 'origin', 'main']);
}

/** Honest worker that pushes its commits, then points origin at `newUrl()`. */
function workerThenSwitch(box: Sandbox, newUrl: () => Promise<string>): FakeScene {
  const inner = workerScene(box, {
    passing: 1,
    failing: 0,
    push: true,
    claims: honestClaims(1, true),
  });
  return {
    ...inner,
    effect: async (ctx) => {
      await inner.effect?.(ctx);
      await git(box.root, ['remote', 'set-url', 'origin', await newUrl()]);
    },
  };
}

function queueFinished(events: Event[]): Event | undefined {
  return events.findLast((e) => e.event === 'queue.finished');
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

let box: Sandbox;

beforeEach(async () => {
  pushState.fake = false;
  pushState.calls = [];
  box = await Sandbox.create();
});

afterEach(() => {
  pushState.fake = false;
  killProcessesWith(box.dir);
  box.dispose();
});

describe('S1: verdict push to a hanging remote is cut off by push_timeout_secs', () => {
  it(
    'S1: queue PASS, exit 0, one verdict.push_failed with "timed out", reviewer→run.finished < 60s',
    { timeout: 180_000 },
    async () => {
      await prepareQueue(box, 1);
      let reviewerAt = 0;
      const reviewer = fooledReviewerScene(box);
      const timedReviewer: FakeScene = {
        ...reviewer,
        effect: async (ctx) => {
          await reviewer.effect?.(ctx);
          reviewerAt = Date.now();
        },
      };
      const runner = new FakeRunner([
        workerThenSwitch(box, () => hangingRemoteUrl(box)),
        timedReviewer,
      ]);

      const code = await box.cli(['run', '--continue', '--max', '1'], runner);
      const returnedAt = Date.now();

      expect(code).toBe(0);
      const events = box.events();
      const finished = queueFinished(events);
      expect(finished).toBeDefined();
      const batches = finished?.batches as { batch_id: string; verdict: string }[] | undefined;
      expect(batches).toHaveLength(1);
      expect(batches?.[0]?.batch_id).toBe(BATCH);
      expect(batches?.[0]?.verdict).toBe('PASS');

      const failed = events.filter((e) => e.event === 'verdict.push_failed');
      expect(failed).toHaveLength(1);
      expect(typeof failed[0]?.error).toBe('string');
      expect(failed[0]?.error as string).toContain('timed out');

      // reviewer.finished and run.finished both happen in this window.
      const reviewerFinished = events.find((e) => e.event === 'reviewer.finished');
      const runFinished = events.find((e) => e.event === 'run.finished');
      expect(reviewerFinished).toBeDefined();
      expect(runFinished).toBeDefined();
      expect(reviewerAt).toBeGreaterThan(0);
      expect(returnedAt - reviewerAt).toBeLessThan(60_000);
    },
  );
});

describe('S2: an immediately failing remote still records a plain push failure', () => {
  it(
    'S2: one verdict.push_failed whose error has no "timed out"',
    { timeout: 180_000 },
    async () => {
      await prepareQueue(box, 1);
      const runner = new FakeRunner([
        workerThenSwitch(box, () => failingRemoteUrl(box)),
        fooledReviewerScene(box),
      ]);

      await box.cli(['run', '--continue', '--max', '1'], runner);

      const events = box.events();
      // The queue really ran this batch (not stopped by a config error).
      const finished = queueFinished(events);
      expect(finished).toBeDefined();
      const batches = finished?.batches as { batch_id: string }[] | undefined;
      expect(batches?.[0]?.batch_id).toBe(BATCH);
      const failed = events.filter((e) => e.event === 'verdict.push_failed');
      expect(failed).toHaveLength(1);
      expect(typeof failed[0]?.error).toBe('string');
      expect(failed[0]?.error as string).not.toContain('timed out');
    },
  );
});

describe('S3: git.ts push gives up after the time limit', () => {
  it(
    'S3: rejects with GitError mentioning "timed out" and 200 within 10s, no hanging child left',
    { timeout: 30_000 },
    async () => {
      const url = await hangingRemoteUrl(box);
      box.write('extra.txt', 'extra\n');
      await box.commitAll('chore: something to push');
      await git(box.root, ['remote', 'set-url', 'origin', url]);

      const actual =
        await vi.importActual<typeof import('../../../src/git.js')>('../../../src/git.js');
      const push = actual.push as unknown as PushWithTimeout;

      const started = Date.now();
      const outcome = await push(box.root, 'origin', 'main', 200).then(
        () => ({ threw: false as const, error: undefined }),
        (error: unknown) => ({ threw: true as const, error }),
      );
      const elapsed = Date.now() - started;

      expect(outcome.threw).toBe(true);
      expect(outcome.error).toBeInstanceOf(actual.GitError);
      expect(outcome.error).toBeInstanceOf(GitError);
      const msg = (outcome.error as Error).message;
      expect(msg).toContain('timed out');
      expect(msg).toContain('200');
      expect(elapsed).toBeLessThan(10_000);

      // Allow the kernel a moment to reap, then nothing of that push may remain.
      let left = processesWith(box.dir);
      for (let i = 0; i < 20 && left.length > 0; i++) {
        await new Promise((r) => setTimeout(r, 100));
        left = processesWith(box.dir);
      }
      expect(left).toEqual([]);
    },
  );
});

describe('S4: follow passes push_timeout_secs to push', () => {
  it('S4: follow --once pushes the local report commit with a 7000 ms limit', async () => {
    setPushTimeout(box, 7);
    await box.commitAll('chore: push timeout 7');
    await git(box.root, ['push', '-q', 'origin', 'main']);

    // A local, unpushed report commit (local ahead of origin/main).
    box.write('docs/ops/queue-q-20261116120000.md', '# Report\n');
    await box.commitAll('ops: report queue q-20261116120000');

    pushState.fake = true;
    // eslint-disable-next-line @typescript-eslint/require-await -- test fake
    const spawn: SpawnFn = async () => ({ exitCode: 0, stdout: '', stderr: '' });
    let t = 0;
    await follow({
      root: box.root,
      once: true,
      now: () => t,
      // eslint-disable-next-line @typescript-eslint/require-await -- test fake
      sleep: async (ms: number) => {
        t += ms;
      },
      spawn,
      sendNotify: () => Promise.resolve(),
      out: () => {
        /* noop */
      },
      pinnedParentDir: join(box.dir, 'pinned'),
    });

    expect(pushState.calls.length).toBeGreaterThanOrEqual(1);
    for (const args of pushState.calls) {
      expect(args[0]).toBe(box.root);
      expect(args[3]).toBe(7000);
    }
  });
});

describe('K2 (default part): push_timeout_secs defaults to 120', () => {
  it('K2: parseConfig of the template config gives limits.push_timeout_secs = 120', () => {
    const cfg = templateConfig();
    const limits = cfg.limits as unknown as { push_timeout_secs?: unknown };
    expect(limits.push_timeout_secs).toBe(120);
  });
});
