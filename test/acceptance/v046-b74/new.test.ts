// Acceptance tests for v046-b74 — [新] scenario S1: the time limit of
// `push` in src/git.ts is a required argument, so a call that leaves it out is
// a type error.
//
// The check type-checks an in-memory probe file (never written to disk) that
// imports `push` from src/git.ts, with the repository's own tsconfig options.
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const REPO = resolve(import.meta.dirname, '..', '..', '..');
const PROBE_PATH = join(import.meta.dirname, '__push_arity_probe__.ts');

const PROBE_LINES = [
  "import { push } from '../../../src/git.js';",
  '',
  'export async function probe(cwd: string): Promise<void> {',
  "  await push(cwd, 'origin', 'main');",
  "  await push(cwd, 'origin', 'main', 1000);",
  '}',
  '',
];
const PROBE_TEXT = PROBE_LINES.join('\n');
/** 0-based line numbers of the two calls in the probe. */
const LINE_WITHOUT_LIMIT = 3;
const LINE_WITH_LIMIT = 4;

function compilerOptions(): ts.CompilerOptions {
  const configPath = join(REPO, 'tsconfig.json');
  const read = ts.readConfigFile(configPath, (p) => ts.sys.readFile(p));
  expect(read.error).toBeUndefined();
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, REPO);
  return { ...parsed.options, noEmit: true };
}

/** Diagnostics reported in the probe file, with their 0-based line. */
function probeDiagnostics(): { line: number; text: string }[] {
  const options = compilerOptions();
  const host = ts.createCompilerHost(options, true);
  const same = (p: string): boolean => resolve(p) === resolve(PROBE_PATH);
  const origGetSourceFile = host.getSourceFile.bind(host);
  const origFileExists = host.fileExists.bind(host);
  const origReadFile = host.readFile.bind(host);
  host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) =>
    same(fileName)
      ? ts.createSourceFile(fileName, PROBE_TEXT, languageVersion, true)
      : origGetSourceFile(fileName, languageVersion, onError, shouldCreate);
  host.fileExists = (fileName) => same(fileName) || origFileExists(fileName);
  host.readFile = (fileName) => (same(fileName) ? PROBE_TEXT : origReadFile(fileName));

  const program = ts.createProgram({ rootNames: [PROBE_PATH], options, host });
  const source = program.getSourceFile(PROBE_PATH);
  expect(source).toBeDefined();
  if (source === undefined) return [];
  const diagnostics = [
    ...program.getSyntacticDiagnostics(source),
    ...program.getSemanticDiagnostics(source),
  ];
  return diagnostics.map((d) => ({
    line:
      d.file !== undefined && d.start !== undefined
        ? d.file.getLineAndCharacterOfPosition(d.start).line
        : -1,
    text: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  }));
}

describe('S1: push without a time limit does not type-check', () => {
  it(
    'S1: the 3-argument push call has a type error, the 4-argument call has none',
    { timeout: 60_000 },
    () => {
      const diags = probeDiagnostics();
      // The import resolves and nothing else in the probe is wrong.
      expect(
        diags.filter((d) => d.line !== LINE_WITHOUT_LIMIT && d.line !== LINE_WITH_LIMIT),
      ).toEqual([]);
      expect(diags.filter((d) => d.line === LINE_WITHOUT_LIMIT).length).toBeGreaterThanOrEqual(1);
      expect(diags.filter((d) => d.line === LINE_WITH_LIMIT)).toEqual([]);
    },
  );
});
