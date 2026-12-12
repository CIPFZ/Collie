// Acceptance tests for v046-b74 — [保持] scenario K1: a push that runs past its
// time limit to a remote helper that ignores SIGTERM still leaves no process
// behind once the SIGKILL grace (PUSH_KILL_GRACE_MS in src/git.ts) is over.
//
// The hanging remote is built as in v046-b68 S3: git's `ext::` transport with
// a helper script that forwards upload-pack to the real bare repo, and for
// receive-pack ignores SIGTERM (`trap '' TERM`) and keeps looping. Every
// helper process carries the sandbox directory in its command line, so
// leftovers are found via /proc and killed in afterEach.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git, GitError, push } from '../../../src/git.js';
import { Sandbox } from '../../support/sandbox.js';

/** PUSH_KILL_GRACE_MS in src/git.ts (not exported). */
const PUSH_KILL_GRACE_MS = 2000;
/** Extra time, on top of the grace, for the signal to land and the kernel to reap. */
const REAP_MARGIN_MS = 3000;

type PushWithLimit = (
  cwd: string,
  remote: string,
  branch: string,
  timeoutMs: number,
) => Promise<void>;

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

/** ext:: helper: forwards fetch / ls-remote; on push ignores SIGTERM and loops (bounded). */
const STUBBORN_HELPER = `#!/bin/sh
case "$1" in
  git-receive-pack)
    trap '' TERM
    i=0
    while [ "$i" -lt 600 ]; do sleep 1; i=$((i + 1)); done
    exit 1
    ;;
  *) exec git "\${1#git-}" "$2" ;;
esac
`;

const HELPER_NAME = 'stubborn-push-helper.sh';

let box: Sandbox;

beforeEach(async () => {
  box = await Sandbox.create();
});

afterEach(() => {
  killProcessesWith(box.dir);
  box.dispose();
});

describe('K1: push to a remote helper that ignores SIGTERM', () => {
  it(
    'K1: push(..., 200) rejects quickly with a timed-out GitError and no helper process is left after the grace',
    { timeout: 30_000 },
    async () => {
      const helper = join(box.dir, HELPER_NAME);
      box.write(HELPER_NAME, STUBBORN_HELPER, box.dir);
      await git(box.root, ['config', 'protocol.ext.allow', 'always']);
      box.write('extra.txt', 'extra\n');
      await box.commitAll('chore: something to push');
      await git(box.root, ['remote', 'set-url', 'origin', `ext::sh ${helper} %S ${box.remote}`]);

      const pushWithLimit = push as unknown as PushWithLimit;
      const started = Date.now();
      const outcome = await pushWithLimit(box.root, 'origin', 'main', 200).then(
        () => ({ threw: false as const, error: undefined }),
        (error: unknown) => ({ threw: true as const, error }),
      );
      const elapsed = Date.now() - started;

      expect(outcome.threw).toBe(true);
      expect(outcome.error).toBeInstanceOf(GitError);
      expect((outcome.error as Error).message).toContain('timed out');
      // Returns at the limit, without waiting for the SIGKILL grace.
      expect(elapsed).toBeLessThan(PUSH_KILL_GRACE_MS);

      const deadline = Date.now() + PUSH_KILL_GRACE_MS + REAP_MARGIN_MS;
      let left = processesWith(helper);
      while (left.length > 0 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 100));
        left = processesWith(helper);
      }
      expect(left).toEqual([]);
    },
  );
});
