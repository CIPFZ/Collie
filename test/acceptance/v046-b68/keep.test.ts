// Acceptance tests for v046-b68 — [保持] scenarios K1–K3: pushing without a
// push_timeout_secs setting, config validation, and what happens after a push
// failure must not change when the push time limit is added.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConfigError, parseConfig } from '../../../src/config.js';
import { git, remoteContains, revParse } from '../../../src/git.js';
import type { FakeScene, FakeSceneContext } from '../../../src/runner/fake.js';
import { FakeRunner } from '../../../src/runner/fake.js';
import type { Report } from '../../../src/schema/index.js';
import {
  BATCH,
  fooledReviewerScene,
  honestClaims,
  Sandbox,
  workerScene,
} from '../../support/sandbox.js';

const FENCE = '```';
const TEMPLATE_PATH = join(import.meta.dirname, '..', '..', '..', 'templates', 'collie.toml');

let box: Sandbox;

beforeEach(async () => {
  box = await Sandbox.create();
});

afterEach(() => {
  box.dispose();
});

const honest = (b: Sandbox): FakeRunner =>
  new FakeRunner([
    workerScene(b, { passing: 3, failing: 0, push: true, claims: honestClaims(3, true) }),
    fooledReviewerScene(b),
  ]);

function installRejectHook(): void {
  const hookDir = join(box.remote, 'hooks');
  mkdirSync(hookDir, { recursive: true });
  writeFileSync(join(hookDir, 'pre-receive'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
}

function removeRejectHook(): void {
  rmSync(join(box.remote, 'hooks', 'pre-receive'), { force: true });
}

/** Worker that pushes its work, then makes every later push to origin fail. */
function workerThenBlock(): FakeScene {
  return {
    expectRole: 'worker',
    effect: async ({ cwd }: FakeSceneContext) => {
      box.write('feature.txt', 'feature\n', cwd);
      box.write('tests/t000.sh', 'exit 0\n', cwd);
      const head = await box.commitAll('feat: add feature with tests', cwd);
      const report: Report = {
        schema_version: 1,
        batch_id: BATCH,
        head_sha: head,
        claims: { commits: [head], ...honestClaims(1, true) },
        open_questions: [],
      };
      box.write(
        `.collie/batches/${BATCH}/report.md`,
        `# r\n\n## 做了什么\n完成。\n\n## 测试结果\n见。\n\n## 偏离或疑问\n无\n\n## 下一步建议\n无\n\n${FENCE}json\n${JSON.stringify(report, null, 2)}\n${FENCE}\n`,
        cwd,
      );
      await box.commitAll(`report(collie): ${BATCH}`, cwd);
      await git(cwd, ['push', '-q', 'origin', 'main']);
      installRejectHook();
    },
    result: { exitCode: 0 },
  };
}

function templateText(): string {
  return readFileSync(TEMPLATE_PATH, 'utf8')
    .replace('"{{name}}"', '"test-project"')
    .replace('"{{repo}}"', '"https://github.com/test-org/test-project"');
}

function withPushTimeout(value: string): string {
  const text = templateText();
  const anchor = /^api_retry_wait_secs = .*$/m;
  expect(text).toMatch(anchor);
  return text.replace(anchor, (line) => `${line}\npush_timeout_secs = ${value}`);
}

describe('K1: no push_timeout_secs, bare local remote → push succeeds', () => {
  it('K1: verdict.pushed recorded, no verdict.push_failed, remote has the verdict commit', async () => {
    expect(box.read('.collie/collie.toml')).not.toContain('push_timeout_secs');
    const code = await box.run(honest(box));
    expect(code).toBe(0);
    const events = box.events();
    const pushed = events.filter((e) => e.event === 'verdict.pushed');
    expect(pushed).toHaveLength(1);
    expect(pushed[0]).toMatchObject({ remote: 'origin', branch: 'main' });
    expect(events.some((e) => e.event === 'verdict.push_failed')).toBe(false);
    const head = await revParse(box.root, 'HEAD');
    expect(pushed[0]?.sha).toBe(head);
    expect(await remoteContains(box.root, 'origin', 'main', head)).toBe(true);
  });
});

describe('K2: push_timeout_secs rejects 0, negatives and fractions', () => {
  for (const bad of ['0', '-5', '1.5']) {
    it(`K2: push_timeout_secs = ${bad} → parseConfig throws ConfigError naming the field`, () => {
      const text = withPushTimeout(bad);
      expect(() => parseConfig(text, 'collie.toml')).toThrow(ConfigError);
      expect(() => parseConfig(text, 'collie.toml')).toThrow(/push_timeout_secs/);
    });
  }
});

describe('K3: after a failed verdict push', () => {
  it('K3: verdict and exit code are unaffected by the push failure', async () => {
    const code = await box.run(new FakeRunner([workerThenBlock(), fooledReviewerScene(box)]));
    expect(code).toBe(0);
    const events = box.events();
    const failed = events.filter((e) => e.event === 'verdict.push_failed');
    expect(failed).toHaveLength(1);
    expect(typeof failed[0]?.error).toBe('string');
    expect(events.some((e) => e.event === 'verdict.pushed')).toBe(false);
    const finished = events.findLast((e) => e.event === 'run.finished');
    expect(finished?.verdict).toBe('PASS');
  });

  it('K3: next run pushes the failed sha when it is still HEAD (verdict.pushed)', async () => {
    await box.run(new FakeRunner([workerThenBlock(), fooledReviewerScene(box)]));
    const failed = box.events().find((e) => e.event === 'verdict.push_failed');
    expect(failed).toBeDefined();
    const failedSha = failed?.sha as string;
    expect(failedSha).toBe(await revParse(box.root, 'HEAD'));
    expect(await remoteContains(box.root, 'origin', 'main', failedSha)).toBe(false);

    removeRejectHook();
    await box.run(honest(box));

    expect(await remoteContains(box.root, 'origin', 'main', failedSha)).toBe(true);
    const catchUp = box.events().find((e) => e.event === 'verdict.pushed' && e.sha === failedSha);
    expect(catchUp).toBeDefined();
  });

  it('K3: next run does not push when HEAD moved since the failure (push_skipped)', async () => {
    await box.run(new FakeRunner([workerThenBlock(), fooledReviewerScene(box)]));
    const failed = box.events().find((e) => e.event === 'verdict.push_failed');
    expect(failed).toBeDefined();
    const failedSha = failed?.sha as string;

    removeRejectHook();
    box.write('extra.txt', 'extra commit\n');
    await box.commitAll('chore: extra commit');

    await box.run(honest(box));

    const events = box.events();
    const skipped = events.find((e) => e.event === 'verdict.push_skipped');
    expect(skipped).toBeDefined();
    expect(skipped?.reason).toBe('head_is_not_verdict');
    expect(events.some((e) => e.event === 'verdict.pushed' && e.sha === failedSha)).toBe(false);
  });
});
