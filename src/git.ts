// Thin wrappers over the git CLI (SPEC 4: log / diff / ls-remote / status / commit).
// git runs without a shell and every output is parsed from a machine format
// (-z, --numstat, --porcelain), never from human-oriented text.
import { spawn } from 'node:child_process';

export class GitError extends Error {
  readonly args: readonly string[];
  readonly exitCode: number | null;
  readonly stderr: string;

  constructor(args: readonly string[], exitCode: number | null, stderr: string) {
    super(`git ${args.join(' ')} failed (exit ${String(exitCode)}): ${stderr.trim()}`);
    this.name = 'GitError';
    this.args = args;
    this.exitCode = exitCode;
    this.stderr = stderr;
  }
}

const NUL = '\0';
const FIELD = '\x1f';
/** Porcelain v1 record: two status letters, a space, the path. */
const STATUS_RECORD = /^(?<code>[ A-Z?!]{2}) (?<path>.*)$/s;

/** Runs git in `cwd` and resolves with stdout; rejects with GitError on a non-zero exit. */
export function git(cwd: string, args: readonly string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
    child.on('error', (error) => {
      reject(new GitError(args, null, error.message));
    });
    child.on('close', (code) => {
      const err = Buffer.concat(stderr).toString('utf8');
      if (code === 0) resolve(Buffer.concat(stdout).toString('utf8'));
      else reject(new GitError(args, code, err));
    });
  });
}

/** Resolves a revision to its full sha. */
export async function revParse(cwd: string, rev: string): Promise<string> {
  return (await git(cwd, ['rev-parse', '--verify', '--end-of-options', `${rev}^{commit}`])).trim();
}

export interface CommitInfo {
  sha: string;
  author: string;
  subject: string;
}

/** Commits in `base..head`, oldest first. */
export async function log(cwd: string, base: string, head: string): Promise<CommitInfo[]> {
  const out = await git(cwd, [
    'log',
    '--reverse',
    '-z',
    `--format=%H${FIELD}%an${FIELD}%s`,
    `${base}..${head}`,
    '--',
  ]);
  return out
    .split(NUL)
    .filter((record) => record !== '')
    .map((record) => {
      const [sha = '', author = '', subject = ''] = record.split(FIELD);
      return { sha, author, subject };
    });
}

export interface DiffStatEntry {
  path: string;
  /** null for binary files, which git reports as "-". */
  added: number | null;
  deleted: number | null;
}

export interface DiffStat {
  files: DiffStatEntry[];
  added: number;
  deleted: number;
}

function numstatCount(text: string): number | null {
  return text === '-' ? null : Number(text);
}

/**
 * Per-file line counts for `base..head` (git diff --numstat, the machine form
 * of --stat). Renames are reported as a delete plus an add so every path that
 * changed is listed, e.g. a renamed SPEC.md cannot hide behind its new name.
 */
export async function diffStat(
  cwd: string,
  base: string,
  head: string,
  paths: readonly string[] = [],
): Promise<DiffStat> {
  const out = await git(cwd, [
    'diff',
    '--numstat',
    '-z',
    '--no-renames',
    base,
    head,
    '--',
    ...paths,
  ]);
  const files = out
    .split(NUL)
    .filter((record) => record !== '')
    .map((record): DiffStatEntry => {
      const [added = '', deleted = '', ...rest] = record.split('\t');
      return { path: rest.join('\t'), added: numstatCount(added), deleted: numstatCount(deleted) };
    });
  return {
    files,
    added: files.reduce((sum, f) => sum + (f.added ?? 0), 0),
    deleted: files.reduce((sum, f) => sum + (f.deleted ?? 0), 0),
  };
}

export interface RemoteRef {
  sha: string;
  ref: string;
}

/** Refs advertised by `remote` (a remote name or URL), optionally filtered by patterns. */
export async function lsRemote(
  cwd: string,
  remote: string,
  patterns: readonly string[] = [],
): Promise<RemoteRef[]> {
  const out = await git(cwd, ['ls-remote', '--end-of-options', remote, ...patterns]);
  return out
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => {
      const [sha = '', ref = ''] = line.split('\t');
      return { sha, ref };
    });
}

export interface StatusEntry {
  /** Two-letter porcelain code, e.g. " M", "A ", "??". */
  code: string;
  path: string;
  /** Source path of a rename or copy. */
  from?: string;
}

export interface Status {
  clean: boolean;
  entries: StatusEntry[];
}

/** Working tree status, untracked files included (git status --porcelain=v1 -z). */
export async function status(cwd: string): Promise<Status> {
  const records = (
    await git(cwd, ['status', '--porcelain=v1', '-z', '--untracked-files=all'])
  ).split(NUL);
  const entries: StatusEntry[] = [];
  for (let i = 0; i < records.length; i++) {
    const record = records[i] ?? '';
    if (record === '') continue;
    const parsed = STATUS_RECORD.exec(record);
    if (parsed?.groups === undefined)
      throw new GitError(['status'], 0, `unexpected record ${JSON.stringify(record)}`);
    const { code = '', path = '' } = parsed.groups;
    // With -z a rename or copy is followed by its source path as a separate record.
    if (code.includes('R') || code.includes('C')) {
      i++;
      entries.push({ code, path, from: records[i] ?? '' });
    } else {
      entries.push({ code, path });
    }
  }
  return { clean: entries.length === 0, entries };
}

/** Stages `paths` and commits only them; resolves with the new HEAD sha. */
export async function commit(
  cwd: string,
  message: string,
  paths: readonly string[],
): Promise<string> {
  if (paths.length === 0) throw new GitError(['commit'], null, 'no paths to commit');
  await git(cwd, ['add', '--', ...paths]);
  await git(cwd, ['commit', '-m', message, '--', ...paths]);
  return revParse(cwd, 'HEAD');
}

/** Updates the remote-tracking ref for `branch` from `remote`. */
export async function fetchBranch(cwd: string, remote: string, branch: string): Promise<void> {
  await git(cwd, [
    'fetch',
    '--quiet',
    '--end-of-options',
    remote,
    `+refs/heads/${branch}:refs/remotes/${remote}/${branch}`,
  ]);
}

/**
 * True when `commit` is reachable from `ref` (git merge-base --is-ancestor).
 * This, not ref equality, decides "pushed": the report(collie) envelope commit
 * sits on top of head_sha, so the remote tip is never head_sha itself (SPEC 3.4).
 */
export async function isAncestor(cwd: string, commit: string, ref: string): Promise<boolean> {
  try {
    await git(cwd, ['merge-base', '--is-ancestor', commit, ref]);
    return true;
  } catch (error) {
    // Exit 1 means "not an ancestor"; anything else (unknown object, bad ref) is an error.
    if (error instanceof GitError && error.exitCode === 1) return false;
    throw error;
  }
}

/** Fetches `branch` and reports whether `sha` is contained in the remote branch. */
export async function remoteContains(
  cwd: string,
  remote: string,
  branch: string,
  sha: string,
): Promise<boolean> {
  await fetchBranch(cwd, remote, branch);
  return isAncestor(cwd, sha, `refs/remotes/${remote}/${branch}`);
}

/** Creates a detached worktree at `path` checked out at `rev`. */
export async function addWorktree(cwd: string, path: string, rev: string): Promise<void> {
  await git(cwd, ['worktree', 'add', '--detach', '--quiet', path, rev]);
}

/** Removes a worktree created by addWorktree, discarding anything written inside it. */
export async function removeWorktree(cwd: string, path: string): Promise<void> {
  await git(cwd, ['worktree', 'remove', '--force', path]);
}

/** File paths changed between two commits (git diff --name-only, SPEC 3.5 CI attribution). */
export async function diffNameOnly(cwd: string, base: string, head: string): Promise<string[]> {
  const out = await git(cwd, ['diff', '--name-only', '-z', base, head, '--']);
  return out.split(NUL).filter((path) => path !== '');
}

/**
 * SPEC 16.44 (v046-b68): grace between SIGTERM and SIGKILL when a push runs
 * past its time limit.
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.44: signal ladder grace, named constant
const PUSH_KILL_GRACE_MS = 2000;

/**
 * Sends `signal` to the whole process group led by `pid`; a group that already
 * exited (ESRCH) is not an error. The child is spawned detached, so it leads
 * its own group: `-pid` reaches the remote helper that `git push` starts
 * (e.g. git-remote-ext), which would otherwise survive and keep the output
 * pipes open.
 */
function signalGroup(pid: number | undefined, signal: NodeJS.Signals): void {
  if (pid === undefined) return;
  try {
    process.kill(-pid, signal);
  } catch {
    // ESRCH: already gone. Nothing else is actionable here.
  }
}

/**
 * Pushes `branch` to `remote` (SPEC 12.1). With `timeoutMs` (SPEC 16.44) the
 * push is cut off after that long — SIGTERM to the process group, then SIGKILL
 * after a grace period — and rejects with a GitError whose message says it
 * timed out and how long the limit was.
 */
export async function push(
  cwd: string,
  remote: string,
  branch: string,
  timeoutMs?: number,
): Promise<void> {
  const args = ['push', '--quiet', '--end-of-options', remote, branch];
  if (timeoutMs === undefined) {
    await git(cwd, args);
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const child = spawn('git', args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
      // Own process group, so the timeout can signal git and its helpers together.
      detached: true,
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let settled = false;
    let killTimer: NodeJS.Timeout | undefined;

    const finish = (): void => {
      clearTimeout(timeoutTimer);
      if (killTimer !== undefined) clearTimeout(killTimer);
    };

    const timeoutTimer = setTimeout(() => {
      // Reject without waiting for 'close': a helper that holds the output pipes
      // would keep the close event from ever firing (SPEC 16.44).
      settled = true;
      signalGroup(child.pid, 'SIGTERM');
      killTimer = setTimeout(() => {
        signalGroup(child.pid, 'SIGKILL');
      }, PUSH_KILL_GRACE_MS);
      killTimer.unref();
      reject(
        new GitError(
          args,
          null,
          `timed out after ${String(timeoutMs)} ms: ${Buffer.concat(stderr).toString('utf8').trim()}`,
        ),
      );
    }, timeoutMs);
    // The limit must not keep the process alive on its own.
    timeoutTimer.unref();

    child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      finish();
      reject(new GitError(args, null, error.message));
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      finish();
      const err = Buffer.concat(stderr).toString('utf8');
      if (code === 0) resolve();
      else reject(new GitError(args, code, err));
    });
  });
}

/** Contents of `path` at `rev`, or undefined when the file does not exist there. */
export async function showFile(
  cwd: string,
  rev: string,
  path: string,
): Promise<string | undefined> {
  const spec = `${rev}:${path}`;
  try {
    await git(cwd, ['cat-file', '-e', spec]);
  } catch (error) {
    if (error instanceof GitError && error.exitCode !== null) return undefined;
    throw error;
  }
  return git(cwd, ['show', spec]);
}
