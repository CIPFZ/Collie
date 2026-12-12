// Acceptance tests for v046-b75 — [保持] scenario K1 (SPEC 16.50): the config
// part of `collie init` keeps working as before.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../src/config.js';
import { git } from '../../../src/git.js';
import { Sandbox } from '../../support/sandbox.js';

let box: Sandbox;

async function freshRepo(name: string, origin?: string): Promise<string> {
  const dir = join(box.dir, name);
  mkdirSync(dir);
  await git(dir, ['init', '-q']);
  if (origin !== undefined) await git(dir, ['remote', 'add', 'origin', origin]);
  return dir;
}

beforeEach(async () => {
  box = await Sandbox.create();
});

afterEach(() => {
  box.dispose();
});

describe('v046-b75: init config behaviour is unchanged', () => {
  it('K1: existing collie.toml without --force exits 1 and writes nothing (no manuals either)', async () => {
    const tomlBefore = box.read('.collie/collie.toml');
    const ignoreBefore = box.read('.gitignore');
    expect(existsSync(join(box.root, 'AGENT-tester.md'))).toBe(false);

    expect(await box.cli(['init', '--repo', 'https://github.com/acme/widgets'], undefined)).toBe(1);
    expect(box.output.join('')).toContain('already exists');
    expect(box.read('.collie/collie.toml')).toBe(tomlBefore);
    expect(box.read('.gitignore')).toBe(ignoreBefore);
    expect(existsSync(join(box.root, 'AGENT-tester.md'))).toBe(false);
  });

  it('K1: non-GitHub origin without --repo exits 1, asks for --repo and writes nothing', async () => {
    const target = await freshRepo('gitlab', 'https://gitlab.example/a/b.git');
    expect(await box.cli(['init', '--name', 'widgets'], undefined, { cwd: target })).toBe(1);
    expect(box.output.join('')).toContain('pass --repo <url>');
    expect(existsSync(join(target, '.collie'))).toBe(false);
    expect(existsSync(join(target, '.gitignore'))).toBe(false);
    expect(readdirSync(target).filter((f) => f.startsWith('AGENT-'))).toEqual([]);
  });

  it('K1: a GitHub SSH origin becomes an https repo URL; the output starts with the created line', async () => {
    const target = await freshRepo('ssh', 'git@github.com:Acme/widgets.git');
    expect(await box.cli(['init', '--name', 'widgets'], undefined, { cwd: target })).toBe(0);
    expect(loadConfig(target).project).toEqual({
      name: 'widgets',
      repo: 'https://github.com/Acme/widgets',
    });
    expect(box.output.join('').split('\n')[0]).toBe(
      'created .collie/collie.toml for widgets (https://github.com/Acme/widgets)',
    );
  });

  it('K1: .gitignore keeps existing lines and never duplicates entries', async () => {
    const target = await freshRepo('ignore');
    writeFileSync(join(target, '.gitignore'), 'node_modules\n.collie/runs/\n');
    const args = ['init', '--repo', 'https://github.com/acme/widgets', '--name', 'widgets'];
    expect(await box.cli(args, undefined, { cwd: target })).toBe(0);
    expect(await box.cli([...args, '--force'], undefined, { cwd: target })).toBe(0);
    const lines = readFileSync(join(target, '.gitignore'), 'utf8').split('\n');
    expect(lines.filter((l) => l === 'node_modules')).toHaveLength(1);
    for (const entry of ['.collie/runs/', '.collie/heartbeat.json']) {
      expect(lines.filter((l) => l === entry)).toHaveLength(1);
    }
  });
});
