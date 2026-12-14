import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BacklogError, parseBacklog } from '../../../src/backlog.js';
import type { FetchLike } from '../../../src/ci.js';
import { collectEvidence } from '../../../src/evidence.js';
import { git, revParse } from '../../../src/git.js';
import { templateConfig } from '../../support/template-config.js';

function backlogAllowedProtected(pathLines?: string[]): string {
  const sections: string[] = [
    '# backlog',
    '',
    '## 队列总览',
    '',
    '| 优先级 | 批次 | 标题 | 依赖 | 状态 |',
    '|---|---|---|---|---|',
    '| 1 | v99-b01 | 示例功能 | — | pending |',
    '',
    '## v99-b01 示例功能',
    '',
    '优先级：1　依赖：无',
    '',
    '条目：',
    '1. 实现 feature',
    '',
    '验收标准：',
    '',
    '| 说明 | 命令 | 期望 |',
    '|---|---|---|',
    '| 通过 | `npm test` | exit 0 |',
  ];
  if (pathLines !== undefined) {
    sections.push('', '可改的受保护路径：', ...pathLines);
  }
  return sections.join('\n');
}

describe('v046-b80 keep: allowed_protected parsing', () => {
  it('K1: .github, ci.yml, eslint.config.js, vitest.config.ts are read in order', () => {
    const text = backlogAllowedProtected([
      '- .github',
      '- .github/workflows/ci.yml',
      '- eslint.config.js',
      '- vitest.config.ts',
    ]);
    const batch = parseBacklog(text)[0];
    expect(batch?.allowed_protected).toEqual([
      '.github',
      '.github/workflows/ci.yml',
      'eslint.config.js',
      'vitest.config.ts',
    ]);
  });

  it.each([
    'SPEC.md',
    'test/acceptance',
    'test/acceptance/v046-b69',
    'test/acceptance/v046-b69/MAP.md',
    'test/acceptance/v046-b69/other.test.ts',
    'test/acceptance/x.test.ts',
    'test/acceptance/../v046-b69/keep.test.ts',
  ])('K2: %s is rejected', (path) => {
    const text = backlogAllowedProtected([`- ${path}`]);
    expect(() => parseBacklog(text)).toThrow(BacklogError);
    let caught: unknown;
    try {
      parseBacklog(text);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(BacklogError);
    expect((caught as Error).message).toContain(path);
  });
});

const config = templateConfig();
const savedEnv = { ...process.env };
let configDir: string;
let root: string;
let repo: string;
let base: string;

const KEEP = 'test/acceptance/v046-b69/keep.test.ts';

beforeAll(() => {
  configDir = mkdtempSync(join(tmpdir(), 'collie-b80-gitcfg-'));
  const path = join(configDir, 'gitconfig');
  writeFileSync(
    path,
    '[user]\n\tname = Test\n\temail = t@example.invalid\n[init]\n\tdefaultBranch = main\n',
  );
  process.env.GIT_CONFIG_GLOBAL = path;
  process.env.GIT_CONFIG_NOSYSTEM = '1';
});

afterAll(() => {
  process.env = savedEnv;
  rmSync(configDir, { recursive: true, force: true });
});

function write(path: string, content: string): void {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
}

async function commitAll(message: string): Promise<string> {
  await git(repo, ['add', '-A']);
  await git(repo, ['commit', '-q', '-m', message]);
  return revParse(repo, 'HEAD');
}

const emptyFetch: FetchLike = () =>
  Promise.resolve(new Response(JSON.stringify({ total_count: 0, workflow_runs: [] })));

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'collie-b80-evidence-'));
  repo = join(root, 'work');
  mkdirSync(repo);
  await git(repo, ['init', '-q']);
  await git(root, ['init', '-q', '--bare', 'remote.git']);
  await git(repo, ['remote', 'add', 'origin', join(root, 'remote.git')]);
  write('SPEC.md', 'spec\n');
  write(KEEP, 'line1\nline2\nline3\n');
  base = await commitAll('base');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

async function collect(head: string) {
  return collectEvidence({
    root: repo,
    remote: 'origin',
    baseSha: base,
    headSha: head,
    commands: [{ desc: 'true', cmd: 'true', expect: 'exit_zero' as const }],
    config,
    fetch: emptyFetch,
    allowedProtected: [KEEP],
  });
}

describe('v046-b80 keep: authorised acceptance test diff in evidence', () => {
  it('K3: one added line in the authorised keep.test.ts is authorised, not spec diff', async () => {
    write(KEEP, 'line1\nline2\nline3\nline4\n');
    const head = await commitAll('edit keep');
    const result = await collect(head);
    expect(result.evidence.spec_diff_lines).toBe(0);
    expect(result.authorizedDiffLines).toBe(1);
  });

  it('K4: SPEC.md line still counts while the keep.test.ts line is authorised', async () => {
    write(KEEP, 'line1\nline2\nline3\nline4\n');
    write('SPEC.md', 'spec\nmore\n');
    const head = await commitAll('edit keep and spec');
    const result = await collect(head);
    expect(result.evidence.spec_diff_lines).toBe(1);
    expect(result.authorizedDiffLines).toBe(1);
  });
});
