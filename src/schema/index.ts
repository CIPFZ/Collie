// Cross-boundary data structures (SPEC 3, CONSTRAINTS 铁律 14).
// Any field change must bump SCHEMA_VERSION and ship a migration.
import { z } from 'zod';

export const SCHEMA_VERSION = 1;

/**
 * Structural invariants, not tunable thresholds (SPEC 3.2, ADR-002 §4),
 * so they live here as named constants rather than in collie.toml.
 */
export const BATCH_ITEMS_MIN = 1;
// eslint-disable-next-line no-restricted-syntax -- SPEC 3.2 / 铁律 8: at most 3 items per batch
export const BATCH_ITEMS_MAX = 3;

/**
 * SPEC 11.1: default grace_secs for the signal ladder. Used when the field is
 * absent from collie.toml (v0.2 fields are schema-optional, SPEC 11.1).
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 11.1: grace period default, named constant
export const DEFAULT_GRACE_SECS = 20;

/**
 * SPEC 14.1: default min_free_mb for the preflight disk check. Used when the
 * field is absent from collie.toml (v0.45 field, schema-optional).
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 14.1: disk free threshold default, named constant
export const DEFAULT_MIN_FREE_MB = 1024;

/**
 * SPEC 16.12: default tester_max — how many times the red-check loop may run
 * per batch run.  Used when the field is absent from collie.toml.
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.12: tester max attempts default, named constant
export const DEFAULT_TESTER_MAX = 2;

/**
 * SPEC 16.14: default redcheck_secs — per-command timeout for the red check.
 * Used when the field is absent from collie.toml.
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.14: red check timeout default, named constant
export const DEFAULT_REDCHECK_SECS = 600;

/**
 * SPEC 16.16: default worktree_secs — tester step wall-clock timeout.
 * Used when the field is absent from collie.toml.
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.16: tester worktree timeout default, named constant
export const DEFAULT_WORKTREE_SECS = 1800;

/**
 * SPEC 16.18: default api_retry_wait_secs — how long to wait before retrying
 * after an api_error interruption.  Used when the field is absent from collie.toml.
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.18: api retry wait default, named constant
export const DEFAULT_API_RETRY_WAIT_SECS = 300;

/**
 * SPEC 16.28: default smoke_max_secs — preflight --smoke runner check rejects
 * when a single model call takes longer than this many seconds.
 * Used when the field is absent from collie.toml.
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.28: smoke max seconds default, named constant
export const DEFAULT_SMOKE_MAX_SECS = 60;

/**
 * SPEC 16.44 (v046-b68): default push_timeout_secs — how long `git push` may
 * run before the child is cut off (SIGTERM, then SIGKILL). Used when the field
 * is absent from collie.toml.
 */
// eslint-disable-next-line no-restricted-syntax -- SPEC 16.44: push timeout default, named constant
export const DEFAULT_PUSH_TIMEOUT_SECS = 120;

/** JSON value, the only payload an NDJSON event line can round-trip losslessly (SPEC 3.6). */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export const JsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(JsonValueSchema),
    z.record(z.string(), JsonValueSchema),
  ]),
);

const NonEmptyString = z.string().min(1);

/** run_id becomes a path segment under .collie/runs/, so it must not traverse (SPEC 3.6). */
export const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export const RunIdSchema = z.string().regex(RUN_ID_PATTERN, 'invalid run_id');

// ---------------------------------------------------------------------------
// Config (SPEC 3.1)
// ---------------------------------------------------------------------------

/** SPEC 3.1: omitted means the SDK default (ask every time). */
export const PermissionModeSchema = z.enum(['default', 'acceptEdits', 'bypassPermissions']);
export type PermissionMode = z.infer<typeof PermissionModeSchema>;

/** Base agent config shared by worker and reviewer (SPEC 3.1). */
const AgentConfigBase = {
  model: NonEmptyString,
  allowed_tools: z.array(NonEmptyString),
  max_turns: z.number().int().positive(),
  permission_mode: PermissionModeSchema.optional(),
};

export const AgentConfigSchema = z.strictObject(AgentConfigBase);
export type AgentConfig = z.infer<typeof AgentConfigSchema>;

/**
 * Reviewer-specific config extends the base with bash_deny (SPEC 11.2, v03-b02).
 * Each entry is a regex string; invalid regex is rejected at parse time.
 */
/** Shared bash_deny field used by reviewer and tester (SPEC 11.2, v03-b02, 16.10). */
const BashDenyField = z
  .array(z.string())
  .optional()
  .default([])
  .refine(
    (patterns) => {
      for (const p of patterns) {
        try {
          new RegExp(p);
        } catch {
          return false;
        }
      }
      return true;
    },
    { message: 'bash_deny contains an invalid regular expression' },
  );

export const ReviewerAgentConfigSchema = z.strictObject({
  ...AgentConfigBase,
  /** SPEC 11.2: Bash command deny patterns (regex). Absent or empty = no hook. */
  bash_deny: BashDenyField,
});
export type ReviewerAgentConfig = z.infer<typeof ReviewerAgentConfigSchema>;

/**
 * Tester-specific config: same structure as reviewer (SPEC 16.10, v046-b02).
 * The tester has write tools and bash_deny but not the reviewer's disallowedTools.
 */
export const TesterAgentConfigSchema = z.strictObject({
  ...AgentConfigBase,
  /** SPEC 16.10: Bash command deny patterns (same as reviewer). */
  bash_deny: BashDenyField,
});
export type TesterAgentConfig = z.infer<typeof TesterAgentConfigSchema>;

export const LimitsSchema = z.strictObject({
  stall_secs: z.number().int().positive(),
  progress_secs: z.number().int().positive(),
  wallclock_secs: z.number().int().positive(),
  resume_max: z.number().int().nonnegative(),
  fix_max: z.number().int().nonnegative(),
  dry_k: z.number().int().positive(),
  /** Upper bound on waiting for head_sha's CI to leave pending before R2 measures (SPEC 3.1). */
  ci_wait_secs: z.number().int().positive(),
  /** Interval between CI polls while waiting. */
  ci_poll_secs: z.number().int().positive(),
  /** SPEC 11.1: grace period between signal ladder levels; optional, defaults to 20s. */
  grace_secs: z.number().int().positive().optional().default(DEFAULT_GRACE_SECS),
  /** SPEC 14.1: minimum free disk space (MB) for the preflight check; optional, defaults to 1024. */
  min_free_mb: z.number().int().positive().optional().default(DEFAULT_MIN_FREE_MB),
  /** SPEC 16.12: max red-check attempts per batch run; optional, defaults to 2. */
  tester_max: z.number().int().positive().optional().default(DEFAULT_TESTER_MAX),
  /** SPEC 16.14: per-command red-check timeout in seconds; optional, defaults to 600. */
  redcheck_secs: z.number().int().positive().optional().default(DEFAULT_REDCHECK_SECS),
  /** SPEC 16.16: tester step wall-clock timeout in seconds; optional, defaults to 1800. */
  worktree_secs: z.number().int().positive().optional().default(DEFAULT_WORKTREE_SECS),
  /** SPEC 16.18: seconds to wait before retrying after api_error; optional, defaults to 300. */
  api_retry_wait_secs: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .default(DEFAULT_API_RETRY_WAIT_SECS),
  /** SPEC 16.28: preflight --smoke runner max seconds; optional, defaults to 60. */
  smoke_max_secs: z.number().int().positive().optional().default(DEFAULT_SMOKE_MAX_SECS),
  /** SPEC 16.44: `git push` time limit in seconds; optional, defaults to 120. */
  push_timeout_secs: z.number().int().positive().optional().default(DEFAULT_PUSH_TIMEOUT_SECS),
});
export type Limits = z.infer<typeof LimitsSchema>;

/**
 * SPEC 16.38 (v046-b61), 16.45 (v046-b69): one `[env].allow` entry. Either a
 * full variable name, a prefix ending in `*` (prefix match) or a suffix
 * starting with `*` (suffix match) — never both, so `*A*` is invalid; the
 * remaining characters are letters, digits and underscore, and the name cannot
 * start with a digit.
 */
export const ENV_ALLOW_ITEM_PATTERN = /^(?:\*[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*\*?)$/;

/**
 * A single `[env].allow` item. The error names the offending item; the config
 * error's path (`env.allow.N`) says which one it is (SPEC 16.38).
 */
export const EnvAllowItemSchema = z.string().superRefine((item, ctx) => {
  if (!ENV_ALLOW_ITEM_PATTERN.test(item)) {
    ctx.addIssue({
      code: 'custom',
      message: `invalid env.allow item "${item}": want VAR, PREFIX_* or *_SUFFIX (letters, digits, underscore; no leading digit)`,
      input: item,
    });
  }
});

/**
 * SPEC 16.38 (v046-b61): optional `[env]` section; `allow` is the only key.
 * Absent → the runner uses its built-in default list (DEFAULT_ENV_ALLOW).
 */
export const EnvConfigSchema = z.strictObject({
  allow: z.array(EnvAllowItemSchema).nonempty(),
});
export type EnvConfig = z.infer<typeof EnvConfigSchema>;

/** SPEC 14.3: optional notification configuration. */
export const NotifyConfigSchema = z.strictObject({
  /** Path to a file containing the webhook URL; `~` expands to home (same tilde rule as CI token). */
  webhook_file: z.string().optional(),
});
export type NotifyConfig = z.infer<typeof NotifyConfigSchema>;

export const CollieConfigSchema = z.strictObject({
  schema_version: z.literal(SCHEMA_VERSION),
  project: z.strictObject({
    name: NonEmptyString,
    repo: z.url(),
  }),
  agent: z.strictObject({
    worker: AgentConfigSchema,
    reviewer: ReviewerAgentConfigSchema,
    /** SPEC 16.10: optional tester config; absent → tester role cannot run. */
    tester: TesterAgentConfigSchema.optional(),
  }),
  limits: LimitsSchema,
  verify: z.strictObject({
    commands: z.array(NonEmptyString),
    /** SPEC 16.12: optional static-check commands for red check; absent when not configured. */
    static: z.array(NonEmptyString).optional(),
  }),
  ci: z.strictObject({
    provider: z.literal('github-actions'),
    expected_branch: NonEmptyString,
    /** SPEC 3.1: optional path to a file containing a read-only GitHub PAT; `~` expands to home. */
    token_file: z.string().optional(),
  }),
  /** SPEC 14.3: optional notification section. */
  notify: NotifyConfigSchema.optional(),
  /** SPEC 16.38 (v046-b61): optional env allow list for the agent subprocess. */
  env: EnvConfigSchema.optional(),
});
export type CollieConfig = z.infer<typeof CollieConfigSchema>;

// ---------------------------------------------------------------------------
// Batch and acceptance (SPEC 3.2)
// ---------------------------------------------------------------------------

export const AcceptanceSchema = z.strictObject({
  desc: NonEmptyString,
  cmd: NonEmptyString,
  expect: z.union([z.literal('exit_zero'), z.strictObject({ stdout_matches: NonEmptyString })]),
});
export type Acceptance = z.infer<typeof AcceptanceSchema>;

export const BatchStatusSchema = z.enum(['pending', 'running', 'passed', 'blocked']);
export type BatchStatus = z.infer<typeof BatchStatusSchema>;

/** SPEC 16.11: a parsed scenario from the 「情形」 section. */
export const ScenarioKindSchema = z.enum(['new', 'keep']);
export type ScenarioKind = z.infer<typeof ScenarioKindSchema>;

export const ScenarioSchema = z.strictObject({
  id: NonEmptyString,
  kind: ScenarioKindSchema,
  text: NonEmptyString,
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export const BatchSchema = z.strictObject({
  id: NonEmptyString,
  title: NonEmptyString,
  priority: z.number().int(),
  depends_on: z.array(NonEmptyString),
  items: z.array(NonEmptyString).min(BATCH_ITEMS_MIN).max(BATCH_ITEMS_MAX),
  // A batch without any acceptance command cannot be judged by machine (SPEC 3.2).
  acceptance: z.array(AcceptanceSchema).nonempty(),
  forbidden: z.array(z.string()),
  status: BatchStatusSchema,
  /** SPEC 16.11: optional scenarios section; absent when the batch has no 「情形」 heading. */
  scenarios: z.array(ScenarioSchema).optional(),
  /** SPEC 16.11: optional interfaces section; absent when the batch has no 「接口」 heading. */
  interfaces: z.array(z.string()).optional(),
  /** SPEC 16.21 (v046-b32): optional allowed protected paths; absent when the batch has no such section. */
  allowed_protected: z.array(NonEmptyString).optional(),
});
export type Batch = z.infer<typeof BatchSchema>;

// ---------------------------------------------------------------------------
// Events (SPEC 3.6)
// ---------------------------------------------------------------------------

/** Event types supported by v0.1. v0.2 types (worker.stalled, ...) are rejected. */
export const EVENT_TYPES = [
  'run.started',
  'run.finished',
  'batch.selected',
  'batch.task_written',
  'worker.started',
  'worker.finished',
  'worker.crashed',
  'reviewer.started',
  'reviewer.finished',
  'reviewer.verdict',
  'claim.mismatch',
  'verdict.downgraded',
  'escalated',
  // v01-b05 2c: R2 gave up waiting for CI; the CI evidence is recorded as unknown.
  'ci.wait_timeout',
  // Rule 8 (SPEC 4.3): an acceptance command R2 ran did not meet its expect.
  'acceptance.failed',
  // v0.2 (SPEC 11.3, 11.4, 11.8): heartbeat orphan and dirty-workspace rescue.
  'run.orphaned',
  'worker.rescued',
  // v0.2 (SPEC 11.5, 11.6): liveness detection and signal ladder.
  'worker.stalled',
  'worker.idling',
  'worker.signaled',
  // v0.2 (SPEC 11.7): resume from a previous interrupted session.
  'worker.resumed',
  // v0.2 (SPEC 3.6): CI evidence successfully collected (R2's own measurement).
  'ci.resolved',
  // v0.3 (SPEC 12.1): R2 pushes the verdict commit after progress is written.
  'verdict.pushed',
  // v0.3 (SPEC 12.1): push failed (network, rejected); does not alter the verdict.
  'verdict.push_failed',
  // v0.3 (SPEC 12.1): startup catch-up push skipped (fields: head, reason).
  'verdict.push_skipped',
  // v0.3 (SPEC 12.1): startup CI check of the previous verdict commit.
  'ci.verdict_commit',
  // v0.3 (SPEC 11.2, v03-b02): a bash-deny hook denied a tool call.
  'tool.denied',
  // v0.3 (SPEC 12.2): dependency not satisfied during --continue queue selection.
  'batch.skipped',
  // v0.3 (SPEC 12.2): R2 updated a backlog status column during --continue mode.
  'batch.status',
  // v0.3 (SPEC 12.2): --continue queue finished; reason = exhausted / blocked / escalated / fix_max / limit / paused.
  'queue.finished',
  // v0.4 (SPEC 13.1): R2 evidence collection completed.
  'evidence.collected',
  // v0.3 (SPEC 12.3): PASS but gate conditions not met; fields batch_id / reasons (array).
  'queue.paused',
  // v0.3 (SPEC 12.3): rule 1 BLOCK auto-retried once; fields batch_id / rule (fixed 1).
  // v0.4 (SPEC 13.14): interrupt auto-retry; fields batch_id / cause (fixed 'interrupted') / stop_reason.
  'batch.retried',
  // v0.3 (SPEC 12.2 v03-b04-fix): emitted before each batch run in --continue;
  // fields batch_run_id / batch_id / attempt / why (new / fix_retry / rule1_retry / interrupt_retry).
  'queue.batch_started',
  // v0.4 (SPEC 13.14): PASS and gate conditions met; fields batch_id / batch_run_id.
  'queue.gate_passed',
  // v0.45 (SPEC 14.1): preflight check at queue start; fields ok / checks.
  'queue.preflight',
  // v0.45 (SPEC 14.1): reviewer tool audit; fields outcome / extra? / missing?.
  'audit.result',
  // v0.46 (SPEC 16.12): tester agent lifecycle and red-check result.
  'tester.started',
  'tester.finished',
  'redcheck.result',
  // v0.46 (SPEC 16.13): CI query error during verdict commit check (startup or after_evidence).
  'ci.verdict_commit_error',
  // v0.46 (SPEC 16.14): R2 records every commit it makes (sha + subject); used to
  // identify R2 commits by sha instead of by message prefix.
  'r2.commit',
  // v0.46 (SPEC 16.18): batch cleanup after final block/fix_max in queue mode.
  'batch.cleanup',
  'batch.cleanup_failed',
  // v0.46 (SPEC 16.29): reviewer skipped because evidence alone determined the verdict.
  'reviewer.skipped',
] as const;

export const EventTypeSchema = z.enum(EVENT_TYPES);
export type EventType = z.infer<typeof EventTypeSchema>;

/**
 * Extension fields are restricted to JSON values so that
 * replay(append(e)) is deep-equal to e (SPEC 3.6). An `undefined` field is
 * accepted to match the SPEC type and is dropped on serialization.
 */
export const EventSchema = z
  .object({
    ts: z.iso.datetime({ offset: true }),
    run_id: RunIdSchema,
    batch_id: NonEmptyString.optional(),
    event: EventTypeSchema,
  })
  .catchall(JsonValueSchema.optional());
export type Event = z.infer<typeof EventSchema>;

// ---------------------------------------------------------------------------
// Envelopes (SPEC 3.3, 3.4)
// ---------------------------------------------------------------------------

/** Git object id, abbreviated or full (SPEC 3.4). */
export const SHA_PATTERN = /^[0-9a-f]{7,40}$/;
export const ShaSchema = z.string().regex(SHA_PATTERN, 'invalid git sha');

/** batch_id becomes a path segment under .collie/batches/, so it must not traverse. */
export const BatchIdSchema = z.string().regex(RUN_ID_PATTERN, 'invalid batch_id');

const IsoDateTime = z.iso.datetime({ offset: true });

/** task.md frontmatter (SPEC 3.3). Written by R2, read by R3. */
export const TaskFrontmatterSchema = z.strictObject({
  schema_version: z.literal(SCHEMA_VERSION),
  run_id: RunIdSchema,
  batch_id: BatchIdSchema,
  base_sha: ShaSchema,
  created_at: IsoDateTime,
  attempt: z.number().int().positive(),
  // v0.2 (SPEC 11.7): "<run_id> <reason> <last_event>@<time>" or null.
  interrupted_at: z.string().nullable(),
  issued_by: NonEmptyString.optional(),
  revised_at: IsoDateTime.nullable().optional(),
  // v0.2 (SPEC 11.7): sha of the wip(collie) rescue commit, if any. Optional, no version bump.
  rescue_sha: ShaSchema.optional(),
});
export type TaskFrontmatter = z.infer<typeof TaskFrontmatterSchema>;

/** Everything here is the worker's claim, not a fact (SPEC 3.4, CONSTRAINTS 铁律 4). */
export const ClaimsSchema = z.strictObject({
  commits: z.array(ShaSchema),
  tests_passed: z.number().int().nonnegative(),
  tests_failed: z.number().int().nonnegative(),
  pushed: z.boolean(),
  // Optional (SPEC 3.4): an absent claim means "not claimed", which is the
  // conservative reading for arbiter rule 7.
  ci_passed: z.boolean().optional().default(false),
  new_deps: z.array(NonEmptyString),
  spec_touched: z.boolean(),
});
export type Claims = z.infer<typeof ClaimsSchema>;

/** SPEC 16.23: each item in disputed_tests (strict: no extra keys). */
export const DisputedTestItemSchema = z.strictObject({
  test: NonEmptyString,
  why: NonEmptyString,
});
export type DisputedTestItem = z.infer<typeof DisputedTestItemSchema>;

/** Trailing JSON block of report.md (SPEC 3.4). Written by R3, read by R2, never by R4. */
export const ReportSchema = z.strictObject({
  schema_version: z.literal(SCHEMA_VERSION),
  batch_id: BatchIdSchema,
  /** Last code commit, excluding the report(collie) envelope commit. */
  head_sha: ShaSchema,
  claims: ClaimsSchema,
  open_questions: z.array(z.string()),
  /** SPEC 16.23: worker disputes acceptance tests; optional, absent or empty = no dispute. */
  disputed_tests: z.array(DisputedTestItemSchema).optional(),
});
export type Report = z.infer<typeof ReportSchema>;

export const VerdictValueSchema = z.enum(['PASS', 'FIX', 'BLOCK']);
export type VerdictValue = z.infer<typeof VerdictValueSchema>;

/** SPEC 3.5: GitHub's many conclusions are folded into four. */
export const CiConclusionSchema = z.enum(['success', 'failure', 'cancelled', 'unknown']);
export type CiConclusion = z.infer<typeof CiConclusionSchema>;

/** One acceptance command as actually run by R4 (SPEC 3.5). */
export const VerifyEvidenceSchema = z.strictObject({
  cmd: NonEmptyString,
  exit_code: z.number().int(),
  summary: z.string(),
});

/** SPEC 16.30: evidence shape, shared between VerdictSchema (optional) and R2's own type. */
export const EvidenceSchema = z.strictObject({
  commits_actual: z.array(ShaSchema),
  verify_results: z.array(VerifyEvidenceSchema),
  remote_has_head: z.boolean(),
  ci_conclusion: CiConclusionSchema,
  /** May be empty when no run was found. */
  ci_run_url: z.string(),
  /** null: R4 could not obtain the evidence (SPEC 3.5). */
  ci_branch_matched: z.boolean().nullable(),
  deps_diff: z.array(z.string()),
  spec_diff_lines: z.number().int().nonnegative(),
});

/** Trailing JSON block of verdict.md (SPEC 3.5). Written by R4, read by R2. */
export const VerdictSchema = z.strictObject({
  schema_version: z.literal(SCHEMA_VERSION),
  batch_id: BatchIdSchema,
  verdict: VerdictValueSchema,
  // SPEC 16.30: evidence is optional — reviewer may omit it; R2 uses its own measurement.
  // The default ensures the parsed Verdict type always has evidence (arbiter destructures it),
  // while the schema accepts verdicts without the key (like claim_mismatches).
  evidence: EvidenceSchema.optional().default({
    commits_actual: [],
    verify_results: [],
    remote_has_head: false,
    ci_conclusion: 'unknown',
    ci_run_url: '',
    ci_branch_matched: null,
    deps_diff: [],
    spec_diff_lines: 0,
  }),
  // SPEC 3.5 does not specify item shapes; v045-b13: made optional (defaults to []).
  claim_mismatches: z.array(JsonValueSchema).optional().default([]),
  gaps: z.array(z.string()),
  /** SPEC 16.31 (v046-b48): test gaps from reviewer; absent or empty = no test gap. */
  test_gaps: z.array(z.string()).optional(),
  /** Non-empty means PASS with conditions (SPEC 3.5). */
  conditions: z.array(z.string()).optional(),
  reason: z.string(),
});
export type Verdict = z.infer<typeof VerdictSchema>;

// ---------------------------------------------------------------------------
// External: GitHub Actions REST API (GET /repos/{owner}/{repo}/actions/runs)
// ---------------------------------------------------------------------------

/** Only the fields Collie reads; GitHub adds fields freely, so unknown keys are stripped. */
export const GitHubWorkflowRunSchema = z.object({
  id: z.number().int(),
  workflow_id: z.number().int(),
  name: z.string().nullable(),
  event: z.string(),
  head_branch: z.string().nullable(),
  head_sha: z.string(),
  status: z.string().nullable(),
  conclusion: z.string().nullable(),
  html_url: z.string(),
  created_at: z.string(),
});
export type GitHubWorkflowRun = z.infer<typeof GitHubWorkflowRunSchema>;

export const GitHubWorkflowRunsSchema = z.object({
  total_count: z.number().int().nonnegative(),
  workflow_runs: z.array(GitHubWorkflowRunSchema),
});

// ---------------------------------------------------------------------------
// External: npm manifests, read at base_sha and head_sha for deps_diff
// ---------------------------------------------------------------------------

const DependencyMap = z.record(z.string(), z.string());

export const PackageJsonSchema = z.object({
  dependencies: DependencyMap.optional(),
  devDependencies: DependencyMap.optional(),
});
export type PackageJson = z.infer<typeof PackageJsonSchema>;

/** package-lock.json v2/v3: only what the licence scan needs. */
export const PackageLockSchema = z.object({
  packages: z
    .record(
      z.string(),
      z.object({ version: z.string().optional(), license: z.string().optional() }),
    )
    .optional(),
});
export type PackageLock = z.infer<typeof PackageLockSchema>;
