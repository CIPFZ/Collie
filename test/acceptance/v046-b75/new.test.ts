// Acceptance tests for v046-b75 — [新] scenarios S1–S3 (SPEC 16.50):
// `collie init` copies AGENT-worker.md / AGENT-tester.md / AGENT-reviewer.md
// from the Collie repository root into the target repository.
//
// Each test uses a Sandbox only for its isolated git config and its temporary
// directory; the target repository is a fresh `git init` inside box.dir, passed
// to main() through `extra.cwd`.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CliDeps } from '../../../src/cli.js';
import { git } from '../../../src/git.js';
import { Sandbox } from '../../support/sandbox.js';

const collieRoot = join(import.meta.dirname, '..', '..', '..');
const MANUALS = ['AGENT-worker.md', 'AGENT-tester.md', 'AGENT-reviewer.md'];
const REPO = 'https://github.com/acme/widgets';
const ARGS = ['init', '--repo', REPO, '--name', 'widgets'];
const CONFIG_LINE = `created .collie/collie.toml for widgets (${REPO})`;

let box: Sandbox;

async function freshRepo(name: string): Promise<string> {
  const dir = join(box.dir, name);
  mkdirSync(dir);
  await git(dir, ['init', '-q']);
  return dir;
}

function outputLines(): string[] {
  return box.output.join('').split('\n');
}

beforeEach(async () => {
  box = await Sandbox.create();
});

afterEach(() => {
  box.dispose();
});

describe('v046-b75: collie init copies the three manuals', () => {
  it('S1: a fresh repository gets all three manuals, byte-identical to the Collie root', async () => {
    const target = await freshRepo('fresh');
    expect(readdirSync(target).filter((f) => f.startsWith('AGENT-'))).toEqual([]);

    const code = await box.cli(ARGS, undefined, { cwd: target });
    expect(code).toBe(0);

    for (const manual of MANUALS) {
      expect(existsSync(join(target, manual))).toBe(true);
      expect(
        readFileSync(join(target, manual)).equals(readFileSync(join(collieRoot, manual))),
      ).toBe(true);
    }
    expect(existsSync(join(target, '.collie', 'collie.toml'))).toBe(true);
    expect(existsSync(join(target, '.collie', 'batches'))).toBe(true);
    const gitignore = readFileSync(join(target, '.gitignore'), 'utf8').split('\n');
    expect(gitignore).toContain('.collie/runs/');
    expect(gitignore).toContain('.collie/heartbeat.json');

    const lines = outputLines();
    const configAt = lines.indexOf(CONFIG_LINE);
    expect(configAt).toBeGreaterThanOrEqual(0);
    for (const manual of MANUALS) {
      const at = lines.indexOf(`created ${manual}`);
      expect(at).toBeGreaterThan(configAt);
    }
  });

  it('S2: an existing AGENT-worker.md is left untouched, with and without --force', async () => {
    const target = await freshRepo('own-manual');
    const own = '# 我们自己的 worker 手册\n\n不许被覆盖。\n';
    writeFileSync(join(target, 'AGENT-worker.md'), own);

    expect(await box.cli(ARGS, undefined, { cwd: target })).toBe(0);
    expect(readFileSync(join(target, 'AGENT-worker.md'), 'utf8')).toBe(own);
    expect(outputLines()).toContain('left AGENT-worker.md (already exists)');
    for (const manual of ['AGENT-tester.md', 'AGENT-reviewer.md']) {
      expect(existsSync(join(target, manual))).toBe(true);
      expect(
        readFileSync(join(target, manual)).equals(readFileSync(join(collieRoot, manual))),
      ).toBe(true);
    }

    expect(existsSync(join(target, '.collie', 'collie.toml'))).toBe(true);
    expect(await box.cli([...ARGS, '--force'], undefined, { cwd: target })).toBe(0);
    expect(readFileSync(join(target, 'AGENT-worker.md'), 'utf8')).toBe(own);
  });

  it('S3: a missing manual in manualsDir fails with exit 1 and writes nothing', async () => {
    const target = await freshRepo('missing-manual');
    const manualsDir = join(box.dir, 'manuals');
    mkdirSync(manualsDir);
    for (const manual of ['AGENT-worker.md', 'AGENT-tester.md']) {
      copyFileSync(join(collieRoot, manual), join(manualsDir, manual));
    }
    const extra = { cwd: target, manualsDir };

    const code = await box.cli(ARGS, undefined, extra as unknown as Partial<CliDeps>);
    expect(code).toBe(1);
    expect(box.output.join('')).toContain('AGENT-reviewer.md');
    expect(existsSync(join(target, '.collie'))).toBe(false);
    expect(existsSync(join(target, '.gitignore'))).toBe(false);
    expect(readdirSync(target).filter((f) => f.startsWith('AGENT-'))).toEqual([]);
  });
});
