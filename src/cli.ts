#!/usr/bin/env node
// Collie CLI (SPEC 5): init / run <batch_id> / show <batch_id>.
// `main` takes its collaborators as arguments so tests drive it with the fake
// runner and a fetch double; only the entry point at the bottom touches the
// real process.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FakeRunner } from './runner/fake.js';
import { REVIEWER_MANUAL } from './roles/reviewer.js';
import { TESTER_MANUAL } from './roles/tester.js';
import { WORKER_MANUAL } from './roles/worker.js';
import { Command, CommanderError } from 'commander';
import { BACKLOG_RELATIVE_PATH, loadBacklog } from './backlog.js';
import { loadConfig } from './config.js';
import { queryCi, type Clock, type FetchLike } from './ci.js';
import { CONFIG_RELATIVE_PATH, parseConfig } from './config.js';
import { git } from './git.js';
import { createJournal, EVENTS_FILE_NAME, RUNS_RELATIVE_DIR } from './journal.js';
import {
  EXIT_CODES,
  readEnvelope,
  readCiTokenChecked,
  REVIEWER_STREAM_FILE_NAME,
  auditReviewerTools,
  runBatch,
  runQueue,
} from './run.js';
import { ClaudeRunner } from './runner/claude.js';
import type { AgentRunner } from './runner/index.js';
import type { RedCheckFn } from './acceptance.js';
import { RunIdSchema, type Event } from './schema/index.js';
import {
  buildStatus,
  formatReport,
  formatStatus,
  formatTimeline,
  formatVersionSummary,
  formatWhy,
  loadRuns,
  projectReport,
  projectTimeline,
  projectVersionSummary,
  projectWhy,
  type RunData,
} from './view.js';
import { DEFAULT_INTERVAL_SECS, watch } from './watch.js';
import { formatPreflight, runPreflight } from './preflight.js';
import { notify } from './notify.js';
import { follow } from './follow.js';

/** How `collie run` obtains its runner (SPEC 5: default is the real one). */
export type RunnerChoice =
  { kind: 'injected'; runner: AgentRunner | undefined } | { kind: 'claude' } | { kind: 'fake' };

export interface CliDeps {
  cwd: string;
  /** 'injected' lets tests supply a runner; the CLI entry point chooses between claude and fake. */
  runner: RunnerChoice | AgentRunner | undefined;
  fetch: FetchLike;
  now: () => Date;
  out: (text: string) => void;
  err: (text: string) => void;
  /** Git remote checked for "pushed". */
  remote?: string;
  /** Test hook: overrides the worker's wall-clock signal (disables internal wallclock timer). */
  workerSignal?: AbortSignal;
  /** Test hook: time source for the CI wait. */
  clock?: Clock;
  /** Test hook: injected delay for signal ladder grace periods (SPEC 11.6). */
  ladderDelay?: (ms: number) => Promise<void>;
  /** Test hook: override liveness monitor check interval (ms). */
  livenessIntervalMs?: number;
  /** Test hook: injected monotonic clock for the liveness monitor (SPEC 11.5). */
  livenessNow?: () => number;
  /** Test hook: injected timer for the liveness monitor (SPEC 11.5). */
  livenessSetTimer?: (cb: () => void, ms: number) => ReturnType<typeof setTimeout>;
  /** Test hook: injected fingerprint function for the liveness monitor (SPEC 11.5, v02-b04-fix). */
  livenessFingerprint?: (root: string) => Promise<string>;
  /** Test hook: injected sleep for `collie watch` (SPEC 13.5). */
  watchSleep?: (ms: number) => Promise<void>;
  /** SPEC 14.1: injectable disk-free reader (MB) for preflight. */
  diskFreeMb?: (root: string) => number;
  /** SPEC 14.33: injectable monotonic clock (ms) for preflight runner timing. */
  preflightNow?: () => number;
  /** Test hook: overrides the tester step's abort signal (SPEC 16.14). */
  testerSignal?: AbortSignal;
  /** Test hook: injectable red-check function for the tester step (SPEC 16.14). */
  redCheck?: RedCheckFn;
  /** SPEC 16.18: injectable delay for api_error retry wait; forwarded to QueueContext. */
  retryDelay?: (ms: number) => Promise<void>;
  /** Test hook: directory the three handbooks are copied from by `collie init` (SPEC 16.50). */
  manualsDir?: string;
}

const COLLIE_ROOT = join(import.meta.dirname, '..');
const TEMPLATE = join(COLLIE_ROOT, 'templates', 'collie.toml');
/** Handbooks the three roles read as system prompts; `collie init` copies them (SPEC 16.50). */
const MANUALS = [WORKER_MANUAL, TESTER_MANUAL, REVIEWER_MANUAL] as const;
const ISO_SECONDS = /^(?<y>\d{4})-(?<mo>\d{2})-(?<d>\d{2})T(?<h>\d{2}):(?<mi>\d{2}):(?<s>\d{2})/;
const GITIGNORE_ENTRIES = [
  '.collie/runs/',
  '.collie/heartbeat.json',
  '.collie/github-token',
  '.collie/follow.json',
];
const GITHUB_SSH = /^git@github\.com:(?<path>[^\s]+?)(?:\.git)?$/;
const GITHUB_HTTPS = /^https:\/\/github\.com\/(?<path>[^\s]+?)(?:\.git)?\/?$/;

function tomlString(value: string): string {
  return JSON.stringify(value);
}

/** run_id from the clock, e.g. r-20261019114606 (SPEC 13.17 path-safe, no dash between date and time). */
export function runIdAt(date: Date): string {
  const t = ISO_SECONDS.exec(date.toISOString())?.groups;
  if (t === undefined) throw new Error(`unexpected timestamp ${date.toISOString()}`);
  return RunIdSchema.parse(
    `r-${t.y ?? ''}${t.mo ?? ''}${t.d ?? ''}${t.h ?? ''}${t.mi ?? ''}${t.s ?? ''}`,
  );
}

async function originUrl(cwd: string): Promise<string | undefined> {
  try {
    const url = (await git(cwd, ['remote', 'get-url', 'origin'])).trim();
    const path = GITHUB_SSH.exec(url)?.groups?.path ?? GITHUB_HTTPS.exec(url)?.groups?.path;
    return path === undefined ? undefined : `https://github.com/${path}`;
  } catch {
    return undefined;
  }
}

async function init(
  deps: CliDeps,
  opts: { name?: string; repo?: string; force?: boolean },
): Promise<number> {
  // SPEC 16.50: every handbook must be present before anything is written.
  const manualsDir = deps.manualsDir ?? COLLIE_ROOT;
  const absent = MANUALS.filter((m) => !existsSync(join(manualsDir, m)));
  if (absent.length > 0) {
    for (const m of absent) deps.err(`missing handbook ${m} in ${manualsDir}\n`);
    return EXIT_CODES.ERROR;
  }
  const target = join(deps.cwd, CONFIG_RELATIVE_PATH);
  if (existsSync(target) && opts.force !== true) {
    deps.err(`${CONFIG_RELATIVE_PATH} already exists; use --force to overwrite\n`);
    return EXIT_CODES.ERROR;
  }
  const repo = opts.repo ?? (await originUrl(deps.cwd));
  if (repo === undefined) {
    deps.err('cannot derive a GitHub repository URL from remote "origin"; pass --repo <url>\n');
    return EXIT_CODES.ERROR;
  }
  const name = opts.name ?? basename(deps.cwd);
  const text = readFileSync(TEMPLATE, 'utf8')
    .replace('"{{name}}"', tomlString(name))
    .replace('"{{repo}}"', tomlString(repo));
  parseConfig(text, CONFIG_RELATIVE_PATH);

  mkdirSync(join(deps.cwd, '.collie', 'batches'), { recursive: true });
  writeFileSync(target, text);
  const gitignore = join(deps.cwd, '.gitignore');
  const existing = existsSync(gitignore) ? readFileSync(gitignore, 'utf8') : '';
  const lines = new Set(existing.split('\n').map((l) => l.trim()));
  const missing = GITIGNORE_ENTRIES.filter((e) => !lines.has(e));
  if (missing.length > 0) {
    const sep = existing === '' || existing.endsWith('\n') ? '' : '\n';
    writeFileSync(gitignore, `${existing}${sep}${missing.join('\n')}\n`);
  }
  deps.out(`created ${CONFIG_RELATIVE_PATH} for ${name} (${repo})\n`);
  // SPEC 16.50: an existing handbook is never touched, --force only covers the config.
  for (const m of MANUALS) {
    const dest = join(deps.cwd, m);
    if (existsSync(dest)) {
      deps.out(`left ${m} (already exists)\n`);
    } else {
      copyFileSync(join(manualsDir, m), dest);
      deps.out(`created ${m}\n`);
    }
  }
  return EXIT_CODES.PASS;
}

/** Resolves a runner choice; the real runner reads its configuration when constructed. */
export function resolveRunner(
  choice: RunnerChoice | AgentRunner | undefined,
  root: string,
): AgentRunner | undefined {
  if (choice === undefined) return undefined;
  if ('run' in choice) return choice;
  switch (choice.kind) {
    case 'injected':
      return choice.runner;
    case 'fake':
      // No scripted scenes, so every run fails loudly: the FakeRunner contract.
      return new FakeRunner([]);
    case 'claude':
      return new ClaudeRunner(loadConfig(root));
  }
}

async function run(
  deps: CliDeps,
  batchId: string,
  runnerChoice?: RunnerChoice | AgentRunner,
): Promise<number> {
  const runner = resolveRunner(runnerChoice ?? deps.runner, deps.cwd);
  if (runner === undefined) {
    deps.err('no agent runner is available\n');
    return EXIT_CODES.ERROR;
  }
  // SPEC 13.9: fail before issuing task when token_file is configured but unreadable.
  try {
    readCiTokenChecked(loadConfig(deps.cwd), deps.cwd);
  } catch (error) {
    deps.err(`${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_CODES.ERROR;
  }
  const runId = runIdAt(deps.now());
  const outcome = await runBatch({
    root: deps.cwd,
    batchId,
    runId,
    runner,
    fetch: deps.fetch,
    remote: deps.remote ?? 'origin',
    now: deps.now,
    err: deps.err,
    ...(deps.workerSignal === undefined ? {} : { workerSignal: deps.workerSignal }),
    ...(deps.clock === undefined ? {} : { clock: deps.clock }),
    ...(deps.ladderDelay === undefined ? {} : { ladderDelay: deps.ladderDelay }),
    ...(deps.livenessIntervalMs === undefined
      ? {}
      : { livenessIntervalMs: deps.livenessIntervalMs }),
    ...(deps.livenessNow === undefined ? {} : { livenessNow: deps.livenessNow }),
    ...(deps.livenessSetTimer === undefined ? {} : { livenessSetTimer: deps.livenessSetTimer }),
    ...(deps.livenessFingerprint === undefined
      ? {}
      : { livenessFingerprint: deps.livenessFingerprint }),
    ...(deps.testerSignal === undefined ? {} : { testerSignal: deps.testerSignal }),
    ...(deps.redCheck === undefined ? {} : { redCheck: deps.redCheck }),
  });
  // SPEC 4.3 (v03-b03-fix): escalation path (RULE_ESCALATED=0) does not prefix
  // the summary with "rule N:"; the decision.reason already has the full message.
  const how =
    outcome.decision === undefined
      ? (outcome.escalation ?? '')
      : outcome.decision.rule === 0
        ? outcome.decision.reason
        : `rule ${String(outcome.decision.rule)}: ${outcome.decision.reason}`;
  // SPEC 13.9: single-batch mode adds the evidence_unavailable cause to the summary.
  const causeSuffix =
    outcome.evidenceUnavailableCause !== undefined
      ? ` [evidence_unavailable: ${outcome.evidenceUnavailableCause}]`
      : '';
  deps.out(`${batchId} ${runId}: ${outcome.final} (${how})${causeSuffix}\n`);
  return outcome.exitCode;
}

/**
 * SPEC 12.2: --continue mode. Runs pending batches from the backlog in
 * priority order until exhausted, blocked, fix_max exceeded, or --max reached.
 */
async function runContinue(
  deps: CliDeps,
  runnerChoice?: RunnerChoice,
  max?: number,
): Promise<number> {
  const runner = resolveRunner(runnerChoice ?? deps.runner, deps.cwd);
  if (runner === undefined) {
    deps.err('no agent runner is available\n');
    return EXIT_CODES.ERROR;
  }
  // SPEC 13.9: fail before issuing any task when token_file is configured but unreadable.
  try {
    readCiTokenChecked(loadConfig(deps.cwd), deps.cwd);
  } catch (error) {
    deps.err(`${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_CODES.ERROR;
  }
  const outcome = await runQueue({
    root: deps.cwd,
    runner,
    fetch: deps.fetch,
    remote: deps.remote ?? 'origin',
    now: deps.now,
    err: deps.err,
    ...(max === undefined ? {} : { max }),
    ...(deps.workerSignal === undefined ? {} : { workerSignal: deps.workerSignal }),
    ...(deps.clock === undefined ? {} : { clock: deps.clock }),
    ...(deps.ladderDelay === undefined ? {} : { ladderDelay: deps.ladderDelay }),
    ...(deps.livenessIntervalMs === undefined
      ? {}
      : { livenessIntervalMs: deps.livenessIntervalMs }),
    ...(deps.livenessNow === undefined ? {} : { livenessNow: deps.livenessNow }),
    ...(deps.livenessSetTimer === undefined ? {} : { livenessSetTimer: deps.livenessSetTimer }),
    ...(deps.livenessFingerprint === undefined
      ? {}
      : { livenessFingerprint: deps.livenessFingerprint }),
    ...(deps.diskFreeMb === undefined ? {} : { diskFreeMb: deps.diskFreeMb }),
    ...(deps.testerSignal === undefined ? {} : { testerSignal: deps.testerSignal }),
    ...(deps.redCheck === undefined ? {} : { redCheck: deps.redCheck }),
    ...(deps.retryDelay === undefined ? {} : { retryDelay: deps.retryDelay }),
  });
  const batchSummary =
    outcome.batches.map((b) => `${b.batch_id}:${b.verdict}`).join(', ') || 'none';
  deps.out(`queue: ${outcome.reason} (batches: ${batchSummary})\n`);
  return outcome.exitCode;
}

/** Events of every run that touched `batchId`, oldest run first. */
function batchEvents(root: string, batchId: string): Event[] {
  const runsDir = join(root, RUNS_RELATIVE_DIR);
  if (!existsSync(runsDir)) return [];
  const journal = createJournal(root);
  return readdirSync(runsDir)
    .filter(
      (runId) =>
        RunIdSchema.safeParse(runId).success && existsSync(join(runsDir, runId, EVENTS_FILE_NAME)),
    )
    .sort()
    .flatMap((runId) => journal.replay(runId))
    .filter((e) => e.batch_id === batchId);
}

/** Event fields shown as an indented block under the event line, not inline. */
const BLOCK_FIELDS = new Set(['final_text']);

function describeEvent(event: Event): string {
  const { ts, run_id: runId, event: type } = event;
  const shown = new Set(['ts', 'run_id', 'batch_id', 'event']);
  const fields = Object.entries(event).filter(([k, v]) => !shown.has(k) && v !== undefined);
  const detail = fields
    .filter(([k]) => !BLOCK_FIELDS.has(k))
    .map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(' ');
  const blocks = fields
    .filter(([k]) => BLOCK_FIELDS.has(k))
    .map(([k, v]) => {
      const text = typeof v === 'string' ? v : JSON.stringify(v);
      return `\n    ${k}:\n${text
        .split('\n')
        .map((line) => `      ${line}`)
        .join('\n')}`;
    })
    .join('');
  return `${ts} ${runId} ${type}${detail === '' ? '' : ` ${detail}`}${blocks}`;
}

function section(title: string, body: string | undefined): string {
  return `== ${title} ==\n${body === undefined ? '(none)\n' : body.endsWith('\n') ? body : `${body}\n`}\n`;
}

/** Interrupt-related event types for the 中断链 section (SPEC 11.7, 11.8). */
const INTERRUPT_EVENT_TYPES: ReadonlySet<string> = new Set([
  'run.orphaned',
  'worker.rescued',
  'worker.resumed',
]);

/**
 * Builds the 中断链 (interrupt chain) for `collie show` output.
 * Groups run.orphaned / worker.rescued / worker.resumed events by run_id,
 * returns undefined when no interruptions exist (SPEC 11.7).
 */
function interruptChain(events: Event[]): string | undefined {
  const filtered = events.filter((e) => INTERRUPT_EVENT_TYPES.has(e.event));
  if (filtered.length === 0) return undefined;

  // Group by run_id, preserving chronological order.
  const groups = new Map<string, Event[]>();
  for (const e of filtered) {
    const list = groups.get(e.run_id) ?? [];
    list.push(e);
    groups.set(e.run_id, list);
  }

  const lines: string[] = [];
  for (const [runId, runEvents] of groups) {
    const resumed = runEvents.find((e) => e.event === 'worker.resumed');
    const attemptLabel =
      typeof resumed?.attempt === 'number' ? ` (attempt ${String(resumed.attempt)})` : '';
    lines.push(`${runId}${attemptLabel}:`);
    for (const e of runEvents) {
      lines.push(`  ${describeEvent(e)}`);
    }
  }
  return lines.join('\n');
}

/**
 * SPEC 12.2 (v03-b04-fix): `collie show --queue <q-run_id>` prints the queue
 * run's event timeline from its journal. Shows batch_started, batch.skipped,
 * queue.paused, queue.finished, escalated, and other queue-level events.
 */
function showQueue(deps: CliDeps, qRunId: string): number {
  const runsDir = join(deps.cwd, RUNS_RELATIVE_DIR);
  const journalDir = join(runsDir, qRunId);
  if (!existsSync(journalDir) || !existsSync(join(journalDir, EVENTS_FILE_NAME))) {
    deps.err(`no journal found for queue run ${qRunId}\n`);
    return EXIT_CODES.ERROR;
  }
  const journal = createJournal(deps.cwd);
  const events = journal.replay(qRunId);
  if (events.length === 0) {
    deps.out(`queue ${qRunId}: (no events)\n`);
    return EXIT_CODES.PASS;
  }
  deps.out(section(`queue ${qRunId} timeline`, events.map(describeEvent).join('\n')));
  return EXIT_CODES.PASS;
}

function show(deps: CliDeps, batchId: string): number {
  const batch = loadBacklog(deps.cwd).find((b) => b.id === batchId);
  if (batch === undefined) {
    deps.err(`batch ${batchId} is not in docs/backlog.md\n`);
    return EXIT_CODES.ERROR;
  }
  // SPEC 3.2: the parsed form is the only form in which commands may be run.
  const commands = batch.acceptance
    .map(
      (a, i) =>
        `${String(i + 1)}. ${a.desc} (expect ${a.expect === 'exit_zero' ? 'exit 0' : JSON.stringify(a.expect)})\n   ${a.cmd}`,
    )
    .join('\n');
  deps.out(
    section(
      `${batch.id} ${batch.title} [${batch.status}]`,
      `acceptance commands (parsed, run these verbatim):\n${commands}`,
    ),
  );

  // SPEC 16.11: show scenarios and interfaces after acceptance commands, when present.
  if (batch.scenarios !== undefined && batch.scenarios.length > 0) {
    const scenarioLines = batch.scenarios
      .map((s) => `  ${s.id} [${s.kind === 'new' ? '新' : '保持'}] ${s.text}`)
      .join('\n');
    deps.out(section('scenarios', scenarioLines));
  }
  if (batch.interfaces !== undefined && batch.interfaces.length > 0) {
    const interfaceLines = batch.interfaces.map((iface) => `  - ${iface}`).join('\n');
    deps.out(section('interfaces', interfaceLines));
  }
  deps.out(section('task.md', readEnvelope(deps.cwd, batchId, 'task.md')));
  deps.out(section('report.md', readEnvelope(deps.cwd, batchId, 'report.md')));
  deps.out(section('verdict.md', readEnvelope(deps.cwd, batchId, 'verdict.md')));
  const events = batchEvents(deps.cwd, batchId);
  deps.out(
    section(
      'decision trail (events.ndjson)',
      events.length === 0 ? undefined : events.map(describeEvent).join('\n'),
    ),
  );

  // 中断链 (SPEC 11.7, 11.8): show interrupt events grouped by attempt.
  // Omitted when no interruptions exist.
  const chain = interruptChain(events);
  if (chain !== undefined) {
    deps.out(section('中断链', chain));
  }

  // tool.denied summary (SPEC 3.6 v03-b03-fix2): count and list denied commands.
  const denied = events.filter((e) => e.event === 'tool.denied');
  if (denied.length > 0) {
    const lines = denied.map((e) => `  ${typeof e.command === 'string' ? e.command : '(unknown)'}`);
    deps.out(section(`tool.denied (${String(denied.length)})`, lines.join('\n')));
  }

  return EXIT_CODES.PASS;
}

const SMOKE_PROMPT = 'Reply with the single word ok.';
const SMOKE_MAX_TURNS = 1;

/**
 * Smoke-test the configured runner (SPEC v02-b04-fix4, SPEC 13.9). Fires a
 * single turn with no tools and a trivial prompt. Does NOT write journal or
 * touch batches. After the runner passes, queries CI with the token to verify
 * connectivity (SPEC 13.9).
 */
async function smoke(deps: CliDeps, runnerChoice?: RunnerChoice): Promise<number> {
  const runner = resolveRunner(runnerChoice ?? deps.runner, deps.cwd);
  if (runner === undefined) {
    deps.err('no agent runner is available\n');
    return EXIT_CODES.ERROR;
  }
  // SPEC 13.9: check token_file before calling runner (avoid spending model credits).
  let config: ReturnType<typeof loadConfig>;
  try {
    config = loadConfig(deps.cwd);
  } catch (error) {
    deps.err(`collie: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_CODES.ERROR;
  }
  let ciToken: string | undefined;
  try {
    ciToken = readCiTokenChecked(config, deps.cwd);
  } catch (error) {
    deps.err(`${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_CODES.ERROR;
  }
  try {
    const result = await runner.run({
      role: 'worker',
      prompt: SMOKE_PROMPT,
      systemPrompt: '',
      allowedTools: [],
      cwd: deps.cwd,
      maxTurns: SMOKE_MAX_TURNS,
    });
    // SPEC 14.33: non-zero exit code → fail, skip CI.
    if (result.exitCode !== 0) {
      const parts = [`exitCode=${String(result.exitCode)}`];
      if (result.stopReason !== undefined) parts.push(`stopReason=${result.stopReason}`);
      deps.err(`smoke failed: ${parts.join(' ')}\n`);
      return EXIT_CODES.ERROR;
    }
    const parts = [`smoke ok: exitCode=${String(result.exitCode)}`];
    if (result.sessionId !== undefined) parts.push(`sessionId=${result.sessionId}`);
    if (result.usage !== undefined) parts.push(`usage=${JSON.stringify(result.usage)}`);
    deps.out(`${parts.join(' ')}\n`);
  } catch (error) {
    deps.err(`smoke failed: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_CODES.ERROR;
  }
  // SPEC 13.9: after runner passes, use token to query CI for current HEAD.
  if (ciToken !== undefined) {
    try {
      const headSha = (await git(deps.cwd, ['rev-parse', 'HEAD'])).trim();
      await queryCi(
        {
          repo: config.project.repo,
          sha: headSha,
          expectedBranch: config.ci.expected_branch,
          token: ciToken,
        },
        deps.fetch,
      );
      deps.out('ci ok\n');
    } catch (error) {
      // SPEC 13.9: request failure → exit 1, print reason (not the token).
      deps.err(
        `smoke ci check failed: ${error instanceof Error ? error.message : String(error)}\n`,
      );
      return EXIT_CODES.ERROR;
    }
  }
  return EXIT_CODES.PASS;
}

/* eslint-disable no-restricted-syntax, @typescript-eslint/no-magic-numbers -- audit-specific exit codes (SPEC 11.2 v03-b02) */
/** Exit codes for `collie audit` (SPEC 11.2 v03-b02). */
export const AUDIT_EXIT = { MATCH: 0, MISMATCH: 1, NO_DATA: 2 } as const;
/* eslint-enable no-restricted-syntax, @typescript-eslint/no-magic-numbers */

/* eslint-disable no-restricted-syntax, @typescript-eslint/no-magic-numbers -- why-specific exit codes (SPEC 13.4) */
/** Exit codes for `collie why` (SPEC 13.4). */
export const WHY_EXIT = { HAS_DATA: 0, NOT_IN_BACKLOG: 1, NO_JOURNAL: 2 } as const;
/* eslint-enable no-restricted-syntax, @typescript-eslint/no-magic-numbers */

/* eslint-disable no-restricted-syntax, @typescript-eslint/no-magic-numbers -- report-specific exit codes (SPEC 14.2) */
/** Exit codes for `collie report` (SPEC 14.2). */
export const REPORT_EXIT = { HAS_DATA: 0, NO_QUEUE_DATA: 2 } as const;
/* eslint-enable no-restricted-syntax, @typescript-eslint/no-magic-numbers */

/**
 * `collie audit <run_id>`: reads reviewer.stream.ndjson, extracts the init
 * message's tool list, compares it with the reviewer whitelist from config.
 * Exit 0 = match, 1 = mismatch (prints diff), 2 = no stream or no init.
 * SPEC 14.1: now uses the shared auditReviewerTools function.
 */
function audit(deps: CliDeps, runId: string): number {
  const config = loadConfig(deps.cwd);
  const result = auditReviewerTools(root(deps), runId, [...config.agent.reviewer.allowed_tools]);

  if (result === undefined) {
    deps.err(`no reviewer in run ${runId} (escalation path or worker crash); nothing to audit\n`);
    return AUDIT_EXIT.NO_DATA;
  }

  if (result.outcome === 'no_init') {
    deps.err(`no init message found in ${REVIEWER_STREAM_FILE_NAME} for run ${runId}\n`);
    return AUDIT_EXIT.NO_DATA;
  }

  if (result.outcome === 'match') {
    deps.out(`audit ${runId}: tools match reviewer whitelist\n`);
    return AUDIT_EXIT.MATCH;
  }

  // mismatch
  const parts: string[] = [];
  if (result.extra.length > 0) parts.push(`extra: ${result.extra.join(', ')}`);
  if (result.missing.length > 0) parts.push(`missing: ${result.missing.join(', ')}`);
  deps.err(`audit ${runId}: tools mismatch (${parts.join('; ')})\n`);
  return AUDIT_EXIT.MISMATCH;
}

/** Shorthand to avoid renaming `deps.cwd` everywhere. */
function root(deps: CliDeps): string {
  return deps.cwd;
}

/**
 * SPEC 16.28: shared backlog loader for status / why / report.
 * - `docs/backlog.md` does not exist → return empty array (no error).
 * - exists but loadBacklog throws → return `{ error: message }`.
 * - success → return the parsed batches.
 */
function tryLoadBacklog(
  cwd: string,
): { ok: true; batches: ReturnType<typeof loadBacklog> } | { ok: false; error: string } {
  if (!existsSync(join(cwd, BACKLOG_RELATIVE_PATH))) {
    return { ok: true, batches: [] };
  }
  try {
    return { ok: true, batches: loadBacklog(cwd) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * SPEC 13.2: `collie status [--json]`. Three sections: current, queue, last queue run.
 * No journal at all → text prints "no runs recorded", JSON still outputs same structure (SPEC 13.13).
 */
function status(deps: CliDeps, json: boolean): number {
  // SPEC 16.28: read backlog up front; file-exists-but-broken → exit 1.
  const backlogResult = tryLoadBacklog(deps.cwd);
  if (!backlogResult.ok) {
    deps.err(`collie: ${backlogResult.error}\n`);
    return EXIT_CODES.ERROR;
  }

  const runDataList = loadRuns(deps.cwd);

  // SPEC 13.13: text mode prints "no runs recorded" for empty; --json always outputs same structure.
  if (runDataList.length === 0 && !json) {
    deps.out('no runs recorded\n');
    return EXIT_CODES.PASS;
  }

  const batches = backlogResult.batches;
  const view = buildStatus(runDataList, batches, deps.now());
  if (json) {
    // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/no-magic-numbers -- standard JSON indent
    deps.out(JSON.stringify(view, null, 2) + '\n');
  } else {
    deps.out(formatStatus(view));
  }
  return EXIT_CODES.PASS;
}

/**
 * SPEC 13.3: `collie timeline [--since <date>] [--batch <prefix>] [--by version] [--json]`.
 * Project timeline: time-ordered nodes. No journal → text "no runs recorded", JSON [] (SPEC 13.13).
 */
function timeline(
  deps: CliDeps,
  opts: { since?: string; batch?: string; by?: string; json?: boolean },
): number {
  const runDataList = loadRuns(deps.cwd);
  if (runDataList.length === 0) {
    if (opts.json === true) {
      deps.out('[]\n');
    } else {
      deps.out('no runs recorded\n');
    }
    return EXIT_CODES.PASS;
  }

  let nodes = projectTimeline(runDataList);

  // Apply --since filter.
  if (opts.since !== undefined) {
    const sinceDate = opts.since;
    nodes = nodes.filter((n) => n.ts >= sinceDate);
  }

  // Apply --batch filter (prefix match on batchId).
  if (opts.batch !== undefined) {
    const prefix = opts.batch;
    nodes = nodes.filter((n) => n.batchId?.startsWith(prefix) === true);
  }

  if (opts.by === 'version') {
    const summaries = projectVersionSummary(nodes);
    if (opts.json === true) {
      // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/no-magic-numbers -- standard JSON indent
      deps.out(JSON.stringify(summaries, null, 2) + '\n');
    } else {
      deps.out(formatVersionSummary(summaries));
    }
  } else {
    if (opts.json === true) {
      // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/no-magic-numbers -- standard JSON indent
      deps.out(JSON.stringify(nodes, null, 2) + '\n');
    } else {
      deps.out(formatTimeline(nodes));
    }
  }
  return EXIT_CODES.PASS;
}

/**
 * SPEC 13.4: `collie why <batch_id> [--attempt <n>] [--json]`.
 * Evidence chain per attempt. Only reads journal, does not call model or read envelopes.
 * Exit 0 = data, 1 = not in backlog, 2 = in backlog but no journal.
 */
function why(deps: CliDeps, batchId: string, opts: { attempt?: number; json?: boolean }): number {
  // SPEC 16.28: read backlog up front; file-exists-but-broken → exit 1.
  const backlogResult = tryLoadBacklog(deps.cwd);
  if (!backlogResult.ok) {
    deps.err(`collie: ${backlogResult.error}\n`);
    return EXIT_CODES.ERROR;
  }

  // Check if batch is in backlog.
  const inBacklog = backlogResult.batches.some((b) => b.id === batchId);
  if (!inBacklog) {
    deps.err(`batch ${batchId} is not in docs/backlog.md\n`);
    return WHY_EXIT.NOT_IN_BACKLOG;
  }

  // Load runs and project.
  const runDataList = loadRuns(deps.cwd);
  const proj = projectWhy(runDataList, batchId, opts.attempt);
  if (proj === null) {
    deps.err(`batch ${batchId} is in backlog but has no journal data on this machine\n`);
    return WHY_EXIT.NO_JOURNAL;
  }

  if (opts.json === true) {
    // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/no-magic-numbers -- standard JSON indent
    deps.out(JSON.stringify(proj, null, 2) + '\n');
  } else {
    deps.out(formatWhy(proj));
  }
  return WHY_EXIT.HAS_DATA;
}

/**
 * SPEC 14.2: `collie report [--queue <q_run_id>] [--json]`.
 * Markdown report of a queue run printed to stdout. Read-only: no files written.
 * Exit 0 = data; 2 = no queue journal on this machine.
 */
function report(deps: CliDeps, opts: { queue?: string; json?: boolean }): number {
  // SPEC 16.28: read backlog up front; file-exists-but-broken → exit 1.
  const backlogResult = tryLoadBacklog(deps.cwd);
  if (!backlogResult.ok) {
    deps.err(`collie: ${backlogResult.error}\n`);
    return EXIT_CODES.ERROR;
  }

  const runDataList = loadRuns(deps.cwd);

  // Find the target queue run.
  const queueRuns = runDataList.filter(
    (r): r is RunData & { status: 'ok' } => r.status === 'ok' && r.runId.startsWith('q-'),
  );

  let targetRun: (RunData & { status: 'ok' }) | undefined;
  if (opts.queue !== undefined) {
    targetRun = queueRuns.find((r) => r.runId === opts.queue);
    if (targetRun === undefined) {
      deps.err(`no journal found for queue run ${opts.queue}\n`);
      return REPORT_EXIT.NO_QUEUE_DATA;
    }
  } else {
    // Default: most recent queue run.
    targetRun = queueRuns[queueRuns.length - 1];
    if (targetRun === undefined) {
      deps.err('no queue runs found on this machine\n');
      return REPORT_EXIT.NO_QUEUE_DATA;
    }
  }

  const proj = projectReport(runDataList, targetRun.events, targetRun.runId);

  if (opts.json === true) {
    // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/no-magic-numbers -- standard JSON indent
    deps.out(JSON.stringify(proj, null, 2) + '\n');
    return REPORT_EXIT.HAS_DATA;
  }

  // §5: why text for each batch
  const whyTexts = new Map<string, string>();
  for (const bid of proj.batchIds) {
    const whyProj = projectWhy(runDataList, bid);
    if (whyProj !== null) {
      whyTexts.set(bid, formatWhy(whyProj));
    }
  }

  // §6: show --queue equivalent (reuse describeEvent via showQueue-like logic)
  const queueTimelineLines = targetRun.events.map(describeEvent).join('\n');

  // §7: queue remaining from backlog
  const batches = backlogResult.batches;
  const pendingBatches = batches.filter((b) => b.status === 'pending');
  const blockedBatches = batches.filter((b) => b.status === 'blocked');
  const remainingParts: string[] = [];
  if (pendingBatches.length > 0) {
    remainingParts.push(`pending: ${pendingBatches.map((b) => b.id).join(', ')}`);
  }
  if (blockedBatches.length > 0) {
    remainingParts.push(`blocked: ${blockedBatches.map((b) => b.id).join(', ')}`);
  }
  const queueRemainingText = remainingParts.length > 0 ? remainingParts.join('\n') : '(none)';

  deps.out(formatReport(proj, whyTexts, queueTimelineLines, queueRemainingText));
  return REPORT_EXIT.HAS_DATA;
}

/** Real elapsed-time sleep for `collie watch` (SPEC 13.5); tests inject one. */
const realSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * SPEC 13.5: `collie watch [--once] [--interval <secs>] [--timeout <secs>]`.
 * Wiring only; the loop lives in src/watch.ts. Read-only: no journal writes,
 * no heartbeat, no signals.
 */
async function watchCommand(
  deps: CliDeps,
  opts: { once?: boolean; interval?: number; timeout?: number },
): Promise<number> {
  const intervalSecs = opts.interval ?? DEFAULT_INTERVAL_SECS;
  if (!Number.isFinite(intervalSecs) || intervalSecs <= 0) {
    deps.err('--interval must be a positive number of seconds\n');
    return EXIT_CODES.ERROR;
  }
  const timeoutSecs = opts.timeout;
  if (timeoutSecs !== undefined && (!Number.isFinite(timeoutSecs) || timeoutSecs <= 0)) {
    deps.err('--timeout must be a positive number of seconds\n');
    return EXIT_CODES.ERROR;
  }
  let stallSecs: number;
  try {
    stallSecs = loadConfig(deps.cwd).limits.stall_secs;
  } catch (error) {
    deps.err(`collie: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_CODES.ERROR;
  }
  return watch({
    root: deps.cwd,
    once: opts.once === true,
    intervalSecs,
    timeoutSecs: timeoutSecs ?? null,
    stallSecs,
    now: deps.now,
    sleep: deps.watchSleep ?? realSleep,
    load: loadRuns,
    out: deps.out,
  });
}

/** Parses argv (without node and script) and runs one command; resolves with the exit code. */
export async function main(argv: readonly string[], deps: CliDeps): Promise<number> {
  let code: number = EXIT_CODES.ERROR;
  const program = new Command('collie')
    .description('Glue between agents and engineering (SPEC 1.2)')
    .exitOverride()
    .configureOutput({ writeOut: deps.out, writeErr: deps.err });

  program
    .command('init')
    .description('create .collie/ and collie.toml from the template')
    .option('--name <name>', 'project name (default: directory name)')
    .option('--repo <url>', 'GitHub repository URL (default: from remote origin)')
    .option('--force', 'overwrite an existing collie.toml')
    .action(async (opts: { name?: string; repo?: string; force?: boolean }) => {
      code = await init(deps, opts);
    });
  program
    .command('run')
    .description(
      'run one batch: worker -> reviewer -> arbiter (exit 0 PASS / 10 FIX / 20 BLOCK / 30 paused / 1 error)',
    )
    .argument('[batch_id]', 'specific batch to run (omit with --continue for queue mode)')
    .option('--runner <kind>', 'agent runner: claude (default) or fake')
    .option('--continue', 'queue mode: run pending batches by priority until blocked or exhausted')
    .option('--max <n>', 'max batches to run in --continue mode', parseInt)
    .action(
      async (
        batchId: string | undefined,
        opts: { runner?: string; continue?: boolean; max?: number },
      ) => {
        const kind = opts.runner;
        if (kind !== undefined && kind !== 'claude' && kind !== 'fake') {
          deps.err(`unknown runner ${JSON.stringify(kind)}; use claude or fake\n`);
          code = EXIT_CODES.ERROR;
          return;
        }

        if (opts.continue === true) {
          if (batchId !== undefined) {
            deps.err('--continue does not take a batch_id argument\n');
            code = EXIT_CODES.ERROR;
            return;
          }
          code = await runContinue(deps, kind === undefined ? undefined : { kind }, opts.max);
          return;
        }

        if (batchId === undefined) {
          deps.err('batch_id is required (or use --continue for queue mode)\n');
          code = EXIT_CODES.ERROR;
          return;
        }
        // Without the flag, the runner the caller wired in (the real one from the entry point).
        code = await run(deps, batchId, kind === undefined ? undefined : { kind });
      },
    );
  program
    .command('show')
    .description('print task / report / verdict and the decision trail of a batch')
    .argument('[batch_id]', 'batch id to show (required unless --queue is used)')
    .option('--queue <q_run_id>', 'show queue run timeline instead of batch details')
    .action((batchId: string | undefined, opts: { queue?: string }) => {
      if (opts.queue !== undefined) {
        code = showQueue(deps, opts.queue);
        return;
      }
      if (batchId === undefined) {
        deps.err('batch_id is required (or use --queue <q-run_id>)\n');
        code = EXIT_CODES.ERROR;
        return;
      }
      code = show(deps, batchId);
    });
  program
    .command('smoke')
    .description(
      'smoke-test the configured runner: maxTurns 1, no tools, prompt "Reply with the single word ok."',
    )
    .option('--runner <kind>', 'agent runner: claude (default) or fake')
    .action(async (opts: { runner?: string }) => {
      const kind = opts.runner;
      if (kind !== undefined && kind !== 'claude' && kind !== 'fake') {
        deps.err(`unknown runner ${JSON.stringify(kind)}; use claude or fake\n`);
        code = EXIT_CODES.ERROR;
        return;
      }
      code = await smoke(deps, kind === undefined ? undefined : { kind });
    });
  program
    .command('audit')
    .description(
      'check that the reviewer init message tools match the whitelist (exit 0 match / 1 mismatch / 2 no data)',
    )
    .argument('<run_id>')
    .action((runId: string) => {
      code = audit(deps, runId);
    });
  program
    .command('status')
    .description('show current run, queue state, and last queue run (SPEC 13.2)')
    .option('--json', 'output as JSON')
    .action((opts: { json?: boolean }) => {
      code = status(deps, opts.json === true);
    });
  program
    .command('timeline')
    .description('project timeline: time-ordered nodes for batches, runs, queues (SPEC 13.3)')
    .option('--since <date>', 'show only nodes at or after this ISO date')
    .option('--batch <prefix>', 'filter nodes by batch_id prefix')
    .option('--by <mode>', 'group mode: "version" to summarise by version prefix')
    .option('--json', 'output as JSON')
    .action((opts: { since?: string; batch?: string; by?: string; json?: boolean }) => {
      code = timeline(deps, opts);
    });
  program
    .command('watch')
    .description('follow the running journal live, one line per new event (SPEC 13.5)')
    .option('--once', 'print the current frame and exit')
    .option('--interval <secs>', 'polling interval in seconds', parseInt)
    .option('--timeout <secs>', 'exit 0 after this many seconds', parseInt)
    .action(async (opts: { once?: boolean; interval?: number; timeout?: number }) => {
      code = await watchCommand(deps, opts);
    });
  program
    .command('why')
    .description('evidence chain per attempt for a batch (SPEC 13.4)')
    .argument('<batch_id>')
    .option('--attempt <n>', 'show only the given attempt number', parseInt)
    .option('--json', 'output as JSON')
    .action((batchId: string, opts: { attempt?: number; json?: boolean }) => {
      code = why(deps, batchId, opts);
    });
  program
    .command('report')
    .description('markdown report of a queue run (SPEC 14.2)')
    .option('--queue <q_run_id>', 'specific queue run (default: most recent)')
    .option('--json', 'output as JSON')
    .action((opts: { queue?: string; json?: boolean }) => {
      code = report(deps, opts);
    });
  program
    .command('preflight')
    .description('check environment readiness: worktree, remote, token, disk (SPEC 14.1)')
    .option('--smoke', 'also test runner and CI connectivity')
    .option('--json', 'output as JSON')
    .option('--runner <kind>', 'agent runner: claude (default) or fake')
    .action(async (opts: { smoke?: boolean; json?: boolean; runner?: string }) => {
      let config: ReturnType<typeof loadConfig>;
      try {
        config = loadConfig(deps.cwd);
      } catch (error) {
        deps.err(`collie: ${error instanceof Error ? error.message : String(error)}\n`);
        code = EXIT_CODES.ERROR;
        return;
      }
      const smokeOpts =
        opts.smoke === true
          ? (() => {
              const kind = opts.runner;
              if (kind !== undefined && kind !== 'claude' && kind !== 'fake') {
                deps.err(`unknown runner ${JSON.stringify(kind)}; use claude or fake\n`);
                return null; // signal error
              }
              const choice: RunnerChoice | AgentRunner | undefined =
                kind === 'fake' && deps.runner !== undefined
                  ? deps.runner
                  : kind === 'claude' || kind === 'fake'
                    ? { kind }
                    : deps.runner;
              const runner = resolveRunner(choice, deps.cwd);
              if (runner === undefined) {
                deps.err('no agent runner is available\n');
                return null;
              }
              return { runner, fetch: deps.fetch };
            })()
          : undefined;
      if (smokeOpts === null) {
        code = EXIT_CODES.ERROR;
        return;
      }
      const result = await runPreflight({
        root: deps.cwd,
        remote: deps.remote ?? 'origin',
        config,
        ...(deps.diskFreeMb === undefined ? {} : { diskFreeMb: deps.diskFreeMb }),
        ...(deps.preflightNow === undefined ? {} : { now: deps.preflightNow }),
        ...(smokeOpts === undefined ? {} : { smoke: smokeOpts }),
      });
      if (opts.json === true) {
        // eslint-disable-next-line no-restricted-syntax, @typescript-eslint/no-magic-numbers -- standard JSON indent
        deps.out(JSON.stringify(result, null, 2) + '\n');
      } else {
        deps.out(formatPreflight(result));
      }
      code = result.ok ? EXIT_CODES.PASS : EXIT_CODES.ERROR;
    });
  program
    .command('notify')
    .description('send a text notification via configured webhook (SPEC 14.3)')
    .argument('<text>', 'notification text')
    .action(async (text: string) => {
      let config: ReturnType<typeof loadConfig>;
      try {
        config = loadConfig(deps.cwd);
      } catch {
        // No config at all → skip.
        deps.out('skipped (no webhook)\n');
        code = EXIT_CODES.PASS;
        return;
      }
      const result = await notify(text, config, deps.cwd, deps.fetch);
      if (result === 'sent') {
        deps.out('sent\n');
        code = EXIT_CODES.PASS;
      } else if (result === 'skipped') {
        deps.out('skipped (no webhook)\n');
        code = EXIT_CODES.PASS;
      } else {
        // result starts with 'failed: '
        deps.out(`${result}\n`);
        code = EXIT_CODES.ERROR;
      }
    });

  program
    .command('follow')
    .description('loop: pull, read docs/ops/next.md, decide, execute (SPEC 14.4)')
    .option('--once', 'run one iteration and exit')
    .option('--dry-run', 'print the action but do not execute anything')
    .option('--interval <secs>', 'polling interval in seconds', parseInt)
    .option('--timeout <secs>', 'exit 0 after this many seconds', parseInt)
    .action(
      async (opts: { once?: boolean; dryRun?: boolean; interval?: number; timeout?: number }) => {
        code = await follow({
          root: deps.cwd,
          once: opts.once,
          dryRun: opts.dryRun,
          intervalSecs: opts.interval,
          timeoutSecs: opts.timeout,
          out: deps.out,
        });
      },
    );

  try {
    await program.parseAsync([...argv], { from: 'user' });
  } catch (error) {
    if (error instanceof CommanderError) {
      // --help and --version exit 0; usage errors are Collie errors.
      return error.exitCode === 0 ? 0 : EXIT_CODES.ERROR;
    }
    deps.err(`collie: ${error instanceof Error ? error.message : String(error)}\n`);
    return EXIT_CODES.ERROR;
  }
  return code;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  // `collie show x | head` closes stdout early; that is not an error.
  process.stdout.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EPIPE') throw error;
  });
  const [, , ...args] = process.argv;
  void main(args, {
    cwd: process.cwd(),
    runner: { kind: 'claude' },
    fetch: (url, init) => fetch(url, init),
    now: () => new Date(),
    out: (t) => process.stdout.write(t),
    err: (t) => process.stderr.write(t),
  }).then((code) => {
    process.exitCode = code;
  });
}
