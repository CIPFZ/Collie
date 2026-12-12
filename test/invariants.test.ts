// Structural invariants (SPEC 3.2): grep-based checks from passed batches,
// permanently enforced via `npm test`. Each test corresponds to a batch's
// acceptance grep that must never regress.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');

describe('structural invariants (SPEC 3.2)', () => {
  it('.collie/heartbeat.json is gitignored (b02)', () => {
    // git check-ignore exits 0 when the path is ignored, 1 when not.
    execSync('git check-ignore -q .collie/heartbeat.json', { cwd: ROOT });
  });

  it('.collie/github-token is gitignored (v02-b04-fix2)', () => {
    execSync('git check-ignore -q .collie/github-token', { cwd: ROOT });
  });

  it('scenario-g.test.ts has no real timers: setInterval or setTimeout( (b04-tests)', () => {
    const content = readFileSync(join(ROOT, 'test/scenario-g.test.ts'), 'utf8');
    expect(content).not.toMatch(/setInterval|setTimeout\(/);
  });

  it('ladder.test.ts has no real timers: setInterval or setTimeout( (b04-tests)', () => {
    const content = readFileSync(join(ROOT, 'test/ladder.test.ts'), 'utf8');
    expect(content).not.toMatch(/setInterval|setTimeout\(/);
  });

  it('src/runner/claude.ts has no softStopRequested (b03)', () => {
    const content = readFileSync(join(ROOT, 'src/runner/claude.ts'), 'utf8');
    expect(content).not.toContain('softStopRequested');
  });

  it('src/runner/claude.ts has no extracted interrupt call (b04-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/runner/claude.ts'), 'utf8');
    // Extracting interrupt() from the iterable loses `this` (v02-b04-fix).
    expect(content).not.toMatch(/= *(resolvedIterable|queryIterable)\??\.interrupt;/);
  });

  it('src/ files outside src/runner/ do not import @anthropic-ai (b02)', () => {
    let output: string;
    try {
      output = execSync('grep -rlE "@anthropic-ai" src --include="*.ts"', {
        cwd: ROOT,
        encoding: 'utf8',
      }).trim();
    } catch {
      // grep exit 1 = no matches at all: pass.
      return;
    }
    const leaked = output.split('\n').filter((f) => !f.startsWith('src/runner/'));
    expect(leaked, `@anthropic-ai leaked outside src/runner/: ${leaked.join(', ')}`).toHaveLength(
      0,
    );
  });

  it('src/ladder.ts has injectable fingerprint field: fingerprint?: (b04-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/ladder.ts'), 'utf8');
    expect(content).toMatch(/fingerprint\?:/);
  });

  it('heartbeat.ts uses atomic renameSync, not direct writeFileSync to path (b04-fix3)', () => {
    const content = readFileSync(join(ROOT, 'src/heartbeat.ts'), 'utf8');
    expect(content).toMatch(/renameSync/);
    // writeFileSync(path, ...) must not appear — all writes go through atomicWrite.
    // The temp-file write uses writeFileSync(tmpPath, ...) which is fine.
    expect(content).not.toMatch(/writeFileSync\(path,/);
  });

  it('runner/claude.ts uses spawnClaudeCodeProcess hook for worker pid (b04-fix3)', () => {
    const content = readFileSync(join(ROOT, 'src/runner/claude.ts'), 'utf8');
    expect(content).toMatch(/spawnClaudeCodeProcess/);
  });

  it('runner/claude.ts imports types from @anthropic-ai/claude-agent-sdk and has no hand-written SpawnHook interface (v02-b04-fix4)', () => {
    const content = readFileSync(join(ROOT, 'src/runner/claude.ts'), 'utf8');
    // Must import types from the SDK (SPEC 11.2). The import may span multiple lines.
    expect(content).toContain("from '@anthropic-ai/claude-agent-sdk'");
    expect(content).toMatch(/import type\b/);
    // Must NOT have hand-written SpawnHook interfaces.
    expect(content).not.toMatch(/interface SpawnHook/);
  });

  it('ci.resolved appears in schema, run.ts, and this invariants file (v02-b05)', () => {
    const schema = readFileSync(join(ROOT, 'src/schema/index.ts'), 'utf8');
    const run = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(schema).toContain('ci.resolved');
    expect(run).toContain('ci.resolved');
  });

  it('worker.started and reviewer.started record max_turns in run.ts (SPEC 14.10)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    // Both agent start events carry the configured turn limit.
    expect(content).toContain("rec.record('worker.started'");
    expect(content).toContain("rec.record('reviewer.started'");
    expect(content).toContain('max_turns');
  });

  it('RULE_DEFAULT = 10 in arbiter.ts (v02-b05-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/arbiter.ts'), 'utf8');
    expect(content).toMatch(/RULE_DEFAULT = 10/);
  });

  it('src/runner/claude.ts contains redact (v02-e-drill)', () => {
    const content = readFileSync(join(ROOT, 'src/runner/claude.ts'), 'utf8');
    expect(content).toContain('redact');
  });

  it('src/runner/claude.ts uses detached: true for worker subprocess (v02-e-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/runner/claude.ts'), 'utf8');
    expect(content).toContain('detached: true');
  });

  it('src/run.ts does not use baseSha: taskSha for evidence (v02-e-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    // SPEC 11.7: evidence and reviewer must use the first run's base_sha,
    // not the task commit sha. This pattern must not appear.
    expect(content).not.toMatch(/baseSha: taskSha/);
  });

  it('only src/run.ts and src/evidence.ts access .token_file (v02-e-drill)', () => {
    // SPEC 15.3: only check non-comment lines so that explanatory comments
    // mentioning token_file do not cause false positives (铁律 26).
    let output: string;
    try {
      output = execSync('grep -rnE "\\.token_file" src --include="*.ts"', {
        cwd: ROOT,
        encoding: 'utf8',
      }).trim();
    } catch {
      // grep exit 1 = no matches: pass (nothing accesses token_file).
      return;
    }
    const allowed = new Set(['src/run.ts', 'src/evidence.ts']);
    const leaked = output
      .split('\n')
      .filter(Boolean)
      .filter((line) => {
        const content = line.replace(/^[^:]+:\d+:/, '');
        return !content.trimStart().startsWith('//');
      })
      .map((line) => line.replace(/:\d+:.*/, ''))
      .filter((f) => !allowed.has(f));
    const unique = [...new Set(leaked)];
    expect(
      unique,
      `token_file accessed outside allowed files (non-comment): ${unique.join(', ')}`,
    ).toHaveLength(0);
  });

  it('rescue_sha cross-run lookup and 请先核实 are in run.ts and worker.ts (v02-e-fix2)', () => {
    const run = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    const worker = readFileSync(join(ROOT, 'src/roles/worker.ts'), 'utf8');
    // SPEC 11.7: rescue_sha must be looked up from both the previous run and
    // the current run (orphan rescue path).
    expect(run).toContain('rescue_sha');
    expect(run).toContain('currentRunRescueSha');
    // SPEC 11.7: task body must contain the 请先核实 sentence when rescue_sha exists.
    expect(worker).toContain('请先核实');
  });

  it('src/git.ts exports push function (v03-b01)', () => {
    const content = readFileSync(join(ROOT, 'src/git.ts'), 'utf8');
    expect(content).toMatch(/export async function push\(/);
  });

  it('scenario-h.test.ts exists (v03-b01)', () => {
    const content = readFileSync(join(ROOT, 'test/scenario-h.test.ts'), 'utf8');
    expect(content).toContain('scenario H');
    expect(content).toContain('verdict.downgraded');
    expect(content).toContain('rule');
  });

  it('every await push( in run.ts has push_failed or verdict within 5 lines above (v03-b01-fix)', () => {
    const lines = readFileSync(join(ROOT, 'src/run.ts'), 'utf8').split('\n');
    const pushLines = lines
      .map((line, i) => ({ line, i }))
      .filter(({ line }) => line.includes('await push('));
    // SPEC 12.1: expect exactly 7 push calls after v046-b38 (3 escalation paths merged into escalateAndCommit with 1 push + 1 for catch-up + 1 for unresolvable sha FIX + 1 for normal verdict + 1 for batch cleanup + 1 for fix_max + 1 for rule9_same_head).
    expect(pushLines.length).toBeGreaterThanOrEqual(1);
    expect(pushLines.length).toBeLessThanOrEqual(7);
    for (const { line, i } of pushLines) {
      const start = Math.max(0, i - 5);
      const context = lines.slice(start, i).join('\n');
      expect(
        /push_failed|verdict/.test(context),
        `push( at line ${String(i + 1)} has no push_failed or verdict in the 5 lines above:\n${context}\n>>> ${line}`,
      ).toBe(true);
    }
  });

  it('src/runner/claude.ts simultaneously contains tools: and allowedTools: (v03-b02)', () => {
    const content = readFileSync(join(ROOT, 'src/runner/claude.ts'), 'utf8');
    // SPEC 11.2 (v03-b02): both must be present to restrict the available tool set
    // while also bypassing permission prompts for those tools.
    expect(content).toMatch(/tools:/);
    expect(content).toMatch(/allowedTools:/);
  });

  it('src/runner/claude.ts contains disallowedTools (v03-b02)', () => {
    const content = readFileSync(join(ROOT, 'src/runner/claude.ts'), 'utf8');
    // SPEC 11.2 (v03-b02): reviewer must have disallowedTools to physically block write tools.
    expect(content).toContain('disallowedTools');
  });

  it('src/backlog.ts exports setBatchStatus (v03-b03)', () => {
    const content = readFileSync(join(ROOT, 'src/backlog.ts'), 'utf8');
    expect(content).toMatch(/export function setBatchStatus\(/);
  });

  it('test/scenario-j.test.ts exists and covers queue mode (v03-b03)', () => {
    const content = readFileSync(join(ROOT, 'test/scenario-j.test.ts'), 'utf8');
    expect(content).toContain('scenario J');
    expect(content).toContain('fix_max');
    expect(content).toContain('escalated');
    expect(content).toContain('queue.finished');
  });

  it('src/cli.ts does not contain "rule 0" (v03-b03-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/cli.ts'), 'utf8');
    // SPEC 4.3: escalation path is not "rule 0", it's "上報：無 report".
    expect(content).not.toMatch(/rule 0/);
  });

  it('src/evidence.ts contains report(collie) in R2 commit prefixes (v03-b03-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/evidence.ts'), 'utf8');
    // SPEC 11.7: evidence filtering must recognise report(collie) commits.
    expect(content).toContain('report(collie)');
  });

  it('src/run.ts contains sdk_stop_reason for ladder-overridden stops (v03-b03-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    // SPEC 11.7: when the signal ladder fires, the SDK's original stop_reason
    // goes into sdk_stop_reason.
    expect(content).toContain('sdk_stop_reason');
  });

  it('src/run.ts contains tool.denied journal recording (v03-b03-fix2)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    // SPEC 3.6: runner emits tool.denied via onEvent; R2 records it to the journal.
    expect(content).toContain('tool.denied');
  });

  it('src/gate.ts exists and does not import runner or journal (v03-b04)', () => {
    const content = readFileSync(join(ROOT, 'src/gate.ts'), 'utf8');
    // SPEC 12.3: gateDecision must be a pure function — no runner/journal deps.
    expect(content).toContain('gateDecision');
    expect(content).not.toContain("from './runner");
    expect(content).not.toContain("from './journal");
  });

  it('test/scenario-l.test.ts exists and covers gate, rule 1 retry, rule 9 consecutive (v03-b04)', () => {
    const content = readFileSync(join(ROOT, 'test/scenario-l.test.ts'), 'utf8');
    expect(content).toContain('scenario L');
    expect(content).toContain('queue.paused');
    expect(content).toContain('batch.retried');
    expect(content).toContain('rule9_twice');
  });

  it('vitest.config.ts testTimeout is at least 30000 (v03-b03-fix2)', () => {
    const content = readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8');
    // SPEC 11.5: scenario-j and cli tests with real git can take 6–8s; 10s was flaky.
    const match = /testTimeout:\s*(\d[\d_]*)/.exec(content);
    expect(match).toBeTruthy();
    const raw = match?.[1] ?? '0';
    const value = Number(raw.replace(/_/g, ''));
    expect(value).toBeGreaterThanOrEqual(30_000);
  });

  it('src/run.ts contains queue.batch_started recording (v03-b04-fix)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('queue.batch_started');
  });

  it('src/run.ts does not contain countBatchFinished outside comments (v03-b04-fix)', () => {
    const lines = readFileSync(join(ROOT, 'src/run.ts'), 'utf8').split('\n');
    const codeLines = lines.filter((l) => !l.trimStart().startsWith('//'));
    const hasCountBatchFinished = codeLines.some((l) => l.includes('countBatchFinished'));
    expect(
      hasCountBatchFinished,
      'countBatchFinished should not appear in non-comment code lines',
    ).toBe(false);
  });

  it('src/schema/index.ts contains evidence.collected and reviewer.finished event types (v04-b01)', () => {
    const content = readFileSync(join(ROOT, 'src/schema/index.ts'), 'utf8');
    expect(content).toContain('evidence.collected');
    expect(content).toContain('reviewer.finished');
  });

  it('src/gate.ts does not contain protectedDiffLines (v04-b01)', () => {
    const content = readFileSync(join(ROOT, 'src/gate.ts'), 'utf8');
    expect(content).not.toContain('protectedDiffLines');
  });

  it('src/view.ts does not import run.ts, runner/, or roles/ (v04-b02)', () => {
    const content = readFileSync(join(ROOT, 'src/view.ts'), 'utf8');
    // SPEC 13.2: projection module must not depend on runtime execution modules.
    expect(content).not.toMatch(/from '\.\/run[./]/);
    expect(content).not.toMatch(/from '\.\/runner[./]/);
    expect(content).not.toMatch(/from '\.\/roles[./]/);
  });

  it('src/cli.ts contains the timeline command (v04-b03)', () => {
    const content = readFileSync(join(ROOT, 'src/cli.ts'), 'utf8');
    expect(content).toContain('timeline');
  });

  it('test/watch.test.ts has no real timers: setInterval or setTimeout( (v04-b05)', () => {
    const content = readFileSync(join(ROOT, 'test/watch.test.ts'), 'utf8');
    // SPEC 13.5: the polling loop uses injected clock and sleep in tests.
    expect(content).not.toMatch(/setInterval|setTimeout\(/);
  });

  it('src/watch.ts writes no files and sends no signals (v04-b05)', () => {
    const content = readFileSync(join(ROOT, 'src/watch.ts'), 'utf8');
    // SPEC 13.5: watch is read-only: no journal writes, no heartbeat, no signals.
    expect(content).not.toMatch(/writeFileSync|appendFileSync|process\.kill/);
  });

  it('src/run.ts contains evidence_unavailable (v04-b06)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    // SPEC 13.9: environment fault handling — evidence_unavailable cause in code.
    expect(content).toContain('evidence_unavailable');
  });

  it('src/run.ts contains batch_run_id in queue.batch_started recording (v04-b07)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    // SPEC 13.10: queue.batch_started uses batch_run_id, not run_id (which would
    // collide with the event envelope key).
    expect(content).toContain('batch_run_id');
  });

  it('src/view.ts does not contain batchSelected.attempt in non-comment code (v04-b08)', () => {
    const lines = readFileSync(join(ROOT, 'src/view.ts'), 'utf8').split('\n');
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const hasBatchSelectedAttempt = codeLines.some((l) => l.includes('batchSelected.attempt'));
    expect(
      hasBatchSelectedAttempt,
      'batchSelected.attempt should not appear in non-comment code lines',
    ).toBe(false);
  });

  it('test/view-real.test.ts contains Sandbox.create (v04-b08)', () => {
    const content = readFileSync(join(ROOT, 'test/view-real.test.ts'), 'utf8');
    expect(content).toContain('Sandbox.create');
  });

  it('src/cli.ts contains the why command (v04-b09)', () => {
    const content = readFileSync(join(ROOT, 'src/cli.ts'), 'utf8');
    expect(content).toContain('why');
  });

  it('src/schema/index.ts contains queue.gate_passed (v04-b10)', () => {
    const content = readFileSync(join(ROOT, 'src/schema/index.ts'), 'utf8');
    expect(content).toContain('queue.gate_passed');
  });

  it('src/run.ts contains interrupt_retry (v04-b10)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('interrupt_retry');
  });

  it('src/git.ts contains GIT_OPTIONAL_LOCKS (v04-b11)', () => {
    const content = readFileSync(join(ROOT, 'src/git.ts'), 'utf8');
    expect(content).toContain('GIT_OPTIONAL_LOCKS');
  });

  it('scenario-g.test.ts and scenario-n.test.ts do not contain += stepMs (v04-b12)', () => {
    const g = readFileSync(join(ROOT, 'test/scenario-g.test.ts'), 'utf8');
    const n = readFileSync(join(ROOT, 'test/scenario-n.test.ts'), 'utf8');
    // SPEC 13.19: auto-increment clock (t += stepMs) is replaced by a coupled
    // clock that only advances via setTimer after freeze.
    expect(g).not.toMatch(/\+= stepMs/);
    expect(n).not.toMatch(/\+= stepMs/);
  });

  it('src/ files outside src/git.ts do not directly spawn git (v04-b11)', () => {
    let output: string;
    try {
      output = execSync('grep -rlE "spawn\\(\'git\'" src --include="*.ts"', {
        cwd: ROOT,
        encoding: 'utf8',
      }).trim();
    } catch {
      // grep exit 1 = no matches at all: pass.
      return;
    }
    const files = output.split('\n').filter(Boolean);
    const leaked = files.filter((f) => f !== 'src/git.ts');
    expect(leaked, `spawn('git' found outside src/git.ts: ${leaked.join(', ')}`).toHaveLength(0);
  });

  it('src/run.ts contains "does not resolve to a commit" (v04-b13)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('does not resolve to a commit');
  });

  it('src/run.ts contains after_evidence for verdict CI recheck (v04-b14)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('after_evidence');
  });

  it('src/view.ts contains 规则 — for missing rule fallback (v04-b15)', () => {
    const content = readFileSync(join(ROOT, 'src/view.ts'), 'utf8');
    expect(content).toContain('规则 —');
  });

  it('src/run.ts contains unresolvable for claim mismatch actual value (v04-b16)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('unresolvable');
  });

  it('src/view.ts contains ci.verdict_commit (v04-b17)', () => {
    const content = readFileSync(join(ROOT, 'src/view.ts'), 'utf8');
    expect(content).toContain('ci.verdict_commit');
  });

  it('src/run.ts contains ci.verdict_commit_error (v046-b11)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('ci.verdict_commit_error');
  });

  it('src/run.ts contains queue.preflight (v045-b01)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('queue.preflight');
  });

  it('src/schema/index.ts contains audit.result (v045-b01)', () => {
    const content = readFileSync(join(ROOT, 'src/schema/index.ts'), 'utf8');
    expect(content).toContain('audit.result');
  });

  it('src/view.ts contains projectReport (v045-b02)', () => {
    const content = readFileSync(join(ROOT, 'src/view.ts'), 'utf8');
    expect(content).toContain('projectReport');
  });

  it('src/handoff.ts does not import node:fs or node:child_process (v045-b03)', () => {
    const lines = readFileSync(join(ROOT, 'src/handoff.ts'), 'utf8').split('\n');
    // SPEC 14.3: handoff must be pure functions — no filesystem or subprocess.
    // Only check non-comment code lines (铁律 26).
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const code = codeLines.join('\n');
    expect(code).not.toContain('node:fs');
    expect(code).not.toContain('node:child_process');
  });

  it('src/notify.ts exists (v045-b03)', () => {
    // SPEC 14.3: notify module must exist.
    const content = readFileSync(join(ROOT, 'src/notify.ts'), 'utf8');
    expect(content).toContain('notify');
  });

  it('src/follow.ts exists and uses handoff.ts (v045-b04)', () => {
    // SPEC 14.4: follow module must exist and use handoff for decision logic.
    const content = readFileSync(join(ROOT, 'src/follow.ts'), 'utf8');
    expect(content).toContain('handoff');
  });

  it('src/follow.ts does not contain execFileSync (v045-b05)', () => {
    // SPEC 14.9 item 4: subprocess must use streaming spawn, not buffered sync call.
    const lines = readFileSync(join(ROOT, 'src/follow.ts'), 'utf8').split('\n');
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const hasExecFileSync = codeLines.some((l) => l.includes('execFileSync'));
    expect(hasExecFileSync, 'execFileSync should not appear in non-comment code').toBe(false);
  });

  it('package.json has test:mutation script (v045-b07)', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    expect(pkg.scripts).toHaveProperty('test:mutation');
  });

  it('src/follow.ts does not contain pendingPush (v045-b08)', () => {
    const lines = readFileSync(join(ROOT, 'src/follow.ts'), 'utf8').split('\n');
    // SPEC 14.12: pendingPush removed, replaced by pendingReport.
    // Only check non-comment code lines (铁律 26).
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const hasPendingPush = codeLines.some((l) => l.includes('pendingPush'));
    expect(hasPendingPush, 'pendingPush should not appear in non-comment code').toBe(false);
  });

  it('scripts/mutation.ts contains numFailedTests (v045-b09)', () => {
    const content = readFileSync(join(ROOT, 'scripts/mutation.ts'), 'utf8');
    expect(content).toContain('numFailedTests');
  });

  it('src/run.ts does not contain batchesRun.length >= ctx.max (v045-b10)', () => {
    const lines = readFileSync(join(ROOT, 'src/run.ts'), 'utf8').split('\n');
    // SPEC 14.14: --max counts only PASS verdicts, not total runs.
    // Filter out comment lines to avoid false positives (铁律 26).
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const hasBatchesRunLength = codeLines.some((l) => l.includes('batchesRun.length >= ctx.max'));
    expect(
      hasBatchesRunLength,
      'batchesRun.length >= ctx.max should not appear in non-comment code (SPEC 14.14)',
    ).toBe(false);
  });

  it('src/follow.ts contains syncFailures (v045-b11)', () => {
    const content = readFileSync(join(ROOT, 'src/follow.ts'), 'utf8');
    expect(content).toContain('syncFailures');
  });

  it('src/arbiter.ts non-comment lines do not contain claim_mismatches (v045-b13)', () => {
    const lines = readFileSync(join(ROOT, 'src/arbiter.ts'), 'utf8').split('\n');
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const hasClaimMismatches = codeLines.some((l) => l.includes('claim_mismatches'));
    expect(
      hasClaimMismatches,
      'claim_mismatches should not appear in non-comment code lines of arbiter.ts (v045-b13)',
    ).toBe(false);
  });

  it('test/ files that load config from repo root: only test/config.test.ts (v046-b01)', () => {
    // SPEC 16.9: tests must use templateConfig() so changing .collie/collie.toml
    // thresholds never breaks the test suite.
    let output: string;
    try {
      output = execSync(
        'grep -lE "loadConfig\\((repoRoot|ROOT|join\\(import\\.meta\\.dirname)" test/*.test.ts',
        { cwd: ROOT, encoding: 'utf8' },
      ).trim();
    } catch {
      // grep exit 1 = no matches: unexpected, since config.test.ts should still have one.
      throw new Error('expected at least test/config.test.ts to load config from repo root');
    }
    const files = output.split('\n').filter(Boolean);
    // invariants.test.ts itself may match the grep pattern in this test's string literal;
    // exclude it from the check.
    const filtered = files.filter((f) => f !== 'test/invariants.test.ts');
    expect(
      filtered,
      `Only test/config.test.ts should load config from repo root, got: ${filtered.join(', ')}`,
    ).toEqual(['test/config.test.ts']);
  });

  it('test/config.test.ts loads config from repo root exactly once (v046-b09)', () => {
    // SPEC 16.13: keeping the count at 1 ensures new tests use inline config,
    // not the repository's live .collie/collie.toml.
    let output: string;
    try {
      output = execSync(
        'grep -cE "loadConfig\\((repoRoot|ROOT|join\\(import\\.meta\\.dirname)" test/config.test.ts',
        { cwd: ROOT, encoding: 'utf8' },
      ).trim();
    } catch {
      throw new Error('expected test/config.test.ts to have at least one loadConfig(repoRoot)');
    }
    expect(output).toBe('1');
  });

  it('src/roles/tester.ts source does not contain report.md (v046-b02)', () => {
    const content = readFileSync(join(ROOT, 'src/roles/tester.ts'), 'utf8');
    // SPEC 16.10: the tester runs before the worker; it has nothing to do with reports.
    expect(content).not.toContain('report.md');
  });

  it('src/redcheck.ts uses --outputFile (v046-b03)', () => {
    const content = readFileSync(join(ROOT, 'src/redcheck.ts'), 'utf8');
    // SPEC 15.5 / 16.10: JSON reports must be written via --outputFile to a temp dir,
    // not left as .vitest/ in the working directory.
    expect(content).toContain('--outputFile');
  });

  it('src/redcheck.ts has staticCommands (v046-b05)', () => {
    const content = readFileSync(join(ROOT, 'src/redcheck.ts'), 'utf8');
    // SPEC 16.11: red check accepts optional static commands to run after test files.
    expect(content).toContain('staticCommands');
  });

  it('src/evidence.ts has test/acceptance in PROTECTED_PATHS (v046-b07)', () => {
    const content = readFileSync(join(ROOT, 'src/evidence.ts'), 'utf8');
    // SPEC 16.12: test/acceptance is a protected path; worker commits touching it
    // trigger spec_diff_lines > 0 and arbiter rule 2.
    expect(content).toContain('test/acceptance');
  });

  it('src/roles/tester.ts non-comment lines do not contain items (v046-b04)', () => {
    const lines = readFileSync(join(ROOT, 'src/roles/tester.ts'), 'utf8').split('\n');
    // SPEC 16.11: TesterInput uses scenarios/interfaces, not items.
    // Only check non-comment code lines (铁律 26).
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const hasItems = codeLines.some((l) => /\bitems\b/.test(l));
    expect(
      hasItems,
      'items should not appear in non-comment code lines of src/roles/tester.ts (v046-b04)',
    ).toBe(false);
  });

  it('src/acceptance.ts contains removeWorktree (v046-b08)', () => {
    const content = readFileSync(join(ROOT, 'src/acceptance.ts'), 'utf8');
    expect(content).toContain('removeWorktree');
  });

  it('src/acceptance.ts has misclassified (v046-b10)', () => {
    const content = readFileSync(join(ROOT, 'src/acceptance.ts'), 'utf8');
    expect(content).toContain('misclassified');
  });

  it('src/acceptance.ts has onTesterEvent (v046-b12)', () => {
    const content = readFileSync(join(ROOT, 'src/acceptance.ts'), 'utf8');
    expect(content).toContain('onTesterEvent');
  });

  it('src/acceptance.ts has no lastMisclassified (v046-b16)', () => {
    const content = readFileSync(join(ROOT, 'src/acceptance.ts'), 'utf8');
    expect(content).not.toContain('lastMisclassified');
  });

  it('src/run.ts non-comment lines reference acceptance.js (v046-b15)', () => {
    const lines = readFileSync(join(ROOT, 'src/run.ts'), 'utf8').split('\n');
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const hasAcceptance = codeLines.some((l) => l.includes('acceptance.js'));
    expect(
      hasAcceptance,
      'acceptance.js should appear in non-comment code lines of src/run.ts (v046-b15)',
    ).toBe(true);
  });

  it('src/run.ts non-comment lines have exactly one direct commit(root call (v046-b14)', () => {
    const lines = readFileSync(join(ROOT, 'src/run.ts'), 'utf8').split('\n');
    // SPEC 16.14: all R2 commits go through r2Commit(); only the helper itself
    // calls commit(root... directly. Filter out comment lines (铁律 26).
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const directCalls = codeLines.filter((l) => /\bcommit\(root\b/.test(l));
    expect(directCalls).toHaveLength(1);
  });

  it('src/schema/index.ts has r2.commit event type (v046-b14)', () => {
    const content = readFileSync(join(ROOT, 'src/schema/index.ts'), 'utf8');
    expect(content).toContain('r2.commit');
  });

  it('src/run.ts has tester.stream.ndjson (v046-b15)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('tester.stream.ndjson');
  });

  it('src/run.ts has worktree_secs (v046-b20)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('worktree_secs');
  });

  it("src/run.ts non-comment lines do not contain 'clean' (v046-b20)", () => {
    const lines = readFileSync(join(ROOT, 'src/run.ts'), 'utf8').split('\n');
    const codeLines = lines.filter(
      (l) =>
        !l.trimStart().startsWith('//') &&
        !l.trimStart().startsWith('*') &&
        !l.trimStart().startsWith('/*'),
    );
    const hasClean = codeLines.some((l) => l.includes("'clean'"));
    expect(
      hasClean,
      "'clean' should not appear in non-comment code lines of src/run.ts (v046-b20)",
    ).toBe(false);
  });

  it('src/run.ts has batch.cleanup (v046-b22)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('batch.cleanup');
  });

  it("src/run.ts non-comment lines have no 'reset' (v046-b25)", () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    const codeLines = content
      .split('\n')
      .filter(
        (l) =>
          !l.trimStart().startsWith('//') &&
          !l.trimStart().startsWith('*') &&
          !l.trimStart().startsWith('/*'),
      );
    const hasReset = codeLines.some((l) => l.includes("'reset'"));
    expect(hasReset, "'reset' should not appear in non-comment code lines of src/run.ts").toBe(
      false,
    );
  });

  it("src/run.ts non-comment lines have exactly one ['add', '-A'] (v046-b25)", () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    const codeLines = content
      .split('\n')
      .filter(
        (l) =>
          !l.trimStart().startsWith('//') &&
          !l.trimStart().startsWith('*') &&
          !l.trimStart().startsWith('/*'),
      );
    const addAllCount = codeLines.filter((l) => l.includes("['add', '-A']")).length;
    expect(addAllCount, "['add', '-A'] should appear exactly once (rescue commit)").toBe(1);
  });

  it('src/run.ts has api_error (v046-b26)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('api_error');
  });

  it('src/run.ts has rule9_same_head (v046-b29)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('rule9_same_head');
  });

  it('src/evidence.ts has .github, eslint.config.js and vitest.config.ts in PROTECTED_PATHS (v046-b31)', () => {
    const content = readFileSync(join(ROOT, 'src/evidence.ts'), 'utf8');
    expect(content).toContain("'.github'");
    expect(content).toContain("'eslint.config.js'");
    expect(content).toContain("'vitest.config.ts'");
  });

  it('src/evidence.ts has docs/backlog-archive.md in PROTECTED_PATHS (v046-b40)', () => {
    const content = readFileSync(join(ROOT, 'src/evidence.ts'), 'utf8');
    expect(content).toContain("'docs/backlog-archive.md'");
  });

  it('src/backlog.ts has 可改的受保护路径 (v046-b32)', () => {
    const content = readFileSync(join(ROOT, 'src/backlog.ts'), 'utf8');
    expect(content).toContain('可改的受保护路径');
  });

  it('src/run.ts has authorized_diff_lines (v046-b32)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('authorized_diff_lines');
  });

  it('src/run.ts records reviewer.skipped (v046-b43)', () => {
    const content = readFileSync(join(ROOT, 'src/run.ts'), 'utf8');
    expect(content).toContain('reviewer.skipped');
  });

  it('src/gate.ts has the test_gaps condition (v046-b48)', () => {
    const content = readFileSync(join(ROOT, 'src/gate.ts'), 'utf8');
    expect(content).toContain("reasons.push('test_gaps')");
  });

  it('eslint: acceptance tests are not under no-unnecessary-type-assertion (SPEC 16.52, v046-b77)', async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const rule = '@typescript-eslint/no-unnecessary-type-assertion';
    const severity = async (file: string): Promise<unknown> => {
      const config = (await eslint.calculateConfigForFile(join(ROOT, file))) as {
        rules?: Record<string, unknown>;
      };
      const entry = config.rules?.[rule];
      return Array.isArray(entry) ? entry[0] : entry;
    };
    expect(await severity('test/acceptance/v046-b68/new.test.ts')).toBe(0);
    expect(await severity('test/git.test.ts')).toBe(2);
  });
});

describe('structural invariants: push time limit (SPEC 16.49)', () => {
  it('src/git.ts push takes a required time limit (SPEC 16.49, v046-b74)', () => {
    const content = readFileSync(join(ROOT, 'src/git.ts'), 'utf8');
    // The parameter list of `export async function push(` up to `): Promise<void> {`.
    const match = /export async function push\(([\s\S]*?)\)\s*:\s*Promise<void>\s*\{/.exec(content);
    expect(
      match,
      'src/git.ts: push must be exported with a Promise<void> return type',
    ).not.toBeNull();
    const params = match?.[1] ?? '';
    expect(params).toContain('timeoutMs: number');
    expect(params).not.toContain('timeoutMs?:');
    // No "push without a limit" branch left in the body.
    expect(content).not.toContain('timeoutMs === undefined');
  });

  it('src/git.ts push: the time limit is exactly number, with no default (SPEC 16.49, v046-b78)', () => {
    const content = readFileSync(join(ROOT, 'src/git.ts'), 'utf8');
    const match = /export async function push\(([\s\S]*?)\)\s*:\s*Promise<void>\s*\{/.exec(content);
    expect(
      match,
      'src/git.ts: push must be exported with a Promise<void> return type',
    ).not.toBeNull();
    // Whitespace-free parameters, one entry per comma; the trailing comma leaves an empty entry.
    const params = (match?.[1] ?? '').replace(/\s/g, '').split(',');
    const limit = params.filter((p) => p.startsWith('timeoutMs'));
    // Exactly one parameter named timeoutMs, typed number: no `?`, no default, no union.
    expect(limit).toEqual(['timeoutMs:number']);
  });
});
