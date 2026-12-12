// R2's single-batch loop (SPEC 6): task -> worker -> report -> own evidence ->
// (pre-arbitrate: skip reviewer if non-PASS) -> reviewer in a head_sha worktree
// -> verdict -> arbiter -> progress.  SPEC 16.29 (v046-b43).
// Deterministic: no LLM decides anything here (ROLES 2 R2).
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { arbitrate, type ArbiterDecision } from './arbiter.js';
import { BACKLOG_RELATIVE_PATH, loadBacklog, setBatchStatus } from './backlog.js';
import { queryCi, type Clock, type FetchLike } from './ci.js';
import { loadConfig } from './config.js';
import { collectEvidence, type Evidence } from './evidence.js';
import { isR2Commit } from './evidence.js';
import { gateDecision, type GateInput } from './gate.js';
import {
  addWorktree,
  commit,
  git,
  isAncestor,
  log,
  push,
  remoteContains,
  removeWorktree,
  revParse,
  status,
} from './git.js';
import {
  checkHeartbeat,
  removeHeartbeat,
  touchHeartbeat,
  updateHeartbeat,
  writeHeartbeat,
} from './heartbeat.js';
import { createJournal, EVENTS_FILE_NAME, RUNS_RELATIVE_DIR, type Journal } from './journal.js';
import { LivenessMonitor, runLadder, type LadderReason } from './ladder.js';
import { runPreflight } from './preflight.js';
import { writeProgress } from './progress.js';
import { readVerdict, runReviewer, verdictPath } from './roles/reviewer.js';
import { buildTask, readReport, runWorker, taskPath, writeTask } from './roles/worker.js';
import { CLAUDE_SDK_PACKAGE } from './runner/claude.js';
import type { AgentRunner, RunHandle } from './runner/index.js';
import { prepareAcceptance, type RedCheckFn } from './acceptance.js';
import type {
  Acceptance,
  Batch,
  BatchStatus,
  Event,
  EventType,
  Report,
  Verdict,
  VerdictValue,
} from './schema/index.js';
import { RunIdSchema, SCHEMA_VERSION } from './schema/index.js';

/** SPEC 16.23: maximum number of output lines kept in acceptance.failed output_tail. */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.23: named constant
export const OUTPUT_TAIL_MAX_LINES = 20;

/** SPEC 16.23: maximum characters per line in acceptance.failed output_tail. */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.23: named constant
export const OUTPUT_TAIL_MAX_LINE_LENGTH = 300;

/** SPEC 5 exit codes of `collie run`. */
/* eslint-disable no-restricted-syntax, @typescript-eslint/no-magic-numbers -- SPEC 5 exit codes */
export const EXIT_CODES: Readonly<Record<VerdictValue | 'ERROR' | 'PAUSED', number>> = {
  PASS: 0,
  FIX: 10,
  BLOCK: 20,
  PAUSED: 30,
  ERROR: 1,
};
/* eslint-enable no-restricted-syntax, @typescript-eslint/no-magic-numbers */

// eslint-disable-next-line no-restricted-syntax -- unit conversion, not a threshold
const MS_PER_SECOND = 1000;
/** SPEC 3.6: worker.finished.final_text is cut to this many characters (a format bound, not a tunable). */
// eslint-disable-next-line no-restricted-syntax -- fixed by SPEC 3.6
export const FINAL_TEXT_MAX = 2000;

/** Raw event stream from the agent (SPEC 11.3), separate from Collie's own journal. */
export const STREAM_FILE_NAME = 'stream.ndjson';

/** Raw event stream from the reviewer (SPEC 12.1), same format and redaction as worker. */
export const REVIEWER_STREAM_FILE_NAME = 'reviewer.stream.ndjson';

/** Raw event stream from the tester (SPEC 16.14), same format and redaction as worker. */
export const TESTER_STREAM_FILE_NAME = 'tester.stream.ndjson';

/**
 * Dependencies approved by SPEC 2.2 and ADR-002, plus the platform SDK of the
 * Claude runner (ADR-004, named by the runner itself); rule 3 blocks anything else.
 */
export const APPROVED_DEPENDENCIES: readonly string[] = [
  CLAUDE_SDK_PACKAGE,
  'commander',
  'zod',
  'smol-toml',
  'yaml',
  'vitest',
  'tsx',
  'typescript',
  '@types/node',
  'eslint',
  '@eslint/js',
  'typescript-eslint',
  'prettier',
  'eslint-config-prettier',
];

export interface RunContext {
  root: string;
  batchId: string;
  runId: string;
  runner: AgentRunner;
  fetch: FetchLike;
  /** Git remote that "pushed" is checked against. */
  remote: string;
  /** Injected clock for deterministic envelopes and journal timestamps. */
  now: () => Date;
  /** Diagnostic output for stderr (SPEC 12.1: startup CI warning). */
  err?: (text: string) => void;
  /** Override for tests; when set, disables the internal wallclock timer. */
  workerSignal?: AbortSignal;
  /** Override for tests; when set, used as the tester step's abort signal (SPEC 16.14). */
  testerSignal?: AbortSignal;
  /** Override for tests; injectable red-check function passed to prepareAcceptance (SPEC 16.14). */
  redCheck?: RedCheckFn;
  /** Time source for the CI wait; tests pass a fake one. */
  clock?: Clock;
  /** Injected delay for the signal ladder grace periods (SPEC 11.6: tests must not wait >2s). */
  ladderDelay?: (ms: number) => Promise<void>;
  /** Override the liveness monitor check interval (ms) for tests. */
  livenessIntervalMs?: number;
  /** Injected monotonic clock for the liveness monitor (SPEC 11.5); defaults to Date.now. */
  livenessNow?: () => number;
  /** Injected timer for the liveness monitor (SPEC 11.5); defaults to setTimeout. */
  livenessSetTimer?: (cb: () => void, ms: number) => ReturnType<typeof setTimeout>;
  /** Injected fingerprint function for the liveness monitor (SPEC 11.5, v02-b04-fix). */
  livenessFingerprint?: (root: string) => Promise<string>;
  /**
   * SPEC 12.2: when true (--continue mode), runBatch updates the backlog
   * status column as part of the verdict commit. Single-batch mode never sets this.
   */
  updateBacklogStatus?: boolean;
}

export interface RunOutcome {
  final: VerdictValue;
  exitCode: number;
  decision?: ArbiterDecision;
  /** Why the run stopped early, for escalations. */
  escalation?: string;
  /** Evidence collected by R2, available when the full pipeline ran. */
  evidence?: Evidence;
  /** Reviewer gaps from the verdict, available when the verdict parsed. */
  gaps?: readonly string[];
  /** SPEC 16.31 (v046-b48): reviewer test_gaps from the verdict. */
  testGaps?: readonly string[];
  /** SPEC 13.9: set when rule 9 fired due to an environment failure, not worker fault. */
  evidenceUnavailableCause?: string;
  /** SPEC 13.14: worker_stop_reason from run.finished, used by queue interrupt retry. */
  workerStopReason?: string;
  /** SPEC 14.1: audit outcome from reviewer tool check. */
  auditResult?: 'match' | 'mismatch' | 'no_init';
}

/**
 * SPEC 3.6 / 16.41: a tool.denied event emitted by the runner's PreToolUse hook
 * (worker, tester or reviewer) is recorded in the journal for the audit trail.
 * Other events are ignored here.
 */
function recordToolDenied(rec: Recorder, event: unknown): void {
  if (
    typeof event === 'object' &&
    event !== null &&
    (event as Record<string, unknown>).event === 'tool.denied'
  ) {
    const e = event as Record<string, unknown>;
    rec.record('tool.denied', {
      role: typeof e.role === 'string' ? e.role : 'unknown',
      tool: typeof e.tool === 'string' ? e.tool : 'unknown',
      command: typeof e.command === 'string' ? e.command : '',
      pattern: typeof e.pattern === 'string' ? e.pattern : '',
    });
  }
}

class Recorder {
  constructor(
    private readonly journal: Journal,
    private readonly runId: string,
    private readonly batchId: string | undefined,
    private readonly now: () => Date,
  ) {}

  /** SPEC 13.10: extension field names that collide with the event envelope. */
  private static readonly RESERVED_KEYS: ReadonlySet<string> = new Set(['ts', 'run_id', 'event']);

  record(event: EventType, fields: Record<string, Event[string]> = {}): void {
    for (const key of Object.keys(fields)) {
      if (Recorder.RESERVED_KEYS.has(key)) {
        throw new Error(`Recorder.record: extension field '${key}' collides with envelope key`);
      }
    }
    this.journal.append({
      ts: this.now().toISOString(),
      run_id: this.runId,
      ...(this.batchId !== undefined ? { batch_id: this.batchId } : {}),
      event,
      ...fields,
    });
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function findBatch(root: string, batchId: string): Batch {
  const batch = loadBacklog(root).find((b) => b.id === batchId);
  if (batch === undefined) throw new Error(`batch ${batchId} is not in docs/backlog.md`);
  return batch;
}

/** The expect of `cmd` among the commands R2 ran (global [verify] first, then the batch). */
function expectOf(cmd: string, commands: readonly Acceptance[]): Acceptance['expect'] {
  return commands.find((c) => c.cmd === cmd)?.expect ?? 'exit_zero';
}

/** Global [verify] commands, then the batch acceptance (SPEC 3.1). */
function verifyCommands(globalCommands: readonly string[], batch: Batch): Acceptance[] {
  return [
    ...globalCommands.map((cmd): Acceptance => ({ desc: cmd, cmd, expect: 'exit_zero' })),
    ...batch.acceptance,
  ];
}

/**
 * A worktree at head_sha: the committed result, with this batch's envelope
 * directory stripped to task.md only (SPEC 14.18 & 14.20). Dependencies are
 * not part of git, so the main tree's node_modules is linked in when present.
 *
 * SPEC 16.18: task.md is copied from the main workspace (this run's envelope),
 * not from the head_sha tree — on reruns the tree's copy is the previous
 * attempt's version.
 */
async function withHeadWorktree<T>(
  root: string,
  batchId: string,
  headSha: string,
  body: (dir: string) => Promise<T>,
): Promise<T> {
  const holder = mkdtempSync(join(tmpdir(), `collie-${batchId}-`));
  const dir = join(holder, 'tree');
  try {
    await addWorktree(root, dir, headSha);
    const modules = join(root, 'node_modules');
    if (existsSync(modules)) symlinkSync(modules, join(dir, 'node_modules'), 'dir');
    // SPEC 14.18 & 14.20: reviewer's working directory for this batch keeps
    // only task.md; everything else (report.md, verdict.md, …) is removed.
    // Other batches' directories are not touched (iron rule 6, SPEC 4.2).
    const batchDir = join(dir, '.collie', 'batches', batchId);
    if (existsSync(batchDir)) {
      for (const entry of readdirSync(batchDir)) {
        if (entry !== 'task.md') {
          rmSync(join(batchDir, entry), { recursive: true, force: true });
        }
      }
    }
    // SPEC 16.18: replace task.md with this run's envelope from the main
    // workspace so that rerun reviewers see the current attempt's frontmatter.
    const mainTaskPath = join(root, '.collie', 'batches', batchId, 'task.md');
    if (existsSync(mainTaskPath)) {
      mkdirSync(batchDir, { recursive: true });
      copyFileSync(mainTaskPath, join(batchDir, 'task.md'));
    }
    return await body(dir);
  } finally {
    await removeWorktree(root, dir).catch(() => undefined);
    rmSync(holder, { recursive: true, force: true });
  }
}

/** Files an agent left changed in the main working tree (SPEC 16.14, 16.17, 16.32). */
interface MainTreeTouch {
  /** Every path in `git status --porcelain`, in order. */
  files: string[];
  /** Tracked paths (modified or deleted), already restored to HEAD. */
  trackedFiles: string[];
  /** Untracked paths, left in place. */
  untrackedFiles: string[];
}

/**
 * SPEC 16.14 step 4, 16.17, 16.32: checks the main working tree after an agent
 * that must not touch it (tester, reviewer). When dirty, restores tracked files
 * to HEAD, leaves untracked files alone, and reports what was found.
 * Returns undefined when the tree is clean.
 */
async function restoreMainTree(root: string): Promise<MainTreeTouch | undefined> {
  const mainStatus = await status(root);
  if (mainStatus.clean) return undefined;
  const files = mainStatus.entries.map((e) => e.path);
  const trackedFiles = mainStatus.entries.filter((e) => e.code !== '??').map((e) => e.path);
  const untrackedFiles = mainStatus.entries.filter((e) => e.code === '??').map((e) => e.path);
  if (trackedFiles.length > 0) {
    await git(root, ['checkout', 'HEAD', '--', ...trackedFiles]);
  }
  return { files, trackedFiles, untrackedFiles };
}

/** Persists the reviewer's final reply as verdict.md (SPEC 3.5) and parses it. */
function persistVerdict(
  root: string,
  batchId: string,
  finalText: string | undefined,
): { ok: true; value: Verdict } | { ok: false; error: string } {
  if (finalText === undefined || finalText.trim() === '')
    return { ok: false, error: 'reviewer returned no final text' };
  writeFileSync(
    verdictPath(root, batchId),
    finalText.endsWith('\n') ? finalText : `${finalText}\n`,
  );
  try {
    return { ok: true, value: readVerdict(root, batchId) };
  } catch (error) {
    return { ok: false, error: message(error) };
  }
}

/** Appends one raw event line to .collie/runs/<run_id>/<fileName> (SPEC 11.3, 12.1). */
function appendStream(
  root: string,
  runId: string,
  event: unknown,
  fileName = STREAM_FILE_NAME,
): void {
  const dir = join(root, RUNS_RELATIVE_DIR, runId);
  mkdirSync(dir, { recursive: true });
  // Raw dump: JSON.stringify never emits bare newlines, so each line is one event.
  appendFileSync(join(dir, fileName), JSON.stringify(event) + '\n');
}

/**
 * SPEC 11.7 (v02-e-fix2): refines a raw SDK event `type` when it is too broad.
 * If `type` is `assistant` or `user`, look for a `subtype` → `type/subtype`,
 * or for a `tool_use` content block → `tool_use/<name>`.
 */
function refineEventType(obj: Record<string, unknown>): string {
  const raw = typeof obj.type === 'string' ? obj.type : 'unknown';
  if (raw !== 'assistant' && raw !== 'user') return raw;
  // Prefer tool_use name (most specific), then subtype.
  if (Array.isArray(obj.content)) {
    for (const block of obj.content as unknown[]) {
      if (typeof block === 'object' && block !== null) {
        const b = block as Record<string, unknown>;
        if (b.type === 'tool_use' && typeof b.name === 'string') {
          return `tool_use/${b.name}`;
        }
      }
    }
  }
  if (typeof obj.subtype === 'string') return `${raw}/${obj.subtype}`;
  return raw;
}

/**
 * SPEC 11.7 (v02-e-fix2): reads stream.ndjson for a run, extracting the last
 * event's refined type and timestamp.  Used as a fallback when the journal has
 * no `run.finished` (R2 crashed before writing it).
 *
 * Timestamp resolution order (SPEC 11.7):
 *   1. Last line's own `timestamp` field.
 *   2. Nearest earlier line that has `timestamp`.
 *   3. `heartbeatUpdatedAt` (the orphaned heartbeat's `updated_at`).
 * The returned `ts` is never empty (`'unknown'` as the absolute last resort).
 */
function readStreamLastEvent(
  root: string,
  runId: string,
  heartbeatUpdatedAt?: string,
): { type: string; ts: string } | undefined {
  const streamPath = join(root, RUNS_RELATIVE_DIR, runId, STREAM_FILE_NAME);
  let content: string;
  try {
    content = readFileSync(streamPath, 'utf8').trimEnd();
  } catch {
    return undefined;
  }
  if (content === '') return undefined;
  const lines = content.split('\n').filter((l) => l.trim() !== '');
  if (lines.length === 0) return undefined;

  // Parse the last line for type and timestamp.
  let lastObj: Record<string, unknown> | undefined;
  const lastLine = lines.at(-1);
  if (lastLine === undefined) return undefined;
  try {
    const parsed: unknown = JSON.parse(lastLine);
    if (typeof parsed === 'object' && parsed !== null) {
      lastObj = parsed as Record<string, unknown>;
    }
  } catch {
    // Corrupted last line: ignore.
  }
  if (lastObj === undefined) return undefined;

  // SPEC 11.7 (v02-e-fix2): event type refined for assistant/user messages.
  const type = refineEventType(lastObj);

  // SPEC 11.7 (v02-e-fix2): timestamp from this line, backward search, heartbeat fallback.
  let ts = typeof lastObj.timestamp === 'string' ? lastObj.timestamp : '';
  if (ts === '') {
    // Search backward for the nearest line that has a timestamp.
    for (let i = lines.length - 1 - 1; i >= 0; i--) {
      const line = lines[i];
      if (line === undefined) continue;
      try {
        const prev: unknown = JSON.parse(line);
        if (typeof prev === 'object' && prev !== null) {
          const prevTs = (prev as Record<string, unknown>).timestamp;
          if (typeof prevTs === 'string' && prevTs !== '') {
            ts = prevTs;
            break;
          }
        }
      } catch {
        continue;
      }
    }
  }
  // Heartbeat updated_at as final fallback (SPEC 11.7).
  if (ts === '' && typeof heartbeatUpdatedAt === 'string' && heartbeatUpdatedAt !== '') {
    ts = heartbeatUpdatedAt;
  }
  // SPEC 11.7: returned time must never be empty.
  if (ts === '') ts = 'unknown';

  return { type, ts };
}

/**
 * Dirty-workspace rescue (SPEC 11.4): if the working tree is not clean after
 * the worker exits, `git add -A && git commit -m "wip(collie): <batch_id> rescue"`.
 * Returns the rescue sha and file list, or undefined when the tree was clean.
 */
async function rescueDirtyWorkspace(
  root: string,
  batchId: string,
): Promise<{ sha: string; files: string[] } | undefined> {
  const ws = await status(root);
  if (ws.clean) return undefined;
  const files = ws.entries.map((e) => e.path);
  await git(root, ['add', '-A']);
  await git(root, ['commit', '-m', `wip(collie): ${batchId} rescue`]);
  const sha = await revParse(root, 'HEAD');
  return { sha, files };
}

const RULE_ESCALATED = 0;
const RULE_UNPARSEABLE = 1;
// eslint-disable-next-line no-restricted-syntax -- SPEC 4.3 rule number: evidence missing
const RULE_EVIDENCE_MISSING = 9;

/** Synthetic decision for escalation paths that never reach the arbiter (SPEC 11.7). */
function escalationDecision(reason: string): ArbiterDecision {
  return {
    final: 'BLOCK',
    original: null,
    rule: RULE_ESCALATED,
    reason,
    mismatches: [],
    failedAcceptance: [],
    downgraded: false,
  };
}

/** Empty evidence for escalation paths that never reach evidence collection (SPEC 11.7). */
function emptyEvidence(): Evidence {
  return {
    commits_actual: [],
    verify_results: [],
    remote_has_head: false,
    ci_conclusion: 'unknown',
    ci_run_url: '',
    ci_branch_matched: null,
    deps_diff: [],
    spec_diff_lines: 0,
  };
}

/** Real delay: waits `ms` using setTimeout. Production default for ladderDelay. */
function realDelay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * SPEC 11.7 (v03-b04-fix): renders the "上一轮判 FIX" section for the task body.
 * Includes gaps, failed acceptance commands, commit list, and a note to only
 * fix gaps without re-doing existing work.
 */
export function renderFixSection(info: FixInfo): string {
  const lines = ['', '## 上一轮判 FIX', ''];
  // SPEC 13.21 (v04-b16): claim mismatch subsection (unresolvable sha etc).
  if (info.claimMismatches !== undefined && info.claimMismatches.length > 0) {
    lines.push('### 声称不符');
    lines.push('');
    for (const m of info.claimMismatches) {
      lines.push(`- ${m.field}：claimed \`${m.claimed}\`，actual \`${m.actual}\``);
    }
    lines.push('');
    lines.push('sha 一律抄 `git rev-parse` 的输出。');
    lines.push('');
  }
  // SPEC 13.10 (v04-b07): downgrade reason subsection.
  if (info.downgrade !== undefined) {
    lines.push('### 降级原因');
    lines.push('');
    lines.push(`- 规则 ${String(info.downgrade.rule)}：${info.downgrade.reason}`);
    if (info.downgrade.cause !== undefined) {
      lines.push(`- cause：${info.downgrade.cause}`);
    }
    if (info.downgrade.detail !== undefined) {
      lines.push(`- detail：${info.downgrade.detail}`);
    }
    // SPEC 16.13 (v046-b11): when rule 9 fired, append head_sha and CI run url from ci.resolved.
    if (info.ciResolvedHeadSha !== undefined) {
      lines.push(`- head_sha：${info.ciResolvedHeadSha}`);
    }
    if (info.ciResolvedRunUrl !== undefined && info.ciResolvedRunUrl !== '') {
      lines.push(`- CI 运行：${info.ciResolvedRunUrl}`);
    }
    lines.push('');
  }
  if (info.gaps.length > 0) {
    lines.push('### Gaps');
    lines.push('');
    for (const gap of info.gaps) {
      lines.push(`- ${gap}`);
    }
    lines.push('');
  }
  if (info.failedAcceptance.length > 0) {
    lines.push('### 未通过的验收命令');
    lines.push('');
    for (const fa of info.failedAcceptance) {
      lines.push(`- \`${fa.cmd}\` → exit ${String(fa.exit_code)}`);
      // SPEC 16.25: render output_tail as a fenced code block when present.
      // Fence length = max(3, longest leading backtick run in content + 1).
      if (fa.output_tail !== undefined && fa.output_tail !== '') {
        // eslint-disable-next-line no-restricted-syntax -- SPEC 16.25: minimum fence width
        let fenceLen = 3;
        for (const contentLine of fa.output_tail.split('\n')) {
          const m = /^(`+)/.exec(contentLine);
          const backticks = m?.[1];
          if (backticks !== undefined && backticks.length >= fenceLen) {
            fenceLen = backticks.length + 1;
          }
        }
        const fence = '`'.repeat(fenceLen);
        lines.push('');
        lines.push(fence);
        lines.push(fa.output_tail);
        lines.push(fence);
      }
    }
    lines.push('');
  }
  if (info.commits.length > 0) {
    lines.push('### 上一轮代码提交');
    lines.push('');
    for (const sha of info.commits) {
      lines.push(`- \`${sha}\``);
    }
    lines.push('');
  }
  lines.push('这些提交已在审核范围内，只补缺口，不要重做。');
  lines.push('');
  return lines.join('\n');
}

/**
 * SPEC 11.3: guard daemon interval in milliseconds. The daemon polls every
 * GUARD_POLL_MS to check if R2 is still alive; when it's gone, it kills the
 * worker subprocess and exits.
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 11.3: guard daemon poll interval, not a tunable threshold
const GUARD_POLL_MS = 2000;

/**
 * SPEC 11.3: spawns a guard daemon that watches R2's pid and the worker's pid.
 * The daemon is a minimal `node -e` script, detached from R2's process group,
 * so it survives R2 being SIGKILL'd. It polls every 2 seconds; if R2 (r2Pid)
 * disappears, it sends SIGKILL to workerPid and exits.
 * Returns the daemon's pid so it can be written to the heartbeat.
 */
export function spawnGuardDaemon(r2Pid: number, workerPid: number): number {
  const script = [
    `const r2 = ${String(r2Pid)}, w = ${String(workerPid)};`,
    `const iv = setInterval(() => {`,
    `  try { process.kill(r2, 0); } catch {`,
    `    try { process.kill(w, 'SIGKILL'); } catch {}`,
    `    clearInterval(iv);`,
    `    process.exit(0);`,
    `  }`,
    `}, ${String(GUARD_POLL_MS)});`,
  ].join(' ');
  const child = spawn(process.execPath, ['-e', script], {
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
  const pid = child.pid;
  if (pid === undefined) throw new Error('guard daemon did not start (no pid)');
  return pid;
}

/**
 * SPEC 11.3: kills the guard daemon cleanly when no longer needed.
 */
function killGuard(guardPid: number | undefined): void {
  if (guardPid === undefined) return;
  try {
    process.kill(guardPid, 'SIGTERM');
  } catch {
    // Already dead — expected.
  }
}

/**
 * SPEC 11.3: R2 registers exit/signal handlers to send SIGTERM to the worker
 * process group (-pid) when R2 is exiting normally or via SIGTERM/SIGINT.
 * Returns a cleanup function that removes the handlers.
 */
function registerWorkerKillHandlers(getWorkerPid: () => number | undefined): () => void {
  const killWorkerGroup = (): void => {
    const pid = getWorkerPid();
    if (pid === undefined) return;
    try {
      // Negative pid sends to the process group (detached: true gives the
      // worker its own group).
      process.kill(-pid, 'SIGTERM');
    } catch {
      // Process (group) already dead — expected.
    }
  };

  const onExit = (): void => {
    killWorkerGroup();
  };
  const onSignal = (): void => {
    killWorkerGroup();
  };

  process.on('exit', onExit);
  process.on('SIGTERM', onSignal);
  process.on('SIGINT', onSignal);

  return () => {
    process.removeListener('exit', onExit);
    process.removeListener('SIGTERM', onSignal);
    process.removeListener('SIGINT', onSignal);
  };
}

// ---------------------------------------------------------------------------
// Batch history analysis (SPEC 11.7): reads all previous runs of a batch to
// determine attempt, base_sha, interrupt context, and resume eligibility.
// ---------------------------------------------------------------------------

/**
 * Whether a run ended as an "interrupt" per SPEC 11.7: non-PASS verdict AND one
 * of the abnormal end conditions (stalled / idling / wallclock / orphaned /
 * turns_exhausted / non-zero exit).
 * FIX is NOT an interrupt (v03-b04-fix): attempt increments but interrupted_at
 * stays null and the task gets a "上一轮判 FIX" section instead.
 */
function classifyRun(events: readonly Event[]): 'pass' | 'fix' | 'interrupted' {
  const finished = events.findLast((e) => e.event === 'run.finished');
  if (finished === undefined) return 'interrupted'; // no run.finished means crashed hard
  // SPEC 11.7: PASS runs never count as interrupted.
  if (finished.verdict === 'PASS') return 'pass';
  // SPEC 11.7 (v03-b04-fix): FIX runs are not interrupted.
  if (finished.verdict === 'FIX') return 'fix';
  // Any other non-PASS termination is an interrupt for task.md injection purposes.
  return 'interrupted';
}

/**
 * SPEC 11.7 (v03-b04-fix): context from the previous FIX verdict, used to
 * generate the "上一轮判 FIX" section in the next task.md.
 */
export interface FixInfo {
  /** Verbatim gaps from the previous verdict. */
  gaps: readonly string[];
  /** Acceptance commands that failed, with exit codes and optional output tail (SPEC 16.23). */
  failedAcceptance: readonly { cmd: string; exit_code: number; output_tail?: string }[];
  /** Code commits from the previous run's evidence (R2 commits excluded, SPEC 13.10). */
  commits: readonly string[];
  /** SPEC 13.10 (v04-b07): downgrade rule, reason, and optional cause/detail. */
  downgrade?: {
    rule: number;
    reason: string;
    cause?: string;
    detail?: string;
  };
  /** SPEC 13.21 (v04-b16): claim mismatches from the previous run (unresolvable sha etc). */
  claimMismatches?: readonly { field: string; claimed: string; actual: string }[];
  /** SPEC 16.13 (v046-b11): head_sha from the last ci.resolved, present when rule 9 fired. */
  ciResolvedHeadSha?: string;
  /** SPEC 16.13 (v046-b11): run_url from the last ci.resolved, present when rule 9 fired and non-empty. */
  ciResolvedRunUrl?: string;
}

export interface BatchHistory {
  /** Attempt number for the next run. */
  attempt: number;
  /** The first run's base_sha (SPEC 4.3: subsequent attempts reuse it). */
  baseSha: string | undefined;
  /** SPEC 11.7: interrupted_at string for the task envelope. */
  interruptedAt: string | undefined;
  /** SPEC 11.7: rescue commit sha from the last run. */
  rescueSha: string | undefined;
  /** Last run's sessionId for resume, if available. */
  lastSessionId: string | undefined;
  /** Number of times resume has been used for this batch. */
  resumeCount: number;
  /**
   * SPEC 11.7 (v03-b03-fix): true when the last interrupted run exited cleanly
   * (worker.finished present, no worker.rescued). When true and the remote
   * contains the last non-R2 commit, the session should NOT be resumed.
   */
  lastRunClean: boolean;
  /**
   * SPEC 11.7 (v03-b04-fix): context from the previous FIX verdict.
   * Present when the last run ended with FIX. Used to render the
   * "上一轮判 FIX" section in the task body.
   */
  fixInfo?: FixInfo;
  /**
   * SPEC 13.17: conclusion text when the last run was BLOCK but not due to a
   * signal-ladder stop. Used by renderInterruptSection to show "上一轮结论：".
   */
  blockConclusion?: string;
}

/** All journal events of every run that touched `batchId`, oldest run first.
 * SPEC 13.10: only journals that contain a `run.started` event count as batch
 * runs.  Queue journals (`q-` prefix) may hold batch-scoped events like
 * `queue.batch_started` but are not batch runs themselves.
 */
function allBatchEvents(root: string): Map<string, Event[]> {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return new Map();
  const journal = createJournal(root);
  const runs = new Map<string, Event[]>();
  for (const runId of readdirSync(runsDir).sort()) {
    if (
      !RunIdSchema.safeParse(runId).success ||
      !existsSync(join(runsDir, runId, EVENTS_FILE_NAME))
    )
      continue;
    // SPEC 13.10: queue journals (q- prefix) are not batch runs.
    if (runId.startsWith('q-')) continue;
    const events = journal.replay(runId);
    // SPEC 13.10: only journals with run.started are batch runs.
    if (!events.some((e) => e.event === 'run.started')) {
      // Legacy: pre-13.10 orphan journals may lack run.started but still have
      // batch.selected. Include them to preserve backward compatibility with
      // existing orphan-rescue tests and real journals.
      if (!events.some((e) => e.event === 'batch.selected')) continue;
    }
    runs.set(runId, events);
  }
  return runs;
}

/**
 * Analyzes the journal to determine the state of a batch across previous runs
 * (SPEC 11.7). Returns the context needed for the next task envelope.
 */
export async function batchHistory(
  root: string,
  batchId: string,
  excludeRunId?: string,
): Promise<BatchHistory> {
  const allRuns = allBatchEvents(root);
  let attempt = 1;
  let baseSha: string | undefined;
  let interruptedAt: string | undefined;
  let rescueSha: string | undefined;
  let lastSessionId: string | undefined;
  let resumeCount = 0;
  let lastRunClean = false;
  let fixInfo: FixInfo | undefined;
  let blockConclusion: string | undefined;

  // SPEC 11.7 (v02-e-fix2): the excluded run (the current run) may contain
  // run.orphaned events with heartbeat updated_at timestamps, and worker.rescued
  // events from the orphan rescue path.  Collect both before the main loop.
  const excludedEvents = excludeRunId !== undefined ? (allRuns.get(excludeRunId) ?? []) : [];
  // Map from orphaned run id → heartbeat updated_at (for readStreamLastEvent fallback).
  const orphanHeartbeatTs = new Map<string, string>();
  for (const e of excludedEvents) {
    if (
      e.event === 'run.orphaned' &&
      typeof e.orphaned_run_id === 'string' &&
      typeof e.updated_at === 'string'
    ) {
      orphanHeartbeatTs.set(e.orphaned_run_id, e.updated_at);
    }
  }
  // SPEC 11.7 (v02-e-fix2): rescue_sha from the current run's orphan rescue path.
  // The rescue happens after run.orphaned and before batchHistory() is called,
  // but excludeRunId filters it out of the main loop — check it separately.
  const currentRunRescued = excludedEvents.findLast(
    (e) => e.event === 'worker.rescued' && e.batch_id === batchId,
  );
  const currentRunRescueSha =
    currentRunRescued !== undefined && typeof currentRunRescued.sha === 'string'
      ? currentRunRescued.sha
      : undefined;

  for (const [runId, events] of allRuns) {
    if (runId === excludeRunId) continue;
    const batchEvents = events.filter((e) => e.batch_id === batchId);
    if (batchEvents.length === 0) continue;

    // Extract first run's base_sha from batch.selected event.
    const selected = batchEvents.find((e) => e.event === 'batch.selected');
    if (selected !== undefined && baseSha === undefined && typeof selected.base_sha === 'string') {
      baseSha = selected.base_sha;
    }

    // Count resume usage from worker.resumed events with a session_id.
    const resumed = batchEvents.find((e) => e.event === 'worker.resumed');
    if (resumed !== undefined && typeof resumed.session_id === 'string') {
      resumeCount++;
    }

    // SPEC 11.7 (v03-b04-fix): three-way classification: pass / fix / interrupted.
    const classification = classifyRun(batchEvents);

    if (classification === 'pass') {
      // PASS run: reset interrupt context, attempt does not increment.
      interruptedAt = undefined;
      rescueSha = undefined;
      lastSessionId = undefined;
      lastRunClean = false;
      fixInfo = undefined;
      blockConclusion = undefined;
    } else if (classification === 'fix') {
      // SPEC 11.7 (v03-b04-fix): FIX is not an interrupt. Attempt increments but
      // interrupted_at stays null. Collect FIX-specific context for the task body.
      attempt++;
      interruptedAt = undefined;
      rescueSha = undefined;
      lastSessionId = undefined;
      lastRunClean = false;
      blockConclusion = undefined;

      // Collect FIX info: gaps + failed acceptance + commits from verdict and journal.
      let gaps: readonly string[] = [];
      let commits: readonly string[] = [];
      // SPEC 13.21 (v04-b16): when there is no reviewer.verdict event (e.g. unresolvable sha),
      // don't read verdict.md (it may be from an earlier run). Gaps stay empty.
      const hasReviewerVerdict = batchEvents.some((e) => e.event === 'reviewer.verdict');
      if (hasReviewerVerdict) {
        try {
          const verdict = readVerdict(root, batchId);
          gaps = [...verdict.gaps];
          commits = [...verdict.evidence.commits_actual];
        } catch {
          // verdict.md not readable: use empty
        }
      }

      // SPEC 13.21: when no reviewer ran, get commit list from base_sha..HEAD (worker code commits).
      if (!hasReviewerVerdict && baseSha !== undefined) {
        try {
          const allCommits = await log(root, baseSha, await revParse(root, 'HEAD'));
          commits = allCommits.filter((c) => !isR2Commit(c.subject)).map((c) => c.sha);
        } catch {
          // Best effort: if git log fails, keep commits empty.
        }
      }
      const failedAcceptance = batchEvents
        .filter((e) => e.event === 'acceptance.failed')
        .map((e) => ({
          cmd: typeof e.cmd === 'string' ? e.cmd : '',
          exit_code: typeof e.exit_code === 'number' ? e.exit_code : -1,
          // SPEC 16.23: extract output_tail from the journal event when present.
          ...(typeof e.output_tail === 'string' ? { output_tail: e.output_tail } : {}),
        }));

      // SPEC 13.10 (v04-b07): collect downgrade info from journal.
      const downgradedEvt = batchEvents.findLast((e) => e.event === 'verdict.downgraded');
      let downgrade: FixInfo['downgrade'];
      if (downgradedEvt !== undefined) {
        downgrade = {
          rule: typeof downgradedEvt.rule === 'number' ? downgradedEvt.rule : 0,
          reason: typeof downgradedEvt.reason === 'string' ? downgradedEvt.reason : '',
          ...(typeof downgradedEvt.cause === 'string' ? { cause: downgradedEvt.cause } : {}),
          ...(typeof downgradedEvt.detail === 'string' ? { detail: downgradedEvt.detail } : {}),
        };
      }

      // SPEC 13.21 (v04-b16): collect claim.mismatch events for the FIX section.
      // SPEC 16.30: non-string claimed/actual rendered as compact JSON (JSON.stringify).
      const claimMismatches = batchEvents
        .filter((e) => e.event === 'claim.mismatch')
        .map((e) => ({
          field: typeof e.field === 'string' ? e.field : '',
          claimed: typeof e.claimed === 'string' ? e.claimed : JSON.stringify(e.claimed),
          actual: typeof e.actual === 'string' ? e.actual : JSON.stringify(e.actual),
        }));

      // SPEC 16.13 (v046-b11): when rule 9 fired, extract head_sha and run_url from last ci.resolved.
      let ciResolvedHeadSha: string | undefined;
      let ciResolvedRunUrl: string | undefined;
      if (downgrade?.rule === RULE_EVIDENCE_MISSING) {
        const lastCiResolved = batchEvents.findLast((e) => e.event === 'ci.resolved');
        if (lastCiResolved !== undefined) {
          if (typeof lastCiResolved.head_sha === 'string') {
            ciResolvedHeadSha = lastCiResolved.head_sha;
          }
          if (typeof lastCiResolved.run_url === 'string') {
            ciResolvedRunUrl = lastCiResolved.run_url;
          }
        }
      }

      fixInfo = {
        gaps,
        failedAcceptance,
        commits,
        downgrade,
        ...(claimMismatches.length > 0 ? { claimMismatches } : {}),
        ...(ciResolvedHeadSha !== undefined ? { ciResolvedHeadSha } : {}),
        ...(ciResolvedRunUrl !== undefined ? { ciResolvedRunUrl } : {}),
      };
    } else {
      // Interrupted: BLOCK / crashed / orphaned.
      attempt++;
      fixInfo = undefined;

      // Build interrupted_at from the last run's info.
      const finished = batchEvents.findLast((e) => e.event === 'run.finished');
      const workerFinished = batchEvents.findLast((e) => e.event === 'worker.finished');

      // SPEC 11.7 (v03-b03-fix): end reason priority:
      // worker.signaled.reason → worker_stop_reason → result → orphaned → unknown.
      // When the signal ladder fired, its reason (wallclock / stalled / idling) is
      // the true cause; the SDK's stop_reason is a side effect of the interrupt.
      const signaled = batchEvents.findLast((e) => e.event === 'worker.signaled');
      const signaledReason = typeof signaled?.reason === 'string' ? signaled.reason : undefined;

      const stopReason =
        signaledReason ??
        (typeof finished?.worker_stop_reason === 'string'
          ? finished.worker_stop_reason
          : typeof finished?.result === 'string'
            ? finished.result
            : finished === undefined
              ? 'orphaned'
              : 'unknown');

      // SPEC 13.17: detect BLOCK not due to signal ladder. Override stopReason
      // and build the conclusion text for the task body.
      const SIGNAL_LADDER_REASONS: ReadonlySet<string> = new Set([
        'idling',
        'stalled',
        'wallclock',
      ]);
      const finishedWSR =
        typeof finished?.worker_stop_reason === 'string' ? finished.worker_stop_reason : undefined;
      const isSignalLadderStop =
        finishedWSR !== undefined && SIGNAL_LADDER_REASONS.has(finishedWSR);
      let effectiveStopReason = stopReason;

      if (finished?.verdict === 'BLOCK' && !isSignalLadderStop) {
        const escalatedEvt = batchEvents.findLast((e) => e.event === 'escalated');
        effectiveStopReason = escalatedEvt !== undefined ? 'escalated' : 'blocked';

        // eslint-disable-next-line no-restricted-syntax -- SPEC 13.17: conclusion truncation bound
        const CONCLUSION_MAX = 500;
        if (escalatedEvt !== undefined && typeof escalatedEvt.reason === 'string') {
          blockConclusion = truncate(escalatedEvt.reason, CONCLUSION_MAX);
        } else {
          const ruleNum = typeof finished.rule === 'number' ? finished.rule : 0;
          const reason = typeof finished.reason === 'string' ? finished.reason : '';
          blockConclusion = truncate(`规则 ${String(ruleNum)}：${reason}`, CONCLUSION_MAX);
        }
      } else {
        blockConclusion = undefined;
      }

      // SPEC 11.7 (v02-e-fix): when journal has no run.finished, fall back to
      // stream.ndjson for the last event (worker events streamed in real-time).
      // v02-e-fix2: readStreamLastEvent now refines event type and resolves
      // timestamp via backward search + heartbeat fallback.
      let lastType: string;
      let lastTs: string;
      if (finished === undefined) {
        const heartbeatTs = orphanHeartbeatTs.get(runId);
        const streamEvent = readStreamLastEvent(root, runId, heartbeatTs);
        if (streamEvent !== undefined) {
          lastType = streamEvent.type;
          lastTs = streamEvent.ts;
        } else {
          const journalLast = batchEvents.at(-1);
          lastType = journalLast?.event ?? 'unknown';
          lastTs = journalLast?.ts ?? '';
        }
      } else {
        const journalLast = batchEvents.at(-1);
        lastType = journalLast?.event ?? 'unknown';
        lastTs = journalLast?.ts ?? '';
      }
      interruptedAt = `${runId} ${effectiveStopReason} ${lastType}@${lastTs}`;

      // Session ID from worker.finished for resume eligibility.
      lastSessionId =
        typeof workerFinished?.session_id === 'string' ? workerFinished.session_id : undefined;

      // Rescue sha from worker.rescued event in this run's journal.
      const rescued = batchEvents.findLast((e) => e.event === 'worker.rescued');
      rescueSha = typeof rescued?.sha === 'string' ? rescued.sha : undefined;

      // SPEC 11.7 (v03-b03-fix): when the worker finished normally (worker.finished
      // exists) and workspace was clean (no worker.rescued), the code is already
      // complete. Resuming the session is wasteful — set lastRunClean so runBatch
      // can skip resume after confirming the commits are on the remote.
      lastRunClean = workerFinished !== undefined && rescued === undefined;
    }
  }

  // SPEC 11.7 (v02-e-fix2): overlay the current run's orphan rescue sha.
  // In the orphan path the rescue is recorded in the CURRENT run's journal
  // (after run.orphaned), not the previous run's.  Take the last one overall.
  if (currentRunRescueSha !== undefined) {
    rescueSha = currentRunRescueSha;
  }

  return {
    attempt,
    baseSha,
    interruptedAt,
    rescueSha,
    lastSessionId,
    resumeCount,
    lastRunClean,
    fixInfo,
    blockConclusion,
  };
}

/**
 * Expands `ci.token_file` from config into an absolute path.
 * `~` expands to the user's home; relative paths are resolved from `root`.
 */
export function expandTokenPath(raw: string, root: string): string {
  if (raw.startsWith('~')) return join(homedir(), raw.slice(1));
  return isAbsolute(raw) ? raw : join(root, raw);
}

/**
 * SPEC 13.9: reads ci.token_file with strict validation. When configured but
 * unreadable/empty, throws an Error whose message contains `ci.token_file`,
 * the expanded path and the reason. Used by startup checks (`collie run`,
 * `collie smoke`) to fail before issuing a task or spending model credits.
 */
export function readCiTokenChecked(
  config: { ci: { token_file?: string } },
  root: string,
): string | undefined {
  if (config.ci.token_file === undefined) return undefined;
  const raw = config.ci.token_file;
  const tokenPath = expandTokenPath(raw, root);
  let content: string;
  try {
    content = readFileSync(tokenPath, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`ci.token_file ${tokenPath}: ${reason}`, { cause: error });
  }
  if (content.trim() === '') {
    throw new Error(`ci.token_file ${tokenPath}: file is empty`);
  }
  return content.trim();
}

/**
 * Reads the CI token from `config.ci.token_file` (SPEC 3.1).
 * Returns undefined when the file is not configured, missing, or empty.
 */
function readCiToken(config: { ci: { token_file?: string } }, root: string): string | undefined {
  try {
    return readCiTokenChecked(config, root);
  } catch {
    return undefined;
  }
}

/**
 * SPEC 12.1: scans all journal events across all runs and returns the sha from
 * the most recent `verdict.pushed` event. Returns undefined when no such event
 * exists (first run, or all previous pushes failed).
 */
function findLastVerdictPushedSha(root: string): string | undefined {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return undefined;
  const journal = createJournal(root);
  let lastSha: string | undefined;
  for (const dir of readdirSync(runsDir).sort()) {
    if (!RunIdSchema.safeParse(dir).success || !existsSync(join(runsDir, dir, EVENTS_FILE_NAME)))
      continue;
    for (const event of journal.replay(dir)) {
      if (event.event === 'verdict.pushed' && typeof event.sha === 'string') {
        lastSha = event.sha;
      }
    }
  }
  return lastSha;
}

/**
 * SPEC 12.1 (v03-b01-fix): scans all journal events and returns the sha from
 * the most recent `verdict.push_failed` event that has not been subsequently
 * resolved by a `verdict.pushed` with the same sha. Returns undefined when
 * there is no unresolved push failure.
 */
function findLastVerdictPushFailedSha(root: string): string | undefined {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return undefined;
  const journal = createJournal(root);
  let failedSha: string | undefined;
  for (const dir of readdirSync(runsDir).sort()) {
    if (!RunIdSchema.safeParse(dir).success || !existsSync(join(runsDir, dir, EVENTS_FILE_NAME)))
      continue;
    for (const event of journal.replay(dir)) {
      if (event.event === 'verdict.push_failed' && typeof event.sha === 'string') {
        failedSha = event.sha;
      }
      // A successful push resolves the failure: no catch-up needed.
      if (
        event.event === 'verdict.pushed' &&
        typeof event.sha === 'string' &&
        event.sha === failedSha
      ) {
        failedSha = undefined;
      }
    }
  }
  return failedSha;
}

/**
 * SPEC 16.14: R2 commits and records an `r2.commit` event in one step.
 * Every R2 commit except rescue (wip(collie):) goes through this function.
 * Rescue commits are not R2's own product — they package the worker's leftovers.
 */
async function r2Commit(
  root: string,
  subject: string,
  paths: readonly string[],
  rec: Recorder,
): Promise<string> {
  const sha = await commit(root, subject, paths);
  rec.record('r2.commit', { sha, subject });
  return sha;
}

/**
 * SPEC 16.14: collects all shas that R2 itself produced, from every journal
 * on this machine. Used by collectEvidence to skip R2 commits in the
 * protected-path diff (instead of matching by commit-message prefix).
 *
 * Sources:
 * - `r2.commit` → sha
 * - `batch.task_written` → commit  (backward compat with older journals)
 * - `verdict.pushed` → sha
 * - `verdict.push_failed` → sha
 */
function collectR2Shas(root: string): Set<string> {
  const shas = new Set<string>();
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return shas;
  const journal = createJournal(root);
  for (const dir of readdirSync(runsDir).sort()) {
    if (!RunIdSchema.safeParse(dir).success || !existsSync(join(runsDir, dir, EVENTS_FILE_NAME)))
      continue;
    for (const event of journal.replay(dir)) {
      if (event.event === 'r2.commit' && typeof event.sha === 'string') {
        shas.add(event.sha);
      }
      if (event.event === 'batch.task_written' && typeof event.commit === 'string') {
        shas.add(event.commit);
      }
      if (event.event === 'verdict.pushed' && typeof event.sha === 'string') {
        shas.add(event.sha);
      }
      if (event.event === 'verdict.push_failed' && typeof event.sha === 'string') {
        shas.add(event.sha);
      }
    }
  }
  return shas;
}

/** Runs one batch end to end. Never throws for agent misbehaviour; only for Collie's own failures. */
export async function runBatch(ctx: RunContext): Promise<RunOutcome> {
  const { root, batchId, runId } = ctx;
  const config = loadConfig(root);
  const batch = findBatch(root, batchId);
  const journal = createJournal(root);
  const rec = new Recorder(journal, runId, batchId, ctx.now);

  // SPEC 16.14 step 1: batches with scenarios require [agent.tester].
  // Check before heartbeat — on failure, exit code 1 without writing heartbeat,
  // envelope, or changing batch status.
  const hasScenarios = (batch.scenarios ?? []).length > 0;
  if (hasScenarios && config.agent.tester === undefined) {
    ctx.err?.(
      `[agent.tester] is required to run batch ${batchId} (has scenarios) but is missing from config\n`,
    );
    return { final: 'BLOCK', exitCode: EXIT_CODES.ERROR };
  }

  // SPEC 12.1 (v03-b01-fix): catch-up push for a failed verdict commit.
  // Must run BEFORE orphan detection (11.3) and rescue (11.4) so that a rescue
  // commit is never accidentally pushed to remote.
  const pushFailedSha = findLastVerdictPushFailedSha(root);
  if (pushFailedSha !== undefined) {
    try {
      const headSha = await revParse(root, 'HEAD');
      if (headSha !== pushFailedSha) {
        // HEAD moved (rescue commit, worker commit, etc.) — not the verdict.
        rec.record('verdict.push_skipped', { head: headSha, reason: 'head_is_not_verdict' });
      } else {
        // HEAD is the verdict commit; check remote before pushing.
        let onRemote = false;
        try {
          onRemote = await remoteContains(root, ctx.remote, config.ci.expected_branch, headSha);
        } catch {
          // Remote unreachable: assume not on remote and attempt push.
        }
        if (onRemote) {
          rec.record('verdict.push_skipped', { head: headSha, reason: 'already_on_remote' });
        } else {
          // verdict.push_failed sha matches HEAD and is not on remote: push it.
          try {
            await push(
              root,
              ctx.remote,
              config.ci.expected_branch,
              config.limits.push_timeout_secs * MS_PER_SECOND,
            );
            rec.record('verdict.pushed', {
              sha: headSha,
              remote: ctx.remote,
              branch: config.ci.expected_branch,
            });
          } catch (pushError) {
            rec.record('verdict.push_failed', {
              sha: headSha,
              error: message(pushError),
            });
          }
        }
      }
    } catch {
      // Best effort: if any git command fails during catch-up, continue.
    }
  }
  // No verdict.push_failed → no push, no event (SPEC 12.1).

  // SPEC 11.3: orphan detection — if a heartbeat file exists and the pid is dead,
  // the previous run was killed. If the pid is alive, refuse to start (铁律 7).
  const hb = checkHeartbeat(root);
  if (hb.status === 'alive') {
    throw new Error(
      `another Collie instance is running (pid ${String(hb.data.pid)}, run ${hb.data.run_id}); refusing to start`,
    );
  }
  if (hb.status === 'orphan') {
    rec.record('run.orphaned', {
      orphaned_run_id: hb.data.run_id,
      orphaned_batch_id: hb.data.batch_id,
      updated_at: hb.data.updated_at,
    });
    // Execute rescue for the orphaned run's dirty workspace (SPEC 11.4).
    const rescue = await rescueDirtyWorkspace(root, hb.data.batch_id);
    if (rescue !== undefined) {
      rec.record('worker.rescued', { sha: rescue.sha, files: rescue.files });
    }
    removeHeartbeat(root);
  }

  rec.record('run.started');

  // SPEC 11.3: heartbeat covers the entire run (worker → reviewer → ci → arbiter),
  // written at run.started, removed after run.finished.
  writeHeartbeat(root, {
    run_id: runId,
    batch_id: batchId,
    pid: process.pid,
    phase: 'worker',
    started_at: ctx.now().toISOString(),
    updated_at: ctx.now().toISOString(),
  });

  // SPEC 12.1: check CI of the most recent verdict.pushed commit at startup.
  // SPEC 13.18: when startup gets pending/no_runs, save sha for recheck after evidence.
  let verdictCiRecheckSha: string | undefined;
  const lastVerdictSha = findLastVerdictPushedSha(root);
  if (lastVerdictSha !== undefined) {
    try {
      const ciToken = readCiToken(config, root);
      const ciResult = await queryCi(
        {
          repo: config.project.repo,
          sha: lastVerdictSha,
          expectedBranch: config.ci.expected_branch,
          ...(ciToken !== undefined ? { token: ciToken } : {}),
        },
        ctx.fetch,
      );
      if (ciResult.state === 'completed' && ciResult.conclusion !== null) {
        if (ciResult.conclusion === 'failure' || ciResult.conclusion === 'cancelled') {
          const runUrl = ciResult.runUrl ?? '';
          ctx.err?.(
            `warning: previous verdict commit ${lastVerdictSha} CI ${ciResult.conclusion} (${runUrl})\n`,
          );
          rec.record('ci.verdict_commit', {
            sha: lastVerdictSha,
            conclusion: ciResult.conclusion,
            run_url: runUrl,
            when: 'startup',
          });
        } else if (ciResult.conclusion === 'success') {
          rec.record('ci.verdict_commit', {
            sha: lastVerdictSha,
            conclusion: 'success',
            run_url: ciResult.runUrl ?? '',
            when: 'startup',
          });
        }
        // Other completed conclusions: not specified, skip.
      } else if (
        ciResult.state === 'pending' ||
        (ciResult.state === 'none' && ciResult.runs.length === 0)
      ) {
        // SPEC 13.18: pending or no_runs → remember for recheck after evidence.
        verdictCiRecheckSha = lastVerdictSha;
      }
      // rate_limited: don't record, don't warn, don't recheck (SPEC 12.1).
    } catch (err: unknown) {
      // Best effort: CI check failure doesn't block startup.
      // SPEC 16.13 (v046-b11): record ci.verdict_commit_error so journal has a trace.
      // eslint-disable-next-line no-restricted-syntax -- SPEC 16.13: error truncation bound
      const ERROR_MAX = 500;
      rec.record('ci.verdict_commit_error', {
        sha: lastVerdictSha,
        when: 'startup',
        error: String(err instanceof Error ? err.message : err).slice(0, ERROR_MAX),
      });
    }
  }

  // Track the worker's exit info for run.finished and progress (SPEC 11.7).
  let workerExitCode: number | undefined;
  let workerStopReason: string | undefined;

  // eslint-disable-next-line no-restricted-syntax -- SPEC 13.1: reason truncation bound
  const REASON_MAX = 500;
  const finish = (final: VerdictValue, extra: Partial<RunOutcome> = {}): RunOutcome => {
    rec.record('run.finished', {
      verdict: final,
      exit_code: EXIT_CODES[final],
      // SPEC 11.7: run.finished always carries the worker's exit info.
      ...(workerExitCode !== undefined ? { worker_exit_code: workerExitCode } : {}),
      ...(workerStopReason !== undefined ? { worker_stop_reason: workerStopReason } : {}),
      // SPEC 13.1 (v0.4) / 13.23: rule only when 1–10; sha-unresolvable FIX has no rule.
      /* eslint-disable no-restricted-syntax, @typescript-eslint/no-magic-numbers -- SPEC 4.3 rule range */
      ...(extra.decision?.rule !== undefined &&
      extra.decision.rule >= 1 &&
      extra.decision.rule <= 10
        ? { rule: extra.decision.rule }
        : {}),
      /* eslint-enable no-restricted-syntax, @typescript-eslint/no-magic-numbers */
      ...(extra.decision?.reason !== undefined
        ? { reason: truncate(extra.decision.reason, REASON_MAX) }
        : {}),
    });
    // SPEC 11.3: heartbeat removed only after run.finished is written.
    removeHeartbeat(root);
    return {
      final,
      exitCode: EXIT_CODES[final],
      // SPEC 13.14: propagate worker_stop_reason to the queue for interrupt retry.
      ...(workerStopReason !== undefined ? { workerStopReason } : {}),
      ...extra,
    };
  };
  /**
   * SPEC 16.25: shared helper for the three escalation paths (no report,
   * tester not ready, worker disputes acceptance). Records the escalated
   * event, collects evidence, writes progress, updates backlog status,
   * commits, pushes, and returns BLOCK.
   */
  const escalateAndCommit = async (opts: {
    /** The bare reason string for the escalated event and finish(). */
    reason: string;
    /** Additional fields for the 'escalated' journal event (beyond reason). */
    escalatedExtra?: Record<string, Event[string]>;
    /** Text prepended to the reason for the progress description. */
    progressPrefix: string;
    /** Additional files to commit alongside progress (e.g. tester.md). */
    extraCommitFiles?: readonly string[];
    /** Base sha for evidence collection; undefined → empty evidence. */
    evidenceBaseSha?: string;
  }): Promise<RunOutcome> => {
    rec.record('escalated', { reason: opts.reason, ...opts.escalatedExtra });
    const escalationDesc = `${opts.progressPrefix}${opts.reason}`;
    const decision = escalationDecision(escalationDesc);

    // SPEC 4.3: the escalation path still uses git to check base_sha..HEAD for
    // actual commits and push status, so progress records reflect reality.
    let evidence = emptyEvidence();
    if (opts.evidenceBaseSha !== undefined) {
      try {
        const commits = await log(root, opts.evidenceBaseSha, 'HEAD');
        let remoteHasHead = false;
        try {
          remoteHasHead = await remoteContains(
            root,
            ctx.remote,
            config.ci.expected_branch,
            await revParse(root, 'HEAD'),
          );
        } catch {
          // Best effort
        }
        evidence = {
          ...evidence,
          commits_actual: commits.map((c) => c.sha),
          remote_has_head: remoteHasHead,
        };
      } catch {
        // Best effort: if git commands fail, fall back to empty evidence.
      }
    }

    const progressPath = writeProgress(root, {
      batchId,
      runId,
      at: ctx.now().toISOString(),
      decision,
      evidence,
      workerExitCode,
      workerStopReason,
    });
    const commitFiles: string[] = [relative(root, progressPath), ...(opts.extraCommitFiles ?? [])];
    // SPEC 12.2: --continue mode updates the backlog status column in this commit.
    if (ctx.updateBacklogStatus === true) {
      const backlogFile = join(root, BACKLOG_RELATIVE_PATH);
      try {
        const backlogText = readFileSync(backlogFile, 'utf8');
        const result = setBatchStatus(backlogText, batchId, 'blocked');
        if (result.changed) {
          writeFileSync(backlogFile, result.text);
          commitFiles.push(BACKLOG_RELATIVE_PATH);
          rec.record('batch.status', { batch_id: batchId, from: result.from ?? '', to: 'blocked' });
        } else {
          rec.record('batch.status', { batch_id: batchId, to: 'unchanged' });
        }
      } catch {
        rec.record('batch.status', { batch_id: batchId, to: 'unchanged' });
      }
    }
    await r2Commit(root, `progress: ${batchId} ${decision.final}`, commitFiles, rec);

    // SPEC 12.1: push the verdict commit to remote (escalation path).
    try {
      await push(
        root,
        ctx.remote,
        config.ci.expected_branch,
        config.limits.push_timeout_secs * MS_PER_SECOND,
      );
      const pushSha = await revParse(root, 'HEAD');
      rec.record('verdict.pushed', {
        sha: pushSha,
        remote: ctx.remote,
        branch: config.ci.expected_branch,
      });
    } catch (pushError) {
      rec.record('verdict.push_failed', {
        sha: await revParse(root, 'HEAD').catch(() => 'unknown'),
        error: message(pushError),
      });
    }

    return finish('BLOCK', { escalation: opts.reason, decision });
  };
  // SPEC 4.3: "上报：无 report" — escalation without the word "规则 0".
  const escalate = async (reason: string, evidenceBaseSha?: string): Promise<RunOutcome> =>
    escalateAndCommit({
      reason,
      progressPrefix: '上报：无 report — ',
      evidenceBaseSha,
    });

  // SPEC 11.3: unhandledRejection handler — catches fire-and-forget promises
  // (e.g. void runLadder()) that reject after stop() throws. The error is stored
  // and handled by the outermost catch below.
  let unhandledError: Error | undefined;
  const onUnhandledRejection = (reason: unknown): void => {
    unhandledError ??=
      reason instanceof Error ? reason : new Error(`unhandled rejection: ${String(reason)}`);
  };
  process.on('unhandledRejection', onUnhandledRejection);

  // SPEC 11.3: outermost try — any unexpected exception after the heartbeat is
  // written triggers the error fallback (run.finished → rescue → progress → heartbeat delete).
  try {
    // SPEC 11.7: analyze previous runs to determine attempt, base_sha, and interrupt context.
    const history = await batchHistory(root, batchId, runId);

    // E2: issue the envelope. SPEC 4.3: subsequent attempts reuse the first attempt's base_sha.
    const baseSha = history.baseSha ?? (await revParse(root, 'HEAD'));
    rec.record('batch.selected', { base_sha: baseSha });

    // SPEC 11.7: determine resume eligibility.
    const resumeMax = config.limits.resume_max;
    let resumeSessionId =
      history.lastSessionId !== undefined && history.resumeCount < resumeMax
        ? history.lastSessionId
        : undefined;

    // SPEC 11.7 (v03-b03-fix): skip resume when the last run already pushed code
    // and left a clean workspace (only missing report). Resuming the session is
    // wasteful — the new worker just needs to write the report.
    if (resumeSessionId !== undefined && history.lastRunClean) {
      try {
        const allCommits = await log(root, baseSha, await revParse(root, 'HEAD'));
        const workerCommits = allCommits.filter((c) => !isR2Commit(c.subject));
        const lastWorkerCommit = workerCommits.at(-1);
        if (lastWorkerCommit !== undefined) {
          const onRemote = await remoteContains(
            root,
            ctx.remote,
            config.ci.expected_branch,
            lastWorkerCommit.sha,
          );
          if (onRemote) {
            resumeSessionId = undefined;
          }
        }
      } catch {
        // Remote check failed; keep the resume decision as-is.
      }
    }

    // v02-e-drill: build the redact set from token_file content and CI env vars.
    // The runner masks these in the event stream but never reads config or env itself.
    // Shared by both the tester step and the worker step.
    const redact: string[] = [];
    const ciTokenValue = readCiToken(config, root);
    if (ciTokenValue !== undefined) redact.push(ciTokenValue);
    for (const key of ['GITHUB_TOKEN', 'GH_TOKEN'] as const) {
      const val = process.env[key];
      if (val !== undefined && val !== '') redact.push(val);
    }

    // SPEC 16.14: tester step — batches with scenarios run the tester agent before
    // writing the task envelope. Not-with-scenarios batches skip entirely.
    const acceptanceTestPath = `test/acceptance/${batchId}/new.test.ts`;
    let testerFiles: { path: string; content: string }[] = [];
    if (hasScenarios) {
      // SPEC 16.14 step 2: skip if HEAD already has the acceptance test (FIX rerun).
      let headHasAcceptanceTest = false;
      try {
        await git(root, ['cat-file', '-e', `HEAD:${acceptanceTestPath}`]);
        headHasAcceptanceTest = true;
      } catch {
        // Not in tree — normal, run the tester step.
      }

      if (!headHasAcceptanceTest) {
        // SPEC 16.14 step 3: heartbeat phase = tester.
        updateHeartbeat(root, { phase: 'tester', updated_at: ctx.now().toISOString() });

        // Build the tester abort signal: use ctx.testerSignal if injected, else
        // create a wallclock-based timer from limits.worktree_secs (SPEC 16.16).
        const testerAbort =
          ctx.testerSignal ?? AbortSignal.timeout(config.limits.worktree_secs * MS_PER_SECOND);

        const redCheckSecsValue = config.limits.redcheck_secs;
        const headShaForTester = await revParse(root, 'HEAD');

        const testerResult = await prepareAcceptance({
          root,
          headSha: headShaForTester,
          batch,
          config,
          runner: ctx.runner,
          testerMax: config.limits.tester_max,
          redCheckOpts: {
            timeoutMs: redCheckSecsValue * MS_PER_SECOND,
            spawn: execFile,
            ...(config.verify.static !== undefined ? { staticCommands: config.verify.static } : {}),
          },
          record: (event, fields) => {
            rec.record(event as EventType, fields as Record<string, Event[string]>);
          },
          ...(ctx.redCheck !== undefined ? { redCheck: ctx.redCheck } : {}),
          signal: testerAbort,
          onTesterEvent: (_attempt, event) => {
            appendStream(root, runId, event, TESTER_STREAM_FILE_NAME);
            // SPEC 16.41: the tester's tool.denied goes into the journal too.
            recordToolDenied(rec, event);
          },
          ...(redact.length > 0 ? { redact } : {}),
        });

        // SPEC 16.14: tester-specific escalation wrapper.
        // Uses "上报：验收测试没有准备好 — <reason>" prefix.
        const testerEscalate = async (
          bareReason: string,
          extraFiles: string[] = [],
        ): Promise<RunOutcome> =>
          escalateAndCommit({
            reason: bareReason,
            progressPrefix: '上报：验收测试没有准备好 — ',
            extraCommitFiles: extraFiles,
            evidenceBaseSha: baseSha,
          });

        // SPEC 16.14 step 4: check main workspace — git status --porcelain must be empty.
        const mainTouch = await restoreMainTree(root);
        if (mainTouch !== undefined) {
          const { trackedFiles, untrackedFiles } = mainTouch;
          const testerTouchReason = `tester_touched_main_tree: ${mainTouch.files.join(', ')}`;
          // Write tester.md with two sections (SPEC 16.17).
          const testerMdLines: string[] = ['# Tester report', ''];
          testerMdLines.push('## 恢复了的被跟踪文件', '');
          if (trackedFiles.length > 0) {
            for (const f of trackedFiles) {
              testerMdLines.push(`- ${f}`);
            }
          } else {
            testerMdLines.push('无');
          }
          testerMdLines.push('');
          testerMdLines.push('## 留在工作区的未跟踪文件', '');
          if (untrackedFiles.length > 0) {
            for (const f of untrackedFiles) {
              testerMdLines.push(`- ${f}`);
            }
          } else {
            testerMdLines.push('无');
          }
          testerMdLines.push('');
          const testerMdPath = join(root, '.collie', 'batches', batchId, 'tester.md');
          mkdirSync(dirname(testerMdPath), { recursive: true });
          writeFileSync(testerMdPath, testerMdLines.join('\n'));
          const testerMdRel = join('.collie', 'batches', batchId, 'tester.md');
          return await testerEscalate(testerTouchReason, [testerMdRel]);
        }

        if (testerResult.ok) {
          // SPEC 16.14 step 5: collect the files to include in the task envelope commit.
          testerFiles = testerResult.files.map((f) => ({ path: f.path, content: f.content }));
        } else {
          // SPEC 16.14 step 6: failure — write tester.md and escalate.
          const testerMdLines: string[] = ['# Tester report', ''];
          for (let i = 0; i < testerResult.reports.length; i++) {
            testerMdLines.push(`## Attempt ${String(i + 1)}`, '');
            testerMdLines.push(testerResult.reports[i] ?? '(no reply)');
            testerMdLines.push('');
          }
          testerMdLines.push('## Reason', '');
          testerMdLines.push(testerResult.reason);
          testerMdLines.push('');
          if (testerResult.reason === 'misclassified' && testerResult.misclassified.length > 0) {
            testerMdLines.push('## Misclassified', '');
            for (const item of testerResult.misclassified) {
              testerMdLines.push(`- ${item}`);
            }
            testerMdLines.push('');
          }
          if (testerResult.problems.length > 0) {
            testerMdLines.push('## Problems', '');
            for (const p of testerResult.problems) {
              testerMdLines.push(`- ${p}`);
            }
            testerMdLines.push('');
          }

          const testerMdPath = join(root, '.collie', 'batches', batchId, 'tester.md');
          mkdirSync(dirname(testerMdPath), { recursive: true });
          writeFileSync(testerMdPath, testerMdLines.join('\n'));

          // The escalation reason depends on the failure type.
          let escalateReason: string;
          if (testerResult.reason === 'red_check') {
            escalateReason = `red_check_failed: ${testerResult.problems.join('; ')}`;
          } else if (testerResult.reason === 'misclassified') {
            escalateReason = `misclassified: ${testerResult.misclassified.join('; ')}`;
          } else {
            escalateReason = `tester_failed: ${testerResult.problems.join('; ')}`;
          }

          // Include tester.md in the verdict/escalation commit.
          const testerMdRel = join('.collie', 'batches', batchId, 'tester.md');
          return await testerEscalate(escalateReason, [testerMdRel]);
        }
      }

      // SPEC 16.16 (v046-b17): tester step finished, change heartbeat phase back to worker.
      updateHeartbeat(root, { phase: 'worker', updated_at: ctx.now().toISOString() });
    }

    const task = buildTask(batch, {
      run_id: runId,
      base_sha: baseSha,
      created_at: ctx.now().toISOString(),
      attempt: history.attempt,
      interrupted_at: history.interruptedAt,
      rescue_sha: history.rescueSha,
      // SPEC 11.7 (v03-b04-fix): pre-render the FIX section when applicable.
      ...(history.fixInfo !== undefined ? { fixSection: renderFixSection(history.fixInfo) } : {}),
      // SPEC 13.17: BLOCK conclusion for the task body.
      ...(history.blockConclusion !== undefined
        ? { blockConclusion: history.blockConclusion }
        : {}),
    });
    writeTask(root, batch, task);
    const relTask = taskPath('', batchId);
    // SPEC 16.14 step 5: write tester files to main workspace and include in commit.
    const commitPaths = [relTask];
    for (const f of testerFiles) {
      const absPath = join(root, f.path);
      mkdirSync(dirname(absPath), { recursive: true });
      writeFileSync(absPath, f.content);
      commitPaths.push(f.path);
    }
    const taskSha = await r2Commit(root, `docs: issue ${batchId} task envelope`, commitPaths, rec);
    rec.record('batch.task_written', { path: relTask, commit: taskSha });

    // SPEC 11.7: record worker.resumed event when this is a subsequent attempt.
    if (history.attempt > 1) {
      rec.record('worker.resumed', {
        session_id: resumeSessionId ?? null,
        attempt: history.attempt,
      });
    }

    // E3/E4: the worker, bounded by the wall clock (SPEC 3.3).
    rec.record('worker.started', {
      model: config.agent.worker.model,
      max_turns: config.agent.worker.max_turns,
    });

    // Liveness detection and signal ladder state (SPEC 11.5, 11.6).
    let workerHandle: RunHandle | undefined;
    let workerExited = false;
    let workerExitResolve: (() => void) | undefined;
    const workerExitPromise = new Promise<void>((r) => {
      workerExitResolve = r;
    });
    let ladderRunning = false;
    // SPEC 11.7 (v03-b03-fix): the ladder reason (wallclock / stalled / idling)
    // is the true stop_reason when the signal ladder is active.
    let ladderReason: LadderReason | undefined;
    const graceSecs = config.limits.grace_secs;
    const ladderDelay = ctx.ladderDelay ?? realDelay;

    function startLadder(reason: LadderReason): void {
      if (ladderRunning || workerExited || workerHandle === undefined) return;
      ladderRunning = true;
      ladderReason = reason;
      if (reason === 'stalled') rec.record('worker.stalled');
      if (reason === 'idling') rec.record('worker.idling');
      void runLadder({
        handle: workerHandle,
        graceSecs,
        reason,
        callbacks: {
          onSignaled: (level, r, error) => {
            rec.record('worker.signaled', {
              level,
              reason: r,
              ...(error !== undefined ? { error } : {}),
            });
          },
        },
        isExited: () => workerExited,
        exitPromise: workerExitPromise,
        delay: ladderDelay,
      });
    }

    // Wallclock timeout triggers the signal ladder (SPEC 11.6: reason=wallclock).
    const wallclockMs = config.limits.wallclock_secs * MS_PER_SECOND;
    const wallclockTimer =
      ctx.workerSignal === undefined
        ? setTimeout(() => {
            startLadder('wallclock');
          }, wallclockMs)
        : undefined;

    // When an external workerSignal replaces the internal timer, its abort
    // triggers the wallclock ladder (SPEC 11.6).
    if (ctx.workerSignal !== undefined) {
      if (ctx.workerSignal.aborted) {
        startLadder('wallclock');
      } else {
        ctx.workerSignal.addEventListener(
          'abort',
          () => {
            startLadder('wallclock');
          },
          { once: true },
        );
      }
    }

    // Liveness monitor (SPEC 11.5).
    const monitor = new LivenessMonitor({
      stallSecs: config.limits.stall_secs,
      progressSecs: config.limits.progress_secs,
      root,
      onStalled: () => {
        startLadder('stalled');
      },
      onIdling: () => {
        startLadder('idling');
      },
      ...(ctx.livenessIntervalMs === undefined ? {} : { checkIntervalMs: ctx.livenessIntervalMs }),
      ...(ctx.livenessNow === undefined ? {} : { now: ctx.livenessNow }),
      ...(ctx.livenessSetTimer === undefined ? {} : { setTimer: ctx.livenessSetTimer }),
      ...(ctx.livenessFingerprint === undefined ? {} : { fingerprint: ctx.livenessFingerprint }),
    });

    // SPEC 11.3: stream + heartbeat callbacks.
    const onEvent = (event: unknown): void => {
      appendStream(root, runId, event);
      touchHeartbeat(root, ctx.now().toISOString());
      monitor.onEvent();
      // SPEC 3.6: tool.denied events emitted by the runner's PreToolUse hook
      // go into the journal for the audit trail (v03-b03-fix2).
      recordToolDenied(rec, event);
    };
    const onStarted = (handle: RunHandle): void => {
      workerHandle = handle;
      // SPEC 11.2 (v02-b05-fix): worker_pid is set by the onPid callback below,
      // not from handle.pid here — the spawn hook may fire after onStarted.
      monitor.start();
    };
    // SPEC 11.2 (v02-b05-fix): the spawn hook calls onPid as soon as the
    // subprocess pid is known, which may be after onStarted. R2 writes it to
    // the heartbeat here instead of reading handle.pid in onStarted.
    // SPEC 11.3 (v02-e-fix): also starts the guard daemon and registers
    // signal handlers so the worker dies with R2.
    let guardPid: number | undefined;
    let removeKillHandlers: (() => void) | undefined;
    const onPid = (pid: number): void => {
      updateHeartbeat(root, { worker_pid: pid, updated_at: ctx.now().toISOString() });
      // SPEC 11.3: R2 registers exit/SIGTERM/SIGINT handlers to kill the worker group.
      removeKillHandlers = registerWorkerKillHandlers(() => workerHandle?.pid);
      // SPEC 11.3: spawn a guard daemon that kills the worker if R2 is SIGKILL'd.
      try {
        guardPid = spawnGuardDaemon(process.pid, pid);
        updateHeartbeat(root, { guard_pid: guardPid, updated_at: ctx.now().toISOString() });
      } catch {
        // Guard daemon failed to start — not fatal, signal handlers still work for normal exits.
      }
    };

    const cleanupTimers = (): void => {
      workerExited = true;
      workerExitResolve?.();
      monitor.stop();
      if (wallclockTimer !== undefined) clearTimeout(wallclockTimer);
      // SPEC 11.3 (v02-e-fix): clean up guard and signal handlers after worker exits.
      removeKillHandlers?.();
      killGuard(guardPid);
    };

    try {
      const result = await runWorker(ctx.runner, config, batch, root, {
        ...(ctx.workerSignal === undefined ? {} : { signal: ctx.workerSignal }),
        onEvent,
        onStarted,
        onPid,
        ...(resumeSessionId === undefined ? {} : { resumeSessionId }),
        ...(redact.length > 0 ? { redact } : {}),
      });
      cleanupTimers();
      // SPEC 11.7 (v03-b03-fix): when the signal ladder was active, the true
      // stop_reason is the ladder reason (wallclock / stalled / idling), not the
      // SDK's value (which is typically 'error' or 'stopped' as a side effect of
      // the soft interrupt). The SDK's value goes into sdk_stop_reason.
      const effectiveStopReason = ladderReason ?? result.stopReason;
      workerExitCode = result.exitCode;
      workerStopReason = effectiveStopReason;
      rec.record('worker.finished', {
        exit_code: result.exitCode,
        // SPEC 3.6: without it a zero-output exit cannot be explained (v01-b05-smoke).
        ...(result.finalText === undefined
          ? {}
          : { final_text: truncate(result.finalText, FINAL_TEXT_MAX) }),
        ...(effectiveStopReason === undefined ? {} : { stop_reason: effectiveStopReason }),
        // SPEC 11.7 (v03-b03-fix): SDK's original stop_reason when overridden by ladder.
        ...(ladderReason !== undefined && result.stopReason !== undefined
          ? { sdk_stop_reason: result.stopReason }
          : {}),
        // SPEC 11.7: session_id for resume eligibility in the next attempt.
        ...(result.sessionId === undefined ? {} : { session_id: result.sessionId }),
        // SPEC 13.1 (v0.4): running-level data — only written when runner provides them.
        ...(result.numTurns !== undefined ? { num_turns: result.numTurns } : {}),
        ...(result.costUsd !== undefined ? { cost_usd: result.costUsd } : {}),
        ...(result.durationMs !== undefined ? { duration_ms: result.durationMs } : {}),
        ...(result.usage !== undefined
          ? {
              usage: {
                input_tokens: result.usage.inputTokens,
                output_tokens: result.usage.outputTokens,
                ...(result.usage.cacheCreationInputTokens !== undefined
                  ? { cache_creation_input_tokens: result.usage.cacheCreationInputTokens }
                  : {}),
                ...(result.usage.cacheReadInputTokens !== undefined
                  ? { cache_read_input_tokens: result.usage.cacheReadInputTokens }
                  : {}),
              },
            }
          : {}),
      });
    } catch (error) {
      cleanupTimers();
      // SPEC 11.7: crashed worker has no RunResult, record what we know.
      workerExitCode = EXIT_CODES.ERROR;
      workerStopReason = 'error';
      // SPEC 11.6: worker.crashed only for runner self-exceptions, not ladder-induced stops.
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- mutated by startLadder() during async worker
      if (!ladderRunning) {
        rec.record('worker.crashed', { error: message(error) });
      }
      // SPEC 11.4: rescue any uncommitted work even on crash.
      const rescue = await rescueDirtyWorkspace(root, batchId);
      if (rescue !== undefined) {
        rec.record('worker.rescued', { sha: rescue.sha, files: rescue.files });
      }
      return await escalate(`worker crashed: ${message(error)}`, baseSha);
    }

    // SPEC 11.4: rescue uncommitted work left behind by the worker.
    const rescue = await rescueDirtyWorkspace(root, batchId);
    if (rescue !== undefined) {
      rec.record('worker.rescued', { sha: rescue.sha, files: rescue.files });
    }

    let report: Report;
    try {
      report = readReport(root, batchId);
    } catch (error) {
      return await escalate(`no valid report: ${message(error)}`, baseSha);
    }

    // SPEC 16.23 (v046-b36): worker disputes acceptance tests → escalate without
    // reviewer, without evidence collection, without counting toward fix_max.
    const disputed = report.disputed_tests ?? [];
    if (disputed.length > 0) {
      const bareReason = `acceptance_disputed: ${disputed.map((d) => d.test).join('；')}`;
      return await escalateAndCommit({
        reason: bareReason,
        escalatedExtra: { disputed },
        progressPrefix: '上报：worker 认为验收测试有错 — ',
        evidenceBaseSha: baseSha,
      });
    }

    // SPEC 13.17 / 13.21: sha validation in three steps.
    // eslint-disable-next-line no-restricted-syntax -- SPEC 13.17: reason truncation bound
    const SHA_REASON_MAX = 300;

    // Step 1: resolve head_sha and each claims.commits[i].
    // SPEC 13.21 (v04-b16): unresolvable sha → claim.mismatch + FIX (not escalation).
    const unresolvableMismatches: { field: string; claimed: string }[] = [];
    try {
      await revParse(root, report.head_sha);
    } catch {
      unresolvableMismatches.push({ field: 'head_sha', claimed: report.head_sha });
    }
    for (let i = 0; i < report.claims.commits.length; i++) {
      const commitSha = report.claims.commits[i];
      if (commitSha === undefined) continue;
      try {
        await revParse(root, commitSha);
      } catch {
        unresolvableMismatches.push({ field: `commits[${String(i)}]`, claimed: commitSha });
      }
    }

    if (unresolvableMismatches.length > 0) {
      // SPEC 13.21: record claim.mismatch for each unresolvable field, no rule.
      for (const m of unresolvableMismatches) {
        rec.record('claim.mismatch', {
          field: m.field,
          claimed: m.claimed,
          actual: 'unresolvable',
        });
      }

      // SPEC 13.21: no reviewer, no CI, no acceptance. Conclude FIX, exit 10.
      const firstMismatch = unresolvableMismatches[0];
      const fixReason =
        firstMismatch !== undefined
          ? `声称不符：report ${firstMismatch.field} ${firstMismatch.claimed} does not resolve to a commit`
          : '声称不符：sha 不存在';

      // SPEC 13.21: evidence gathered via git (same as escalation path).
      let evidence = emptyEvidence();
      try {
        const commits = await log(root, baseSha, 'HEAD');
        let remoteHasHead = false;
        try {
          remoteHasHead = await remoteContains(
            root,
            ctx.remote,
            config.ci.expected_branch,
            await revParse(root, 'HEAD'),
          );
        } catch {
          // Best effort
        }
        evidence = {
          ...evidence,
          commits_actual: commits.map((c) => c.sha),
          remote_has_head: remoteHasHead,
        };
      } catch {
        // Best effort
      }

      const decision: ArbiterDecision = {
        final: 'FIX',
        original: null,
        rule: 0,
        reason: fixReason,
        mismatches: unresolvableMismatches.map((m) => ({
          rule: 0,
          field: m.field,
          claimed: m.claimed,
          actual: 'unresolvable' as const,
        })),
        failedAcceptance: [],
        downgraded: false,
      };

      const progressPath = writeProgress(root, {
        batchId,
        runId,
        at: ctx.now().toISOString(),
        decision,
        evidence,
        workerExitCode,
        workerStopReason,
      });
      const fixEnvelopes = [relative(root, progressPath)];
      // SPEC 12.2: --continue mode updates the backlog status column.
      // FIX verdicts skip backlog update (the --continue loop retries).

      await r2Commit(root, `progress: ${batchId} ${decision.final}`, fixEnvelopes, rec);

      // SPEC 12.1: push the verdict commit to remote.
      try {
        await push(
          root,
          ctx.remote,
          config.ci.expected_branch,
          config.limits.push_timeout_secs * MS_PER_SECOND,
        );
        const pushSha = await revParse(root, 'HEAD');
        rec.record('verdict.pushed', {
          sha: pushSha,
          remote: ctx.remote,
          branch: config.ci.expected_branch,
        });
      } catch (pushError) {
        rec.record('verdict.push_failed', {
          sha: await revParse(root, 'HEAD').catch(() => 'unknown'),
          error: message(pushError),
        });
      }

      return finish('FIX', { decision, evidence });
    }

    // Step 2: head_sha must descend from base_sha.
    let headDescendsFromBase: boolean;
    try {
      headDescendsFromBase = await isAncestor(root, baseSha, report.head_sha);
    } catch (ancestryError) {
      return await escalate(
        truncate(`git error checking ancestry: ${message(ancestryError)}`, SHA_REASON_MAX),
        baseSha,
      );
    }
    if (!headDescendsFromBase) {
      return await escalate(
        `report head_sha ${report.head_sha} is not a descendant of base_sha ${baseSha}`,
        baseSha,
      );
    }

    // Step 3: head_sha must be an ancestor of (or equal to) current HEAD.
    const resolvedHead = await revParse(root, report.head_sha).catch(() => '');
    const currentHead = await revParse(root, 'HEAD').catch(() => '');
    if (resolvedHead !== currentHead) {
      let headIsAncestorOfHEAD: boolean;
      try {
        headIsAncestorOfHEAD = await isAncestor(root, report.head_sha, currentHead);
      } catch (ancestryError) {
        return await escalate(
          truncate(`git error checking ancestry: ${message(ancestryError)}`, SHA_REASON_MAX),
          baseSha,
        );
      }
      if (!headIsAncestorOfHEAD) {
        return await escalate(
          `report head_sha ${report.head_sha} is not an ancestor of HEAD`,
          baseSha,
        );
      }
    }

    // SPEC 3.5 / 16.34 (v046-b53): past the three checks, every downstream use carries
    // the 40-char sha resolved in step 3, so a short sha in the report.md never reaches
    // the reviewer worktree, collectEvidence, the ci events, or the reviewer input.
    const headSha = resolvedHead;

    // Worker output is taskSha..head_sha: the task commit is R2's, not the worker's (SPEC 3.3).
    const outcome = await withHeadWorktree(root, batchId, headSha, async (tree) => {
      // SPEC 16.29 (v046-b43): collect evidence BEFORE reviewer (ci phase first).
      // Clears worker_pid — the worker is done (SPEC 11.3).
      updateHeartbeat(root, {
        phase: 'ci',
        worker_pid: null,
        updated_at: ctx.now().toISOString(),
      });

      // R2's own measurements, also on the committed head_sha tree.
      // SPEC 16.14: collect R2's own commit shas from journals for protected-path diff.
      const r2Shas = collectR2Shas(root);
      const collected = await collectEvidence({
        root,
        verifyCwd: tree,
        remote: ctx.remote,
        // SPEC 11.7 (v02-e-fix): use the first run's base_sha for commits_actual,
        // not taskSha. attempt ≥ 2 evidence thus includes prior attempt commits.
        baseSha,
        // SPEC 11.7 (v02-e-fix): protectedDiff and deps use the current run's
        // taskSha so R2's own progress commits don't trigger arbiter rule 2.
        taskSha,
        headSha,
        commands: verifyCommands(config.verify.commands, batch),
        config,
        fetch: ctx.fetch,
        ...(ctx.clock === undefined ? {} : { clock: ctx.clock }),
        // SPEC 13.9: token is read once in run.ts and passed through.
        ...(ciTokenValue === undefined ? {} : { ciToken: ciTokenValue }),
        // SPEC 16.14: sha-based R2 commit identification for protected-path diff.
        r2Shas,
        // SPEC 16.21 (v046-b32): pass authorised protected paths for diff exclusion.
        ...(batch.allowed_protected !== undefined
          ? { allowedProtected: batch.allowed_protected }
          : {}),
      });
      if (collected.ciWait?.timedOut === true) {
        rec.record('ci.wait_timeout', {
          head_sha: headSha,
          waited_secs: Math.round(collected.ciWait.waitedMs / MS_PER_SECOND),
          polls: collected.ciWait.polls,
          last_state: collected.ciWait.lastState,
        });
      }
      // SPEC 3.6: record ci.resolved when CI evidence was successfully collected.
      if (
        collected.ciWait !== undefined &&
        !collected.ciWait.timedOut &&
        collected.ciWait.result !== undefined
      ) {
        rec.record('ci.resolved', {
          head_sha: headSha,
          conclusion: collected.evidence.ci_conclusion,
          branch_matched: collected.evidence.ci_branch_matched,
          run_url: collected.evidence.ci_run_url,
          waited_secs: Math.round(collected.ciWait.waitedMs / MS_PER_SECOND),
          polls: collected.ciWait.polls,
        });
      } else if (
        collected.ciWait === undefined &&
        !('error' in collected.ci) &&
        collected.ci.state === 'completed'
      ) {
        // Single query (not pushed + waited), but still resolved.
        rec.record('ci.resolved', {
          head_sha: headSha,
          conclusion: collected.evidence.ci_conclusion,
          branch_matched: collected.evidence.ci_branch_matched,
          run_url: collected.evidence.ci_run_url,
          waited_secs: 0,
          polls: 1,
        });
      }

      // SPEC 13.1 (v0.4): evidence.collected summarizes R2's evidence.
      const testResult = collected.verify.find((r) => r.tests !== undefined)?.tests;
      rec.record('evidence.collected', {
        commits: collected.evidence.commits_actual.length,
        tests_passed: testResult?.passed ?? null,
        tests_failed: testResult?.failed ?? null,
        acceptance_passed: collected.verify.filter((r) => r.passed).length,
        acceptance_total: collected.verify.length,
        spec_diff_lines: collected.evidence.spec_diff_lines,
        deps_diff: collected.evidence.deps_diff.length,
        remote_has_head: collected.evidence.remote_has_head,
        // SPEC 16.21 (v046-b32): authorized_diff_lines only when the batch has authorised paths.
        ...(collected.authorizedDiffLines !== undefined
          ? { authorized_diff_lines: collected.authorizedDiffLines }
          : {}),
      });

      // SPEC 16.29: pre-arbitration — assume reviewer judged PASS and check
      // whether evidence alone overrides it (rules 2, 3, 5–9).
      const r2FailedAcceptance = collected.verify
        .filter((r) => !r.passed)
        .map((r) => ({
          cmd: r.cmd,
          exit_code: r.exit_code,
          expect: expectOf(r.cmd, verifyCommands(config.verify.commands, batch)),
          // SPEC 16.23: build output_tail from the command's stdout and stderr.
          output_tail: buildOutputTail(r.stdout, r.stderr, redact),
        }));
      const syntheticVerdict: { ok: true; value: Verdict } = {
        ok: true,
        value: {
          schema_version: SCHEMA_VERSION,
          batch_id: batchId,
          verdict: 'PASS',
          evidence: collected.evidence,
          claim_mismatches: [],
          gaps: [],
          reason: 'assumed PASS for pre-arbitration',
        },
      };
      const preDecision = arbitrate({
        claims: report.claims,
        verdict: syntheticVerdict,
        approvedDeps: APPROVED_DEPENDENCIES,
        testCommand: collected.testCommand ?? 'npm test',
        failedAcceptance: r2FailedAcceptance,
      });

      // SPEC 16.29: if pre-arbitration says not PASS, skip reviewer entirely.
      if (preDecision.final !== 'PASS') {
        rec.record('reviewer.skipped', {
          rule: preDecision.rule,
          reason: preDecision.reason,
        });
        return {
          skipped: true as const,
          collected,
          preDecision,
          r2FailedAcceptance,
        };
      }

      // SPEC 16.29: pre-arbitration says PASS — proceed to run reviewer.
      updateHeartbeat(root, { phase: 'reviewer', updated_at: ctx.now().toISOString() });

      // E5: the reviewer works in the head_sha worktree, where report.md does not exist (SPEC 3.5).
      let finalText: string | undefined;
      rec.record('reviewer.started', {
        head_sha: headSha,
        model: config.agent.reviewer.model,
        max_turns: config.agent.reviewer.max_turns,
      });
      // SPEC 12.1: reviewer event stream falls to reviewer.stream.ndjson with redaction.
      const reviewerOnEvent = (event: unknown): void => {
        appendStream(root, runId, event, REVIEWER_STREAM_FILE_NAME);
        // SPEC 16.41: the reviewer's tool.denied goes into the journal too.
        recordToolDenied(rec, event);
      };
      try {
        const reviewer = await runReviewer(
          ctx.runner,
          config,
          {
            batch_id: batchId,
            // SPEC 11.7 (v02-e-fix): use the first run's base_sha for the reviewer,
            // not taskSha. This means attempt ≥ 2 diffs include prior attempt commits.
            base_sha: baseSha,
            head_sha: headSha,
            items: batch.items,
            acceptance: batch.acceptance,
            spec_paths: ['SPEC.md', 'CONSTRAINTS.md'],
            // SPEC 16.30: hand R2's evidence to the reviewer.
            evidence: collected.evidence,
          },
          tree,
          {
            onEvent: reviewerOnEvent,
            ...(redact.length > 0 ? { redact } : {}),
          },
        );
        finalText = reviewer.finalText;
        // SPEC 13.1 (v0.4): reviewer.finished before verdict parsing.
        rec.record('reviewer.finished', {
          exit_code: reviewer.exitCode,
          ...(reviewer.numTurns !== undefined ? { num_turns: reviewer.numTurns } : {}),
          ...(reviewer.costUsd !== undefined ? { cost_usd: reviewer.costUsd } : {}),
          ...(reviewer.durationMs !== undefined ? { duration_ms: reviewer.durationMs } : {}),
          ...(reviewer.usage !== undefined
            ? {
                usage: {
                  input_tokens: reviewer.usage.inputTokens,
                  output_tokens: reviewer.usage.outputTokens,
                  ...(reviewer.usage.cacheCreationInputTokens !== undefined
                    ? { cache_creation_input_tokens: reviewer.usage.cacheCreationInputTokens }
                    : {}),
                  ...(reviewer.usage.cacheReadInputTokens !== undefined
                    ? { cache_read_input_tokens: reviewer.usage.cacheReadInputTokens }
                    : {}),
                },
              }
            : {}),
        });
      } catch (error) {
        finalText = undefined;
        rec.record('escalated', { reason: `reviewer failed: ${message(error)}` });
      }
      // SPEC 16.32 (v046-b49): the reviewer may write in its own worktree, never in
      // the main tree. Checked whether or not the verdict parses, before verdict.md lands.
      const reviewerTouch = await restoreMainTree(root);
      const verdict = persistVerdict(root, batchId, finalText);
      // SPEC 13.1 (v0.4): truncate each gap to 300 chars, at most 20.
      // eslint-disable-next-line no-restricted-syntax -- SPEC 13.1: fixed format bounds
      const MAX_GAPS = 20;
      // eslint-disable-next-line no-restricted-syntax -- SPEC 13.1: fixed format bounds
      const MAX_GAP_CHARS = 300;
      const truncatedGaps = verdict.ok
        ? verdict.value.gaps.slice(0, MAX_GAPS).map((g) => truncate(g, MAX_GAP_CHARS))
        : [];
      // SPEC 16.31 (v046-b48): truncate test_gaps the same way as gaps.
      const truncatedTestGaps = verdict.ok
        ? (verdict.value.test_gaps ?? []).slice(0, MAX_GAPS).map((g) => truncate(g, MAX_GAP_CHARS))
        : [];
      rec.record(
        'reviewer.verdict',
        verdict.ok
          ? {
              verdict: verdict.value.verdict,
              // SPEC 13.10: gaps is always present when verdict is parseable.
              gaps: truncatedGaps,
              // SPEC 16.31 (v046-b48): test_gaps only when non-empty; omit when empty.
              ...(truncatedTestGaps.length > 0 ? { test_gaps: truncatedTestGaps } : {}),
            }
          : { error: verdict.error },
      );

      return { skipped: false as const, verdict, collected, reviewerTouch };
    });
    // SPEC 16.32 (v046-b49): reviewer changed the main tree → escalate (BLOCK, exit 20).
    if (!outcome.skipped && outcome.reviewerTouch !== undefined) {
      const verdictFile = verdictPath(root, batchId);
      return await escalateAndCommit({
        reason: `reviewer_touched_main_tree: ${outcome.reviewerTouch.files.join(', ')}`,
        progressPrefix: '上报：reviewer 改动了主工作区 — ',
        ...(existsSync(verdictFile) ? { extraCommitFiles: [relative(root, verdictFile)] } : {}),
        evidenceBaseSha: baseSha,
      });
    }
    // SPEC 16.29 (v046-b43): branch on whether the reviewer was skipped.
    const { collected } = outcome;
    const reviewerSkipped = outcome.skipped;
    let decision: ArbiterDecision;
    let r2FailedAcceptance: {
      cmd: string;
      exit_code: number;
      expect: Acceptance['expect'];
      output_tail?: string;
    }[];
    let auditResult: 'match' | 'mismatch' | 'no_init' | undefined;
    let gaps: string[];
    let testGaps: string[];

    if (outcome.skipped) {
      // Pre-arbitration already determined non-PASS; reviewer was not called.
      decision = outcome.preDecision;
      r2FailedAcceptance = outcome.r2FailedAcceptance;
      auditResult = undefined; // SPEC 16.29: no audit when reviewer skipped.
      gaps = []; // No reviewer, no gaps.
      testGaps = []; // No reviewer, no test_gaps.
    } else {
      const { verdict } = outcome;

      // SPEC 14.1: audit reviewer tools (both single-batch and --continue modes).
      // Only when the reviewer ran (stream file exists).
      const auditOutcome = auditReviewerTools(root, runId, [
        ...config.agent.reviewer.allowed_tools,
      ]);
      if (auditOutcome !== undefined) {
        auditResult = auditOutcome.outcome;
        rec.record('audit.result', {
          outcome: auditOutcome.outcome,
          ...(auditOutcome.extra.length > 0 ? { extra: auditOutcome.extra } : {}),
          ...(auditOutcome.missing.length > 0 ? { missing: auditOutcome.missing } : {}),
        });
      }

      // SPEC 13.14: R2-measured failed acceptance extracted before arbitrate so we can
      // record acceptance.failed regardless of the arbiter's rule.
      r2FailedAcceptance = collected.verify
        .filter((r) => !r.passed)
        .map((r) => ({
          cmd: r.cmd,
          exit_code: r.exit_code,
          expect: expectOf(r.cmd, verifyCommands(config.verify.commands, batch)),
          // SPEC 16.23: build output_tail from the command's stdout and stderr.
          output_tail: buildOutputTail(r.stdout, r.stderr, redact),
        }));
      decision = arbitrate({
        claims: report.claims,
        verdict: verdict.ok
          ? { ok: true, value: { ...verdict.value, evidence: collected.evidence } }
          : verdict,
        approvedDeps: APPROVED_DEPENDENCIES,
        testCommand: collected.testCommand ?? 'npm test',
        // R2's own judgement of every command against its expect (verify.ts), full stdout included.
        failedAcceptance: r2FailedAcceptance,
      });

      gaps = verdict.ok ? verdict.value.gaps : [];
      testGaps = verdict.ok ? (verdict.value.test_gaps ?? []) : [];
    }

    // SPEC 13.18: recheck verdict commit CI after evidence collection.
    // Only on the normal path (not escalation) when startup got pending/no_runs.
    if (verdictCiRecheckSha !== undefined) {
      try {
        const recheckResult = await queryCi(
          {
            repo: config.project.repo,
            sha: verdictCiRecheckSha,
            expectedBranch: config.ci.expected_branch,
            ...(ciTokenValue === undefined ? {} : { token: ciTokenValue }),
          },
          ctx.fetch,
        );
        if (recheckResult.state === 'completed' && recheckResult.conclusion !== null) {
          const runUrl = recheckResult.runUrl ?? '';
          if (recheckResult.conclusion === 'failure' || recheckResult.conclusion === 'cancelled') {
            ctx.err?.(
              `warning: previous verdict commit ${verdictCiRecheckSha} CI ${recheckResult.conclusion} (${runUrl})\n`,
            );
          }
          rec.record('ci.verdict_commit', {
            sha: verdictCiRecheckSha,
            conclusion: recheckResult.conclusion,
            run_url: runUrl,
            when: 'after_evidence',
          });
        }
        // Still pending/no_runs after evidence: don't record (SPEC 13.18).
      } catch (err: unknown) {
        // Best effort: recheck failure doesn't affect the run.
        // SPEC 16.13 (v046-b11): record ci.verdict_commit_error so journal has a trace.
        // eslint-disable-next-line no-restricted-syntax -- SPEC 16.13: error truncation bound
        const ERROR_MAX_RECHECK = 500;
        rec.record('ci.verdict_commit_error', {
          sha: verdictCiRecheckSha,
          when: 'after_evidence',
          error: String(err instanceof Error ? err.message : err).slice(0, ERROR_MAX_RECHECK),
        });
      }
    }

    // SPEC 11.3: heartbeat transitions to arbiter phase.
    updateHeartbeat(root, { phase: 'arbiter', updated_at: ctx.now().toISOString() });

    for (const m of decision.mismatches) {
      rec.record('claim.mismatch', {
        rule: m.rule,
        field: m.field,
        claimed: toJson(m.claimed),
        actual: toJson(m.actual),
      });
    }
    // SPEC 13.14: record acceptance.failed for every R2-measured failure, not just rule 8.
    for (const f of r2FailedAcceptance) {
      rec.record('acceptance.failed', {
        cmd: f.cmd,
        exit_code: f.exit_code,
        expect: toJson(f.expect),
        // SPEC 16.23: include output_tail when the command produced output.
        ...(f.output_tail !== undefined ? { output_tail: f.output_tail } : {}),
      });
    }
    // SPEC 13.9: detect evidence_unavailable when rule 9 fired due to environment failures.
    // eslint-disable-next-line no-restricted-syntax -- SPEC 13.9: detail truncation bound
    const DETAIL_MAX = 300;
    let evidenceUnavailableCause: string | undefined;
    if (decision.downgraded && decision.rule === RULE_EVIDENCE_MISSING) {
      // Three environment failure conditions (SPEC 13.9):
      // 1. git fetch failed while checking remote_has_head
      // 2. CI query itself failed (HTTP error, network error, rate limit, malformed JSON)
      // 3. Last CI poll was rate_limited (waited but couldn't get a result)
      const details: string[] = [];
      if (collected.remoteError !== undefined) {
        details.push(`git fetch failed: ${collected.remoteError}`);
      }
      if ('error' in collected.ci) {
        details.push(`CI query failed: ${collected.ci.error}`);
      }
      if (collected.ciWait?.lastState === 'rate_limited') {
        details.push('CI wait ended with rate_limited');
      }
      if (details.length > 0) {
        const detail = truncate(details.join('; '), DETAIL_MAX);
        evidenceUnavailableCause = detail;
        rec.record('verdict.downgraded', {
          from: decision.original,
          to: decision.final,
          rule: decision.rule,
          reason: decision.reason,
          cause: 'evidence_unavailable',
          detail,
          // SPEC 16.29: assumed true when reviewer was not called.
          ...(reviewerSkipped ? { assumed: true } : {}),
        });
      } else {
        rec.record('verdict.downgraded', {
          from: decision.original,
          to: decision.final,
          rule: decision.rule,
          reason: decision.reason,
          // SPEC 16.29: assumed true when reviewer was not called.
          ...(reviewerSkipped ? { assumed: true } : {}),
        });
      }
    } else if (decision.downgraded) {
      rec.record('verdict.downgraded', {
        from: decision.original,
        to: decision.final,
        rule: decision.rule,
        reason: decision.reason,
        // SPEC 16.29: assumed true when reviewer was not called.
        ...(reviewerSkipped ? { assumed: true } : {}),
      });
    }

    const progressPath = writeProgress(root, {
      batchId,
      runId,
      at: ctx.now().toISOString(),
      decision,
      evidence: collected.evidence,
      workerExitCode,
      workerStopReason,
      // SPEC 16.41: title says "reviewer 未跑" when the reviewer was skipped.
      ...(reviewerSkipped ? { reviewerSkipped: true } : {}),
    });
    // R2 commits its envelopes only after the worker has exited (CONSTRAINTS 铁律 19).
    const envelopes = [relative(root, progressPath)];
    // SPEC 16.29: no verdict.md when reviewer was skipped.
    if (!reviewerSkipped && existsSync(verdictPath(root, batchId)))
      envelopes.push(relative(root, verdictPath(root, batchId)));
    // SPEC 12.2: --continue mode updates the backlog status column in this commit.
    // FIX verdicts skip: the --continue loop retries and only writes 'blocked' on fix_max.
    if (ctx.updateBacklogStatus === true && decision.final !== 'FIX') {
      const backlogFile = join(root, BACKLOG_RELATIVE_PATH);
      try {
        const backlogText = readFileSync(backlogFile, 'utf8');
        const newStatus = decision.final === 'PASS' ? 'passed' : 'blocked';
        const result = setBatchStatus(backlogText, batchId, newStatus);
        if (result.changed) {
          writeFileSync(backlogFile, result.text);
          envelopes.push(BACKLOG_RELATIVE_PATH);
          rec.record('batch.status', { batch_id: batchId, from: result.from ?? '', to: newStatus });
        } else {
          rec.record('batch.status', { batch_id: batchId, to: 'unchanged' });
        }
      } catch {
        rec.record('batch.status', { batch_id: batchId, to: 'unchanged' });
      }
    }
    await r2Commit(root, `progress: ${batchId} ${decision.final}`, envelopes, rec);

    // SPEC 12.1: push the verdict commit to remote.
    try {
      await push(
        root,
        ctx.remote,
        config.ci.expected_branch,
        config.limits.push_timeout_secs * MS_PER_SECOND,
      );
      const pushSha = await revParse(root, 'HEAD');
      rec.record('verdict.pushed', {
        sha: pushSha,
        remote: ctx.remote,
        branch: config.ci.expected_branch,
      });
    } catch (pushError) {
      rec.record('verdict.push_failed', {
        sha: await revParse(root, 'HEAD').catch(() => 'unknown'),
        error: message(pushError),
      });
      // SPEC 12.1: push failure does not alter the conclusion or throw.
    }

    return finish(decision.final, {
      decision,
      evidence: collected.evidence,
      gaps,
      testGaps,
      ...(evidenceUnavailableCause !== undefined ? { evidenceUnavailableCause } : {}),
      ...(auditResult !== undefined ? { auditResult } : {}),
    });
  } catch (outerError) {
    // SPEC 11.3: exception fallback. Any unexpected error after heartbeat write
    // must not let the process exit without cleanup.
    const errorMsg = message(outerError);

    // 1. Record run.finished with result=error.
    rec.record('run.finished', {
      result: 'error',
      error: errorMsg,
      ...(workerExitCode !== undefined ? { worker_exit_code: workerExitCode } : {}),
      ...(workerStopReason !== undefined ? { worker_stop_reason: workerStopReason } : {}),
    });

    // 2. Rescue any dirty workspace (SPEC 11.4).
    try {
      const rescue = await rescueDirtyWorkspace(root, batchId);
      if (rescue !== undefined) {
        rec.record('worker.rescued', { sha: rescue.sha, files: rescue.files });
      }
    } catch {
      // Best effort: if rescue itself fails, continue cleanup.
    }

    // 3. Write progress record for this failed run.
    try {
      const decision = escalationDecision(`exception: ${errorMsg}`);
      const progressPath = writeProgress(root, {
        batchId,
        runId,
        at: ctx.now().toISOString(),
        decision,
        evidence: emptyEvidence(),
        workerExitCode,
        workerStopReason,
      });
      await r2Commit(
        root,
        `progress: ${batchId} ${decision.final}`,
        [relative(root, progressPath)],
        rec,
      );
      // SPEC 12.1 (v03-b01-fix): exception-path commits are not pushed at
      // this point.  The next startup's verdict.push_failed catch-up handles
      // the normal-path failure; exception-path commits stay local until a
      // successful run pushes the branch forward.
    } catch {
      // Best effort: if progress commit fails, continue cleanup.
    }

    // 4. Delete heartbeat.
    removeHeartbeat(root);

    return { final: 'BLOCK', exitCode: EXIT_CODES.ERROR, escalation: `exception: ${errorMsg}` };
  } finally {
    process.removeListener('unhandledRejection', onUnhandledRejection);
  }
}

/**
 * Keeps the first `max` user-perceived characters (grapheme clusters), so CJK
 * text, emoji and combining sequences are never cut in half.
 */
export function truncate(text: string, max: number): string {
  const graphemes = Array.from(
    new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
    (s) => s.segment,
  );
  if (graphemes.length <= max) return text;
  return `${graphemes.slice(0, max).join('')}…[truncated ${String(graphemes.length - max)} chars]`;
}

/** Narrows an arbitrary claim or measurement to a JSON value for the journal. */
function toJson(value: unknown): Event[string] {
  return JSON.parse(JSON.stringify(value ?? null)) as Event[string];
}

/**
 * SPEC 16.25: builds output_tail from a command's stdout and stderr.
 * Each stream is processed independently: strip trailing blank lines,
 * take last OUTPUT_TAIL_MAX_LINES lines, truncate each line to
 * OUTPUT_TAIL_MAX_LINE_LENGTH chars, redact secrets.
 * When stderr has content, a `--- stderr ---` separator is inserted
 * between the two streams. When both are empty, returns undefined.
 * Returns undefined when the combined output is empty.
 */
export function buildOutputTail(
  stdout: string,
  stderr: string,
  redact: readonly string[],
): string | undefined {
  /** Redact, strip trailing blanks, take last N lines, truncate each line. */
  function processStream(raw: string): string[] {
    let text = raw;
    for (const secret of redact) {
      if (secret === '') continue;
      while (text.includes(secret)) {
        text = text.replace(secret, '***');
      }
    }
    const lines = text.split('\n');
    // Strip trailing blank lines.
    while (lines.length > 0 && lines[lines.length - 1]?.trim() === '') {
      lines.pop();
    }
    if (lines.length === 0) return [];
    // Take last N lines.
    const kept = lines.slice(-OUTPUT_TAIL_MAX_LINES);
    // Truncate each line to max characters.
    return kept.map((line) =>
      line.length > OUTPUT_TAIL_MAX_LINE_LENGTH ? line.slice(0, OUTPUT_TAIL_MAX_LINE_LENGTH) : line,
    );
  }

  const outLines = processStream(stdout);
  const errLines = processStream(stderr);

  if (outLines.length === 0 && errLines.length === 0) return undefined;

  const parts: string[] = [...outLines];
  if (errLines.length > 0) {
    parts.push('--- stderr ---');
    parts.push(...errLines);
  }
  return parts.join('\n');
}

/** Reads a batch envelope, or undefined when it does not exist. */
export function readEnvelope(root: string, batchId: string, name: string): string | undefined {
  try {
    return readFileSync(join(dirname(verdictPath(root, batchId)), name), 'utf8');
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Shared audit logic (SPEC 14.1): extracted from cli.ts so both `collie audit`
// and the post-reviewer audit inside runBatch use the same function.
// ---------------------------------------------------------------------------

/** SPEC 14.1: structured audit outcome, shared by CLI and run pipeline. */
export interface AuditOutcome {
  outcome: 'match' | 'mismatch' | 'no_init';
  extra: string[];
  missing: string[];
}

/**
 * SPEC 14.1: reads reviewer.stream.ndjson for `runId`, extracts the init
 * message's tool list, and compares it with `whitelist`.
 * Returns undefined when no stream file exists (no reviewer ran at all).
 */
export function auditReviewerTools(
  root: string,
  runId: string,
  whitelist: readonly string[],
): AuditOutcome | undefined {
  const streamPath = join(root, RUNS_RELATIVE_DIR, runId, REVIEWER_STREAM_FILE_NAME);
  let content: string;
  try {
    content = readFileSync(streamPath, 'utf8');
  } catch {
    return undefined; // no stream file → no reviewer
  }
  if (content.trim() === '') return undefined;

  // Find the SDK init message: { type: 'system', subtype: 'init', tools: [...] }
  const lines = content.trim().split('\n');
  let initTools: string[] | undefined;
  for (const line of lines) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as Record<string, unknown>).type === 'system' &&
      (parsed as Record<string, unknown>).subtype === 'init' &&
      Array.isArray((parsed as Record<string, unknown>).tools)
    ) {
      initTools = (parsed as Record<string, unknown>).tools as string[];
      break;
    }
  }

  if (initTools === undefined) {
    return { outcome: 'no_init', extra: [], missing: [] };
  }

  const sorted = [...whitelist].sort();
  const actual = [...initTools].sort();

  if (JSON.stringify(actual) === JSON.stringify(sorted)) {
    return { outcome: 'match', extra: [], missing: [] };
  }

  const whitelistSet = new Set(sorted);
  const actualSet = new Set(actual);
  return {
    outcome: 'mismatch',
    extra: actual.filter((t) => !whitelistSet.has(t)),
    missing: sorted.filter((t) => !actualSet.has(t)),
  };
}

// ---------------------------------------------------------------------------
// SPEC 16.18: batch cleanup when a batch is finally blocked in queue mode.
// Reverts rescue commits and removes acceptance tests for the batch.
// ---------------------------------------------------------------------------

/**
 * SPEC 16.18: collects all rescue commit shas for `batchId` across all runs,
 * filtering to those in the range `firstBaseSha..HEAD`.
 */
function collectRescueShas(root: string, batchId: string): string[] {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return [];
  const journal = createJournal(root);
  const shas: string[] = [];
  for (const dir of readdirSync(runsDir).sort()) {
    if (!RunIdSchema.safeParse(dir).success || !existsSync(join(runsDir, dir, EVENTS_FILE_NAME)))
      continue;
    for (const event of journal.replay(dir)) {
      if (
        event.event === 'worker.rescued' &&
        event.batch_id === batchId &&
        typeof event.sha === 'string'
      ) {
        shas.push(event.sha);
      }
    }
  }
  return shas;
}

/**
 * SPEC 16.18: cleanup function called when a batch is finally blocked in queue
 * mode (BLOCK with no more retries, or fix_max exceeded). Never called in
 * single-batch mode.
 *
 * Steps:
 * 1. Check worktree is clean (tracked changes only); if dirty → batch.cleanup_failed.
 * 2. Find rescue commit shas from journal, filter to firstBaseSha..HEAD range.
 * 3. Revert their changes (newest first) without individual commits.
 *    On conflict: abort, restore worktree, record batch.cleanup_failed, continue to step 4.
 * 4. If test/acceptance/<batchId>/ exists in HEAD's tree, remove it.
 * 5. If any changes from steps 2–4: commit, push, record batch.cleanup.
 */
async function batchCleanup(
  root: string,
  batchId: string,
  rec: Recorder,
  remote: string,
  branch: string,
  /** SPEC 16.44: time limit for the cleanup push, in milliseconds. */
  pushTimeoutMs: number,
): Promise<void> {
  // SPEC 16.18: check worktree for tracked file changes.
  const ws = await status(root);
  const trackedDirty = ws.entries.filter((e) => e.code !== '??');
  if (trackedDirty.length > 0) {
    rec.record('batch.cleanup_failed', { reason: 'worktree_dirty' });
    return;
  }

  // Find first base_sha for this batch from journal.
  let firstBaseSha: string | undefined;
  const allRuns = allBatchEvents(root);
  for (const [, events] of allRuns) {
    const selected = events.find((e) => e.event === 'batch.selected' && e.batch_id === batchId);
    if (selected !== undefined && typeof selected.base_sha === 'string') {
      firstBaseSha = selected.base_sha;
      break;
    }
  }

  if (firstBaseSha === undefined) {
    // No base_sha means no run ever started for this batch — nothing to clean.
    return;
  }

  // Collect rescue shas and filter to those in firstBaseSha..HEAD.
  const allRescueShas = collectRescueShas(root, batchId);
  const rescueShasInRange: string[] = [];
  for (const sha of allRescueShas) {
    try {
      const inRange = await isAncestor(root, firstBaseSha, sha);
      if (inRange) {
        rescueShasInRange.push(sha);
      }
    } catch {
      // sha might not exist or other git error — skip.
    }
  }

  // Revert rescue commits newest-first (reverse order). SPEC 16.19.
  const reverted: string[] = [];
  let revertFailed = false;
  if (rescueShasInRange.length > 0) {
    const reversed = [...rescueShasInRange].reverse();
    for (const sha of reversed) {
      try {
        await git(root, ['revert', '--no-commit', sha]);
        reverted.push(sha);
      } catch {
        // SPEC 16.19: conflict — only git revert --abort, no git reset or checkout.
        revertFailed = true;
        try {
          await git(root, ['revert', '--abort']);
        } catch {
          // revert --abort may fail if there's nothing to abort.
        }
        // SPEC 16.19: check if tracked changes remain after abort.
        const postAbortStatus = await status(root);
        const trackedAfterAbort = postAbortStatus.entries.filter((e) => e.code !== '??');
        if (trackedAfterAbort.length > 0) {
          rec.record('batch.cleanup_failed', { reason: 'abort_left_changes' });
          return;
        }
        rec.record('batch.cleanup_failed', { reason: `revert_conflict: ${sha}` });
        break;
      }
    }
  }

  // SPEC 16.18 step 2: remove acceptance tests if they exist.
  const acceptancePath = join('test', 'acceptance', batchId);
  const absAcceptancePath = join(root, acceptancePath);
  let removedAcceptance = false;
  if (existsSync(absAcceptancePath)) {
    rmSync(absAcceptancePath, { recursive: true, force: true });
    // Stage the removal in the index (files are already deleted from worktree).
    await git(root, ['rm', '-r', '--cached', '--ignore-unmatch', '--', acceptancePath]);
    removedAcceptance = true;
  }

  // SPEC 16.19: nothing reverted AND no acceptance tests → no commit/push/event.
  const hasRevertedChanges = !revertFailed && reverted.length > 0;
  if (!hasRevertedChanges && !removedAcceptance) {
    return;
  }

  // Check if there are actual staged changes to commit.
  const stagedOutput = await git(root, ['diff', '--cached', '--name-only']);
  if (stagedOutput.trim() === '') {
    return;
  }

  // SPEC 16.19: commit staged changes directly — git revert --no-commit already
  // staged the revert diffs in the index, and git rm staged acceptance deletion.
  // Using r2Commit (which calls git add) would fail for files that the revert
  // removed from both index and worktree, so we commit the index as-is.
  const subject = `progress: ${batchId} cleanup`;
  await git(root, ['commit', '-m', subject]);
  const cleanupSha = await revParse(root, 'HEAD');
  rec.record('r2.commit', { sha: cleanupSha, subject });
  // Push cleanup commit; verdict.pushed / verdict.push_failed.
  try {
    await push(root, remote, branch, pushTimeoutMs);
    rec.record('verdict.pushed', { sha: cleanupSha, remote, branch });
  } catch (pushError) {
    rec.record('verdict.push_failed', {
      sha: cleanupSha,
      error: message(pushError),
    });
  }

  rec.record('batch.cleanup', {
    reverted: revertFailed ? [] : reverted,
    removed_acceptance: removedAcceptance,
    commit: cleanupSha,
  });
}

// ---------------------------------------------------------------------------
// Queue mode: --continue (SPEC 12.2)
// ---------------------------------------------------------------------------

export interface QueueContext {
  root: string;
  runner: AgentRunner;
  fetch: FetchLike;
  remote: string;
  now: () => Date;
  err?: (text: string) => void;
  /** Maximum batches to run; undefined = no limit (SPEC 12.2 --max). */
  max?: number;
  /** Test hook: override for worker wall-clock signal. */
  workerSignal?: AbortSignal;
  clock?: Clock;
  ladderDelay?: (ms: number) => Promise<void>;
  livenessIntervalMs?: number;
  livenessNow?: () => number;
  livenessSetTimer?: (cb: () => void, ms: number) => ReturnType<typeof setTimeout>;
  livenessFingerprint?: (root: string) => Promise<string>;
  /** SPEC 14.1: injectable disk-free reader for preflight. */
  diskFreeMb?: (root: string) => number;
  /** Test hook: overrides the tester step's abort signal (SPEC 16.14). */
  testerSignal?: AbortSignal;
  /** Test hook: injectable red-check function for the tester step (SPEC 16.14). */
  redCheck?: RedCheckFn;
  /** SPEC 16.18: injectable delay for api_error retry wait; defaults to real setTimeout. */
  retryDelay?: (ms: number) => Promise<void>;
}

export interface QueueOutcome {
  /** Combined exit code: 0 for exhausted/limit, 20 for blocked/fix_max/escalated, 30 for paused. */
  exitCode: number;
  /** Why the queue stopped. */
  reason: string;
  /** Batches that ran (in order), each with its run_id and verdict (SPEC 12.2 v03-b04-fix). */
  batches: { batch_id: string; run_id: string; verdict: string }[];
  /** SPEC 12.3: how many times `queue.paused` fired in this --continue session. */
  pausedCount?: number;
}

/**
 * SPEC 12.2: selects the first `pending` batch whose dependencies are all
 * `passed`. Returns the selected batch, plus any that were skipped because
 * their dependencies are not met.
 */
function selectNextBatch(batches: readonly Batch[]): {
  selected: Batch | undefined;
  skipped: { id: string; missing: string[] }[];
} {
  const statusMap = new Map(batches.map((b) => [b.id, b.status]));
  const skipped: { id: string; missing: string[] }[] = [];
  // Batches are already sorted by priority from parseBacklog.
  for (const batch of batches) {
    if (batch.status !== 'pending') continue;
    const missing = batch.depends_on.filter((dep) => statusMap.get(dep) !== 'passed');
    if (missing.length > 0) {
      skipped.push({ id: batch.id, missing });
      continue;
    }
    return { selected: batch, skipped };
  }
  return { selected: undefined, skipped };
}

/** Generates a run_id from a Date, with the given prefix (r- for batch, q- for queue). */
function makeRunId(prefix: string, date: Date): string {
  // Strip non-digits from ISO string: 20261019120000... then take YYYYMMDDHHMMSS (14 chars).
  const digits = date.toISOString().replace(/[^0-9]/g, '');
  // eslint-disable-next-line @typescript-eslint/no-magic-numbers, no-restricted-syntax -- substring bound for YYYYMMDDHHMMSS format, not a threshold
  return RunIdSchema.parse(`${prefix}${digits.slice(0, 14)}`);
}

/**
 * SPEC 12.2: updates docs/backlog.md on disk and records a batch.status event.
 * Used by runQueue for the fix_max escalation path (runBatch handles PASS/BLOCK).
 */
function updateBacklogToDisk(
  root: string,
  batchId: string,
  status: BatchStatus,
  rec: Recorder,
): void {
  const backlogFile = join(root, BACKLOG_RELATIVE_PATH);
  try {
    const text = readFileSync(backlogFile, 'utf8');
    const result = setBatchStatus(text, batchId, status);
    if (result.changed) {
      writeFileSync(backlogFile, result.text);
      rec.record('batch.status', { batch_id: batchId, from: result.from ?? '', to: status });
    } else {
      rec.record('batch.status', { batch_id: batchId, to: 'unchanged' });
    }
  } catch {
    rec.record('batch.status', { batch_id: batchId, to: 'unchanged' });
  }
}

/**
 * SPEC 12.3: checks whether any run of `batchId` recorded a
 * `verdict.downgraded` event with rule=9 (evidence missing). Used by
 * the consecutive rule 9 stop condition: two batches in a row with rule 9
 * downgrades pauses the queue.
 */
function hasBatchRule9Downgrade(root: string, batchId: string): boolean {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return false;
  const journal = createJournal(root);
  for (const dir of readdirSync(runsDir).sort()) {
    if (!RunIdSchema.safeParse(dir).success || !existsSync(join(runsDir, dir, EVENTS_FILE_NAME)))
      continue;
    for (const event of journal.replay(dir)) {
      if (
        event.event === 'verdict.downgraded' &&
        event.batch_id === batchId &&
        event.rule === RULE_EVIDENCE_MISSING
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * SPEC 16.20 / 16.21 (v046-b30): collects ci.resolved head_sha values from
 * runs (excluding `excludeRunId`) where the batch had a verdict.downgraded
 * rule=9 event.  Used to detect "rule 9 same head" repeated failure: when
 * this run's ci.resolved head_sha matches a prior rule 9 downgrade, CI
 * cannot produce a different outcome for the same sha.
 */
function findRule9CiHeadShas(root: string, batchId: string, excludeRunId?: string): string[] {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return [];
  const journal = createJournal(root);
  const headShas: string[] = [];
  for (const dir of readdirSync(runsDir).sort()) {
    if (!RunIdSchema.safeParse(dir).success || !existsSync(join(runsDir, dir, EVENTS_FILE_NAME)))
      continue;
    if (dir.startsWith('q-')) continue;
    if (dir === excludeRunId) continue;
    const events = journal.replay(dir);
    const batchEvents = events.filter((e) => e.batch_id === batchId);
    const hasRule9 = batchEvents.some(
      (e) => e.event === 'verdict.downgraded' && e.rule === RULE_EVIDENCE_MISSING,
    );
    if (!hasRule9) continue;
    const ciResolved = batchEvents.findLast((e) => e.event === 'ci.resolved');
    if (ciResolved !== undefined && typeof ciResolved.head_sha === 'string') {
      headShas.push(ciResolved.head_sha);
    }
  }
  return headShas;
}

/**
 * SPEC 16.21 (v046-b30): reads the ci.resolved head_sha from a specific run's
 * journal events for the given batch. Returns undefined when no ci.resolved
 * event exists (e.g. the run never reached CI evidence collection).
 */
function findRunCiResolvedHeadSha(
  root: string,
  runId: string,
  batchId: string,
): string | undefined {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  const eventsPath = join(runsDir, runId, EVENTS_FILE_NAME);
  if (!existsSync(eventsPath)) return undefined;
  const journal = createJournal(root);
  const events = journal.replay(runId);
  const batchEvents = events.filter((e) => e.batch_id === batchId);
  const ciResolved = batchEvents.findLast((e) => e.event === 'ci.resolved');
  if (ciResolved !== undefined && typeof ciResolved.head_sha === 'string') {
    return ciResolved.head_sha;
  }
  return undefined;
}

/**
 * SPEC 12.3 / 13.14: checks whether `batch.retried` (rule 1) has already been
 * recorded for a given batch across all journal runs. Returns true if the
 * batch has been retried at least once for rule 1 specifically.
 * SPEC 13.14: only events with `rule: 1` count; interrupt retries (cause: interrupted)
 * are independent.
 */
function hasBatchRetried(root: string, batchId: string): boolean {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return false;
  const journal = createJournal(root);
  for (const dir of readdirSync(runsDir).sort()) {
    if (!RunIdSchema.safeParse(dir).success || !existsSync(join(runsDir, dir, EVENTS_FILE_NAME)))
      continue;
    for (const event of journal.replay(dir)) {
      if (
        event.event === 'batch.retried' &&
        event.batch_id === batchId &&
        event.rule === RULE_UNPARSEABLE
      ) {
        return true;
      }
    }
  }
  return false;
}

/** Runs batches in --continue mode (SPEC 12.2). */
export async function runQueue(ctx: QueueContext): Promise<QueueOutcome> {
  const { root } = ctx;
  const config = loadConfig(root);
  const batchesRun: { batch_id: string; run_id: string; verdict: string }[] = [];

  // Queue-level journal for batch.skipped / batch.status / queue.finished events.
  // Uses a dedicated run_id distinct from individual batch runs.
  const queueRunId = makeRunId('q-', ctx.now());
  const queueJournal = createJournal(root);
  const queueRec = new Recorder(queueJournal, queueRunId, undefined, ctx.now);

  // Ensure the queue run directory exists.
  mkdirSync(join(root, RUNS_RELATIVE_DIR, queueRunId), { recursive: true });

  // SPEC 14.1: preflight check before selecting the first batch (no --smoke).
  // Single-batch mode does not auto-check.
  const preflightResult = await runPreflight({
    root,
    remote: ctx.remote,
    config,
    ...(ctx.diskFreeMb !== undefined ? { diskFreeMb: ctx.diskFreeMb } : {}),
  });
  queueRec.record('queue.preflight', {
    ok: preflightResult.ok,
    checks: preflightResult.checks.map((c) => ({
      name: c.name,
      ok: c.ok,
      ...(c.detail !== undefined ? { detail: c.detail } : {}),
    })),
  });
  if (!preflightResult.ok) {
    const failedItems = preflightResult.checks
      .filter((c) => !c.ok)
      .map((c) => c.name)
      .join(', ');
    ctx.err?.(`preflight failed: ${failedItems}\n`);
    queueRec.record('queue.finished', {
      reason: 'preflight_failed',
      batches: [],
      paused_count: 0,
    });
    return { exitCode: EXIT_CODES.ERROR, reason: 'preflight_failed', batches: [], pausedCount: 0 };
  }

  let currentBatchId: string | undefined;

  // SPEC 12.3: track queue.paused count for this --continue session.
  let pausedCount = 0;

  // SPEC 16.36 (v046-b59): batches that PASSed with `test_gaps` as the only
  // unsatisfied gate condition. They are not paused on the spot; the queue keeps
  // going and their `queue.paused` is recorded right before `queue.finished`.
  // Scoped to this queue run's memory only.
  const pendingTestGaps: { batch_id: string; reasons: string[] }[] = [];

  /**
   * SPEC 16.36 (v046-b59): records one `queue.paused` per pending `test_gaps`
   * batch (with the reasons captured at that time), then `queue.finished`.
   */
  const finishQueue = (reason: string, exitCode: number): QueueOutcome => {
    for (const pending of pendingTestGaps) {
      queueRec.record('queue.paused', { batch_id: pending.batch_id, reasons: pending.reasons });
      pausedCount++;
    }
    pendingTestGaps.length = 0;
    queueRec.record('queue.finished', {
      reason,
      batches: batchesRun,
      paused_count: pausedCount,
    });
    return { exitCode, reason, batches: batchesRun, pausedCount };
  };

  // SPEC 12.3: track whether the previous batch had a verdict.downgraded rule=9,
  // for the "consecutive two batches" stop condition.
  let prevBatchRule9Downgraded = false;

  // SPEC 12.2 (v03-b04-fix): in-memory FIX counter per batch, scoped to this
  // --continue session. Does NOT scan historical runs (countBatchFinished removed).
  const fixCounts = new Map<string, number>();

  // SPEC 13.14: in-memory set of batches that have already had an interrupt retry
  // in this --continue session. At most one interrupt retry per batch per session.
  const interruptRetried = new Set<string>();

  // SPEC 12.2 (v03-b04-fix): tracks what the next batch run's "why" should be
  // for the queue.batch_started event.
  let nextWhy = 'new';

  // Loop until queue is exhausted, blocked, or --max reached.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- intentional infinite loop; exits via return
  while (true) {
    // Reload backlog each iteration to see status changes from previous batch.
    const batches = loadBacklog(root);
    const { selected, skipped } = selectNextBatch(batches);
    for (const s of skipped) {
      queueRec.record('batch.skipped', { batch_id: s.id, missing: s.missing });
    }

    if (selected === undefined) {
      // Nothing eligible: exhausted or all remaining are blocked.
      const reason = skipped.length > 0 ? 'exhausted' : 'exhausted';
      // SPEC 16.36 (v046-b59): pending test_gaps turns the end reason into paused.
      if (pendingTestGaps.length > 0) {
        return finishQueue('paused', EXIT_CODES.PAUSED);
      }
      return finishQueue(reason, EXIT_CODES.PASS);
    }

    currentBatchId = selected.id;
    const runId = makeRunId('r-', ctx.now());

    // SPEC 12.2 (v03-b04-fix): record queue.batch_started before launching.
    const history = await batchHistory(root, currentBatchId);
    queueRec.record('queue.batch_started', {
      batch_run_id: runId,
      batch_id: currentBatchId,
      attempt: history.attempt,
      why: nextWhy,
    });
    nextWhy = 'new'; // reset for next iteration

    const outcome = await runBatch({
      root,
      batchId: currentBatchId,
      runId,
      runner: ctx.runner,
      fetch: ctx.fetch,
      remote: ctx.remote,
      now: ctx.now,
      err: ctx.err,
      updateBacklogStatus: true,
      ...(ctx.workerSignal === undefined ? {} : { workerSignal: ctx.workerSignal }),
      ...(ctx.clock === undefined ? {} : { clock: ctx.clock }),
      ...(ctx.ladderDelay === undefined ? {} : { ladderDelay: ctx.ladderDelay }),
      ...(ctx.livenessIntervalMs === undefined
        ? {}
        : { livenessIntervalMs: ctx.livenessIntervalMs }),
      ...(ctx.livenessNow === undefined ? {} : { livenessNow: ctx.livenessNow }),
      ...(ctx.livenessSetTimer === undefined ? {} : { livenessSetTimer: ctx.livenessSetTimer }),
      ...(ctx.livenessFingerprint === undefined
        ? {}
        : { livenessFingerprint: ctx.livenessFingerprint }),
      ...(ctx.testerSignal === undefined ? {} : { testerSignal: ctx.testerSignal }),
      ...(ctx.redCheck === undefined ? {} : { redCheck: ctx.redCheck }),
    });
    batchesRun.push({ batch_id: currentBatchId, run_id: runId, verdict: outcome.final });

    // SPEC 14.1: audit_mismatch stops the queue regardless of the verdict.
    // The batch itself ran to completion (verdict/progress committed); only the queue stops.
    if (outcome.auditResult === 'mismatch') {
      pausedCount++;
      queueRec.record('queue.paused', { batch_id: currentBatchId, reasons: ['audit_mismatch'] });
      return finishQueue('paused', EXIT_CODES.PAUSED);
    }

    if (outcome.final === 'PASS') {
      // SPEC 12.3: gate decision — check seven conditions before continuing.
      const gateInput: GateInput = {
        downgraded: outcome.decision?.downgraded === true,
        claimMismatches: outcome.decision?.mismatches.length ?? 0,
        ciConclusion: outcome.evidence?.ci_conclusion ?? 'unknown',
        ciBranchMatched: outcome.evidence?.ci_branch_matched ?? null,
        depsDiffCount: outcome.evidence?.deps_diff.length ?? 0,
        specDiffLines: outcome.evidence?.spec_diff_lines ?? 0,
        gapsCount: outcome.gaps?.length ?? 0,
        testGapsCount: outcome.testGaps?.length ?? 0,
      };
      const gate = gateDecision(gateInput);

      // SPEC 16.36 (v046-b59): when `test_gaps` is the only unsatisfied condition,
      // the batch still counts as passed and the queue continues; its pause is
      // recorded at queue end. No `queue.gate_passed` (the gate did not open).
      const onlyTestGaps = gate.reasons.length === 1 && gate.reasons[0] === 'test_gaps';
      if (onlyTestGaps) {
        pendingTestGaps.push({ batch_id: currentBatchId, reasons: [...gate.reasons] });
      } else if (!gate.pass) {
        // SPEC 12.3: stop but PASS stands. Backlog status is already 'passed'.
        pausedCount++;
        queueRec.record('queue.paused', { batch_id: currentBatchId, reasons: gate.reasons });
        return finishQueue('paused', EXIT_CODES.PAUSED);
      }

      // SPEC 13.14: record queue.gate_passed when all six gate conditions are met.
      // SPEC 16.36: a test_gaps-only result did not open the gate.
      if (!onlyTestGaps) {
        queueRec.record('queue.gate_passed', {
          batch_id: currentBatchId,
          batch_run_id: runId,
        });
      }

      // SPEC 12.3: rule 9 consecutive check. Scan the journal for verdict.downgraded
      // rule=9 events for this batch (may have occurred in a prior FIX attempt, not
      // necessarily the current PASS run). If both this batch and the previous batch
      // had rule 9, pause the queue.
      const thisBatchHadRule9 = hasBatchRule9Downgrade(root, currentBatchId);
      if (thisBatchHadRule9 && prevBatchRule9Downgraded) {
        pausedCount++;
        queueRec.record('queue.paused', {
          batch_id: currentBatchId,
          reasons: ['rule9_twice'],
        });
        return finishQueue('paused', EXIT_CODES.PAUSED);
      }

      prevBatchRule9Downgraded = thisBatchHadRule9;

      // SPEC 14.14: --max counts only PASS verdicts, not total runs.
      // FIX retries, rule 1 retries, and interrupt retries do not count.
      const passedCount = batchesRun.filter((b) => b.verdict === 'PASS').length;
      if (ctx.max !== undefined && passedCount >= ctx.max) {
        // SPEC 16.36 (v046-b59): pending test_gaps turns limit into paused.
        if (pendingTestGaps.length > 0) {
          return finishQueue('paused', EXIT_CODES.PAUSED);
        }
        return finishQueue('limit', EXIT_CODES.PASS);
      }
      continue;
    }

    if (outcome.final === 'BLOCK') {
      // SPEC 12.3: rule 1 auto-retry — if BLOCK is due to rule 1 (unparseable verdict)
      // and this batch has not been retried for rule 1 before, retry once.
      if (outcome.decision?.rule === RULE_UNPARSEABLE) {
        if (!hasBatchRetried(root, currentBatchId)) {
          queueRec.record('batch.retried', { batch_id: currentBatchId, rule: RULE_UNPARSEABLE });
          // Don't count against batchesRun for --max (it's the same batch).
          // Remove it from batchesRun so the retry is transparent.
          batchesRun.pop();
          // SPEC 12.3: runBatch set the backlog status to 'blocked' for the BLOCK
          // verdict, but rule 1 retry means the batch should be retried. Reset the
          // status to 'pending' so selectNextBatch picks it up again.
          updateBacklogToDisk(root, currentBatchId, 'pending', queueRec);
          try {
            await r2Commit(
              root,
              `progress: ${currentBatchId} rule1_retry`,
              [BACKLOG_RELATIVE_PATH],
              queueRec,
            );
          } catch {
            // Best effort: the status was written to disk even if commit fails.
          }
          nextWhy = 'rule1_retry';
          continue;
        }
        // Second rule 1 BLOCK: fall through to normal BLOCK handling.
      }

      // SPEC 13.14 / 16.18: interrupt auto-retry — escalation path with worker_stop_reason
      // in { idling, stalled, wallclock, api_error } gets one automatic retry per batch per session.
      const INTERRUPT_STOP_REASONS: ReadonlySet<string> = new Set([
        'idling',
        'stalled',
        'wallclock',
        'api_error',
      ]);
      if (
        outcome.escalation !== undefined &&
        outcome.workerStopReason !== undefined &&
        INTERRUPT_STOP_REASONS.has(outcome.workerStopReason) &&
        !interruptRetried.has(currentBatchId)
      ) {
        interruptRetried.add(currentBatchId);
        // SPEC 16.18 / 16.21 (v046-b30): api_error waits api_retry_wait_secs
        // before retrying and always records waited_secs (even when 0);
        // other interrupt causes don't wait and don't carry waited_secs.
        let waitedSecs: number | undefined;
        if (outcome.workerStopReason === 'api_error') {
          const waitMs = config.limits.api_retry_wait_secs * MS_PER_SECOND;
          const delayFn = ctx.retryDelay ?? realDelay;
          await delayFn(waitMs);
          waitedSecs = config.limits.api_retry_wait_secs;
        }
        queueRec.record('batch.retried', {
          batch_id: currentBatchId,
          cause: 'interrupted',
          stop_reason: outcome.workerStopReason,
          ...(waitedSecs !== undefined ? { waited_secs: waitedSecs } : {}),
        });
        // Don't count against batchesRun for --max (it's the same batch).
        batchesRun.pop();
        // Reset backlog to 'pending' so selectNextBatch picks it up again.
        updateBacklogToDisk(root, currentBatchId, 'pending', queueRec);
        try {
          await r2Commit(
            root,
            `progress: ${currentBatchId} interrupt_retry`,
            [BACKLOG_RELATIVE_PATH],
            queueRec,
          );
        } catch {
          // Best effort: the status was written to disk even if commit fails.
        }
        nextWhy = 'interrupt_retry';
        continue;
      }

      // BLOCK or escalation: stop.
      // Status already updated to 'blocked' inside runBatch when updateBacklogStatus=true.
      // SPEC 16.18: cleanup rescue commits and acceptance tests before finishing.
      await batchCleanup(
        root,
        currentBatchId,
        queueRec,
        ctx.remote,
        config.ci.expected_branch,
        config.limits.push_timeout_secs * MS_PER_SECOND,
      );
      return finishQueue('blocked', EXIT_CODES.BLOCK);
    }

    // SPEC 13.9: FIX with evidence_unavailable cause → don't rerun, don't count fix_max,
    // don't change backlog status. Record escalated + queue.finished, exit 20.
    if (outcome.evidenceUnavailableCause !== undefined) {
      queueRec.record('escalated', {
        reason: 'evidence_unavailable',
        batch_id: currentBatchId,
        detail: outcome.evidenceUnavailableCause,
      });
      ctx.err?.(outcome.evidenceUnavailableCause + '\n');
      return finishQueue('evidence_unavailable', EXIT_CODES.BLOCK);
    }

    // SPEC 16.21 (v046-b30): rule 9 same head_sha — only look at this run's
    // ci.resolved head_sha.  If a prior run of this batch had rule 9 with the
    // same head_sha, the worker produced no new commits and CI cannot change.
    // `escalated` carries this run's head_sha (not the prior one).
    if (outcome.decision?.downgraded === true && outcome.decision.rule === RULE_EVIDENCE_MISSING) {
      const currentHeadSha = findRunCiResolvedHeadSha(root, runId, currentBatchId);
      const priorRule9Shas = findRule9CiHeadShas(root, currentBatchId, runId);
      if (currentHeadSha !== undefined && priorRule9Shas.includes(currentHeadSha)) {
        const headSha = currentHeadSha;
        queueRec.record('escalated', {
          reason: 'rule9_same_head',
          batch_id: currentBatchId,
          head_sha: headSha,
        });
        updateBacklogToDisk(root, currentBatchId, 'blocked', queueRec);
        try {
          await r2Commit(
            root,
            `progress: ${currentBatchId} rule9_same_head`,
            [BACKLOG_RELATIVE_PATH],
            queueRec,
          );
        } catch {
          // Best effort: the status was written to disk even if commit fails.
        }
        // SPEC 16.20: push per SPEC 12.1; on failure record verdict.push_failed.
        try {
          await push(
            root,
            ctx.remote,
            config.ci.expected_branch,
            config.limits.push_timeout_secs * MS_PER_SECOND,
          );
          const pushSha = await revParse(root, 'HEAD');
          queueRec.record('verdict.pushed', {
            sha: pushSha,
            remote: ctx.remote,
            branch: config.ci.expected_branch,
          });
        } catch (pushError) {
          queueRec.record('verdict.push_failed', {
            sha: await revParse(root, 'HEAD').catch(() => 'unknown'),
            error: message(pushError),
          });
        }
        // SPEC 16.20: cleanup rescue commits and acceptance tests before finishing.
        await batchCleanup(
          root,
          currentBatchId,
          queueRec,
          ctx.remote,
          config.ci.expected_branch,
          config.limits.push_timeout_secs * MS_PER_SECOND,
        );
        return finishQueue('rule9_same_head', EXIT_CODES.BLOCK);
      }
    }

    // SPEC 12.2 (v03-b04-fix): FIX → check fix_max using in-memory counter.
    // Only counts FIX verdicts within this --continue session, not all history.
    const currentFixes = (fixCounts.get(currentBatchId) ?? 0) + 1;
    fixCounts.set(currentBatchId, currentFixes);
    if (currentFixes <= config.limits.fix_max) {
      // Rerun the same batch (attempt will increment via batchHistory).
      nextWhy = 'fix_retry';
      continue;
    }
    // Exceeded fix_max: escalate → update status to blocked and stop.
    updateBacklogToDisk(root, currentBatchId, 'blocked', queueRec);
    try {
      await r2Commit(
        root,
        `progress: ${currentBatchId} fix_max`,
        [BACKLOG_RELATIVE_PATH],
        queueRec,
      );
    } catch {
      // Best effort: the status was written to disk even if commit fails.
    }
    // SPEC 13.10 (v04-b07): push the fix_max commit per SPEC 12.1;
    // on failure record verdict.push_failed, on success verdict.pushed.
    try {
      await push(
        root,
        ctx.remote,
        config.ci.expected_branch,
        config.limits.push_timeout_secs * MS_PER_SECOND,
      );
      const pushSha = await revParse(root, 'HEAD');
      queueRec.record('verdict.pushed', {
        sha: pushSha,
        remote: ctx.remote,
        branch: config.ci.expected_branch,
      });
    } catch (pushError) {
      queueRec.record('verdict.push_failed', {
        sha: await revParse(root, 'HEAD').catch(() => 'unknown'),
        error: message(pushError),
      });
    }
    queueRec.record('escalated', { reason: 'fix_max', batch_id: currentBatchId });
    // SPEC 16.18: cleanup rescue commits and acceptance tests before finishing.
    await batchCleanup(
      root,
      currentBatchId,
      queueRec,
      ctx.remote,
      config.ci.expected_branch,
      config.limits.push_timeout_secs * MS_PER_SECOND,
    );
    return finishQueue('fix_max', EXIT_CODES.BLOCK);
  }
}
