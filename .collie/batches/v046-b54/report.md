# 批次 v046-b54 汇报

## 做了什么

只改测试与变异清单，`src/` 一个文件都没动（三个条目都要求「把实现改回去这条用例必须失败」，所以用例必须对现状通过、对变异失败）。

**条目 1：`test/runner-claude.test.ts` 加一条守单一定义。**
在 `describe('runner-claude: tools whitelist and disallowedTools (SPEC 11.2 v03-b02)', …)` 里、
已有的 `worker options do NOT contain disallowedTools` 之后加了一条
`takes disallowedTools from FORBIDDEN_WRITE_TOOLS instead of its own literals (SPEC 16.33)`。它读
`src/runner/claude.ts` 的源码文本，断言两件事：

- 有一行同时是 `import` 语句（行首 `import`）、带 `'../roles/reviewer.js'`、并且提到 `FORBIDDEN_WRITE_TOOLS`；
- 去掉以 `//` 开头的行之后，剩下的代码里没有 `'MultiEdit'`、`'NotebookEdit'` 这两个带引号的字面。

读源码而不是读 `queryOptions` 是有意的：两种写法交给 SDK 的 `disallowedTools` 完全相同，
`toEqual(['MultiEdit','NotebookEdit'])` 那条旧用例两边都过；能区分「同一份定义」与「抄了一份内容相同的字面」的只有源码文本。
注释里出现这两个名字不算（铁律 26：检查要排除注释），所以过滤只按行首 `//` 做，与 SPEC 16.33 写在注释里的原因说明共存。

按 task 要求实测了「换成字面就失败」：临时把 `[...FORBIDDEN_WRITE_TOOLS]` 改成 `['MultiEdit', 'NotebookEdit']`，
新用例在 `expect(code).not.toContain("'MultiEdit'")` 上失败（87 passed / 1 failed），随后 `cp` 回原文件，
`git diff --stat src/runner/claude.ts` 为空，提交里没有 `src/` 的改动。

**条目 2：`scripts/mutation.ts` 加 `runner-disallowed-one-definition`。**
- 清单末尾新增一节 `── Runner (1) ──`，项的内容与 task 给定的一致：`original` 是
  `const reviewerDisallowedTools: string[] = [...FORBIDDEN_WRITE_TOOLS];`，`replacement` 是
  内容相同的字面数组。附了两行注释说明为什么行为相同、需要认的是单一定义。
- `testFilesFor` 加 `case 'src/runner/claude.ts': return ['test/runner-claude.test.ts'];`。
- 项数注释从 `48 items` 改成 `49 items`，并在括号里的沿革中追加 `v046-b54: runner-disallowed-one-definition`。
- 没有加进 `test/invariants.test.ts`（task 明确说明理由：变异副本不带 `.git`，那份跑不起来）；
  新用例读的是 `import.meta.dirname/../src/runner/claude.ts`，而 `scripts/mutation.ts` 的 `toCopy` 里有 `src`，副本里能读到。
- 单项实跑过：`npx tsx scripts/mutation.ts --only runner-disallowed-one-definition` → `caught`；
  `--list | wc -l` = 49，`--list | grep -x runner-disallowed-one-definition` 命中。

**条目 3：`test/why.test.ts` 加 `test_gaps:` 行位置用例。**
在 `describe('why — hand-written fixtures (SPEC 13.4)')` 末尾、`old journal without max_turns` 之后，
加 `test_gaps line follows the reviewer line (v046-b54)`：手写一份带 `reviewer.verdict`（`test_gaps: ['S2 只断言了不报错']`）的 journal，
`formatWhy` 后拆行，找第一条以 `test_gaps:` 开头的行，断言它的下标 > 0 且前一行以 `reviewer: ` 开头。
同样实测了「把位置挪前面就失败」：临时把 `src/view.ts` 里 `test_gaps:` 的 `push` 挪到 reviewer 行之前，新用例在
`expect(lines[gapIndex - 1]?.startsWith('reviewer: '))` 上失败（28 passed / 1 failed），随后从备份恢复，`src/view.ts` 无改动。
三处都只是加：没有改写或删除任何已有断言，没有动变异清单里已有的项。

## 测试结果

全部在本机实跑，数字取自提交前那一次：

```
npm run lint      → exit 0（eslint 无输出；prettier: All matched files use Prettier code style!）
npm run typecheck → exit 0（tsc -p tsconfig.json 无输出）
npm test          → exit 0：Test Files 104 passed (104)，Tests 1690 passed (1690)，Duration 22.69s
npx tsx scripts/mutation.ts --only runner-disallowed-one-definition
                  → mutation: caught 1 survived 0 invalid 0 timeout 0 stale 0
npx tsx scripts/mutation.ts --list | grep -qx runner-disallowed-one-definition → exit 0
```

`npm test` 加了 3 条用例（runner-claude 1 条、why 1 条；第 3 条就是 mutation 清单项本身，不是测试），
上一轮基线 1687 → 本轮的 1690。

## 偏离或疑问

- **没有跑全量 `npm run test:mutation`。** 只实跑了新增的那一项（17.98s）。49 项全量按这个速度约 15 分钟，
  而本轮的改动不触碰任何已有项盯着的代码行（`original` 字符串一个没改），旧项的 `stale` 判定不可能受影响。
  R2 取证时会跑全量，以那次为准。
- 新用例按行首 `//` 过滤注释，而不做完整的「注释/字符串」解析：本项目代码风格里块注释 `/* … */` 单独成行且以 ` * ` 开头，
  `claude.ts` 里目前没有在块注释里写 `'MultiEdit'` 这类引号字面；如果将来有人那样写，这条用例会误报。属于可接受的近似，
  与 `test/invariants.test.ts` 里既有的 grep 式不变量同一类做法。
- 其余与 SPEC 16.34 和 task 一致，没有需要决策的开放问题。

## 下一步建议

- 第三十七次队列剩下 b55（`bash_deny` 查每一段）、b56（`follow` 每圈带时间）、b57（复用固定版本目录前先查完整）；
  本批次只做测试，不占它们的前提。
- 若 R2 跑全量变异时 `runner-disallowed-one-definition` 之外的项出现 `survived`，那不是本批次的改动引起的——
  本批次唯一的 `src/` 相关改动是清单项本身。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b54",
  "head_sha": "0b65c953e8513b13422fde9e973acfbfd9e81a00",
  "claims": {
    "commits": ["0b65c953e8513b13422fde9e973acfbfd9e81a00"],
    "tests_passed": 1690,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
