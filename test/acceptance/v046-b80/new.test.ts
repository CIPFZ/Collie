import { describe, expect, it } from 'vitest';
import { BacklogError, parseBacklog } from '../../../src/backlog.js';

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

describe('v046-b80 new: old acceptance tests can be authorised', () => {
  it('S1: keep.test.ts of another batch plus eslint.config.js are read in order', () => {
    const text = backlogAllowedProtected([
      '- test/acceptance/v046-b69/keep.test.ts',
      '- eslint.config.js',
    ]);
    const batch = parseBacklog(text)[0];
    expect(batch?.id).toBe('v99-b01');
    expect(batch?.allowed_protected).toEqual([
      'test/acceptance/v046-b69/keep.test.ts',
      'eslint.config.js',
    ]);
  });

  it('S1: new.test.ts of another batch alone is read', () => {
    const text = backlogAllowedProtected(['- test/acceptance/v046-b69/new.test.ts']);
    const batch = parseBacklog(text)[0];
    expect(batch?.id).toBe('v99-b01');
    expect(batch?.allowed_protected).toEqual(['test/acceptance/v046-b69/new.test.ts']);
  });

  it.each(['test/acceptance/v99-b01/keep.test.ts', 'test/acceptance/v99-b01/new.test.ts'])(
    'S2: a batch naming its own %s is rejected',
    (path) => {
      const text = backlogAllowedProtected([`- ${path}`]);
      expect(() => parseBacklog(text)).toThrow(BacklogError);
      let caught: unknown;
      try {
        parseBacklog(text);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(BacklogError);
      const message = (caught as Error).message;
      expect(message).toContain(path);
      expect(message).toContain('a batch cannot authorise its own acceptance tests');
    },
  );
});
