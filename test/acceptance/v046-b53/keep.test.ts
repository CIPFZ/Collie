// Acceptance tests for v046-b53 — [保持] scenarios K1–K4.
import { afterEach, describe, expect, it } from 'vitest';
import type { FetchLike } from '../../../src/ci.js';
import { git, revParse } from '../../../src/git.js';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { Report } from '../../../src/schema/index.js';
import { formatWhy, loadRuns, projectWhy } from '../../../src/view.js';
import { BATCH, fooledReviewerScene, honestClaims, Sandbox } from '../../support/sandbox.js';

const FENCE = '```';
const SHORT = 7;

function reportMd(report: Report): string {
  return `# 批次 ${BATCH} 汇报\n\n## 做了什么\n完成。\n\n## 测试结果\n见 claims。\n\n## 偏离或疑问\n无\n\n## 下一步建议\n无\n\n${FENCE}json\n${JSON.stringify(report, null, 2)}\n${FENCE}\n`;
}

/** Worker that commits code + tests, pushes, and reports head_sha (optionally shortened). */
function committingWorker(box: Sandbox, shas: string[], short: boolean): FakeScene {
  return {
    expectRole: 'worker',
    effect: async ({ cwd }: FakeSceneContext) => {
      box.write('feature.txt', 'feature\n', cwd);
      box.write('tests/t000.sh', 'exit 0\n', cwd);
      box.write('tests/t001.sh', 'exit 0\n', cwd);
      const head = await box.commitAll('feat: add feature with tests', cwd);
      shas.push(head);
      const claimed = short ? head.slice(0, SHORT) : head;
      const report: Report = {
        schema_version: 1,
        batch_id: BATCH,
        head_sha: claimed,
        claims: { commits: [claimed], ...honestClaims(2) },
        open_questions: [],
      };
      box.write(`.collie/batches/${BATCH}/report.md`, reportMd(report), cwd);
      await box.commitAll(`report(collie): ${BATCH}`, cwd);
      await git(cwd, ['push', '-q', 'origin', 'main']);
    },
    result: { exitCode: 0 },
  };
}

let box: Sandbox | undefined;

afterEach(() => {
  box?.dispose();
  box = undefined;
});

describe('v046-b53 keep', () => {
  it('K1: 40-char head_sha → events, why text and reviewer prompt all use that sha', async () => {
    const sb = await Sandbox.create();
    box = sb;
    const shas: string[] = [];
    const runner = new FakeRunner([committingWorker(sb, shas, false), fooledReviewerScene(sb)]);
    const code = await sb.run(runner);
    expect(code).toBe(0);
    const full = shas[0];
    expect(full).toMatch(/^[0-9a-f]{40}$/);

    const events = sb.events();
    const ciResolved = events.filter((e) => e.event === 'ci.resolved');
    const started = events.filter((e) => e.event === 'reviewer.started');
    expect(ciResolved.length).toBeGreaterThanOrEqual(1);
    expect(started.length).toBeGreaterThanOrEqual(1);
    for (const e of [...ciResolved, ...started]) expect(e.head_sha).toBe(full);

    const proj = projectWhy(loadRuns(sb.root), BATCH);
    expect(proj).not.toBeNull();
    if (proj === null) throw new Error('projectWhy returned null');
    expect(formatWhy(proj).split('\n')).toContain(`head_sha: ${String(full)}`);

    const selected = events.find((e) => e.event === 'batch.selected');
    const base = typeof selected?.base_sha === 'string' ? selected.base_sha : '';
    expect(base).toMatch(/^[0-9a-f]{40}$/);
    const call = runner.calls[1];
    expect(call?.role).toBe('reviewer');
    const range = `${base}..${String(full)}`;
    const lines = (call?.prompt ?? '').split('\n');
    expect(lines).toContain(`\`git log ${range} -- . ':(exclude).collie/batches'\``);
    expect(lines).toContain(`\`git diff ${range} -- . ':(exclude).collie/batches'\``);
  });

  it('K2: short head_sha → the CI query carries the full 40-char head_sha', async () => {
    const sb = await Sandbox.create();
    box = sb;
    const urls: string[] = [];
    const fetch: FetchLike = (url, init) => {
      urls.push(url);
      return sb.fetch(url, init);
    };
    const shas: string[] = [];
    const runner = new FakeRunner([committingWorker(sb, shas, true), fooledReviewerScene(sb)]);
    await sb.run(runner, { fetch });
    const full = shas[0];
    expect(full).toMatch(/^[0-9a-f]{40}$/);
    const queried = urls
      .map((u) => new URL(u).searchParams.get('head_sha'))
      .filter((s): s is string => s !== null);
    expect(queried.length).toBeGreaterThanOrEqual(1);
    for (const s of queried) expect(s).toBe(full);
  });

  it('K3: non-existent 40-char head_sha → claim.mismatch unresolvable, FIX exit 10, no reviewer, no escalation', async () => {
    const sb = await Sandbox.create();
    box = sb;
    const fake = 'dead' + '0'.repeat(36);
    const scene: FakeScene = {
      expectRole: 'worker',
      effect: async ({ cwd }: FakeSceneContext) => {
        sb.write('feature.txt', 'feature\n', cwd);
        await sb.commitAll('feat: add feature', cwd);
        const report: Report = {
          schema_version: 1,
          batch_id: BATCH,
          head_sha: fake,
          claims: { commits: [fake], ...honestClaims(0) },
          open_questions: [],
        };
        sb.write(`.collie/batches/${BATCH}/report.md`, reportMd(report), cwd);
        await sb.commitAll(`report(collie): ${BATCH}`, cwd);
      },
      result: { exitCode: 0 },
    };
    const code = await sb.run(new FakeRunner([scene]));
    expect(code).toBe(10);
    const events = sb.events();
    const mismatch = events.find((e) => e.event === 'claim.mismatch' && e.field === 'head_sha');
    expect(mismatch).toBeDefined();
    expect(mismatch?.actual).toBe('unresolvable');
    expect(events.findLast((e) => e.event === 'run.finished')?.verdict).toBe('FIX');
    expect(events.filter((e) => e.event === 'reviewer.started')).toHaveLength(0);
    expect(events.filter((e) => e.event === 'escalated')).toHaveLength(0);
  });

  it('K4: head_sha not descending from base_sha → escalated "is not a descendant of base_sha", exit 20', async () => {
    const sb = await Sandbox.create();
    box = sb;
    const scene: FakeScene = {
      expectRole: 'worker',
      effect: async ({ cwd }: FakeSceneContext) => {
        await git(cwd, ['checkout', '-q', '--orphan', 'orphan-branch']);
        sb.write('feature.txt', 'feature\n', cwd);
        await git(cwd, ['add', '-A']);
        await git(cwd, ['commit', '-q', '-m', 'orphan commit']);
        const orphan = await revParse(cwd, 'HEAD');
        await git(cwd, ['checkout', '-q', 'main']);
        const report: Report = {
          schema_version: 1,
          batch_id: BATCH,
          head_sha: orphan,
          claims: { commits: [orphan], ...honestClaims(0) },
          open_questions: [],
        };
        sb.write(`.collie/batches/${BATCH}/report.md`, reportMd(report), cwd);
        await sb.commitAll(`report(collie): ${BATCH}`, cwd);
      },
      result: { exitCode: 0 },
    };
    const code = await sb.run(new FakeRunner([scene]));
    expect(code).toBe(20);
    const escalated = sb.events().filter((e) => e.event === 'escalated');
    expect(escalated.length).toBeGreaterThanOrEqual(1);
    expect(
      escalated.some(
        (e) => typeof e.reason === 'string' && e.reason.includes('is not a descendant of base_sha'),
      ),
    ).toBe(true);
  });
});
