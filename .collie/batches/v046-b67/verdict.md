# 批次 v046-b67 审核

## 读了什么
- diff `ca0c2b13..4f2e7029`（不含 `.collie/batches`）：只有一个提交 `4f2e702`，只改了 `test/runner-claude.test.ts`，新增 75 行，没有删除。
- `.collie/batches/v046-b67/task.md` 全文。
- `SPEC.md` 16.43 节（第 3868–3873 行）。第 3810 行是 b60 的落地记录，里面列了 b60 留下的三处缺口。
- `src/runner/claude.ts` 第 370–440 行：`LEADING_KEYWORDS` 和 `splitSimpleCommands`。
- `test/runner-claude.test.ts` 读了这几段：第 15–60 行（`config`、`opts`、`success`、`scripted`），第 904–960 行（v03-b02 那组怎么取钩子），第 1118–1170 行（v03-b03-fix2 那组的角色和 `allowedTools`），第 1718–1795 行（新加的这组）。
- 跑了 `npx vitest run test/runner-claude.test.ts`，每个实验跑一次。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| describe 标题与条目一字不差 | 条目 1 | test/runner-claude.test.ts:1722 `describe('bash_deny split: word start after a quote, elif/else/while/until, comment stops at end of line (SPEC 16.37, v046-b67)'` | ✓ |
| 用 reviewer 的钩子；取钩子的办法照 v03-b02 那组 | 条目 1 | :1727–1745 `getReviewerHook`，做法和 :921–940 `getHook` 一样（`scripted([success()])` → `calls[0]?.options?.hooks?.PreToolUse` → `matchers?.[0]?.hooks[0]`，并对两者做了 `expect`） | ✓ |
| 角色、`allowedTools` 照 v03-b03-fix2 那组（真实 config） | 条目 1 | :1730–1736 `new ClaudeRunner(config, …)`、`role: 'reviewer'`、`allowedTools: config.agent.reviewer.allowed_tools`，和 :1126–1133 一致 | ✓ |
| `echo "a"# ; git push`、`echo 'a'# ; git push` 拒绝 | 条目 1 第一点 | :1767–1773 `toBe('deny')` | ✓（实验 E1：撤掉那一句后两条都变红） |
| while/until/elif/else 四条各自拒绝 | 条目 1 第二点 | :1775–1789，四条 `toBe('deny')` | ✓（实验 E2：每拿掉一个关键字，只有对应那一条变红） |
| 两行 `echo a # x` / `git push` 拒绝 | 条目 1 第三点 | :1792–1794 `decisionFor('echo a # x\ngit push')).toBe('deny')` | ✓（实验 E3 变红） |
| 只加不改，不动 `src/` | 条目 2、额外禁止 | `git diff --stat` 只有 `test/runner-claude.test.ts`，75 行新增，0 行删除 | ✓ |
| 不动已有的 `splitSimpleCommands` 单元测试 | 条目 2 | 新增内容从 :1721 开始，接在那组结尾的 `});`（:1720）之后。diff 没有 `-` 行 | ✓ |
| 只改 `test/runner-claude.test.ts` | 额外禁止 | 同上 | ✓ |
| 不把新用例写成永远通过 | 额外禁止 | 每条都是对返回值直接断言，没有 catch 分支。:1763 还有一条对照用例 `echo "a" ; git log` 断言 `toBeUndefined()`，用来确认这个钩子不会把所有命令都拒掉 | ✓ |
| 不新增依赖 | 额外禁止 | R2：依赖变化 0 项。diff 里没有 package 文件 | ✓ |
| 变异清单 `scripts/mutation.ts` | 第 2 节 | 不在 diff 里 | 无变化 |
| 不变量数值变化 | — | `test/invariants.test.ts` 不在 diff 里 | 无 |
| 被改写或删去的断言 | — | diff 没有删除行 | 无 |

## 情形与验收测试
本批次不带情形（task.md 里没有「本批次情形」一节）。按第 3 节，我核对的是 worker 新加的用例有没有真的构造出用例名里写的情形。用例名和命令一一对应，每条都直接用钩子的结论做断言。下面的实验证明它们都能挡住对应的改坏。

## 做过的实验
改之前把 `src/runner/claude.ts` 备份到 `.scratch/claude.ts.bak`。每个实验结束后拷回去，用 `cmp` 确认一致（每次都输出 `restored`）。全部做完后 `git status --short` 只剩 `?? .scratch/` 和本来就在的 `?? node_modules`。

- **E1**：删掉 `src/runner/claude.ts:422` 开引号分支里的 `wordStart = false;`，然后跑 `npx vitest run test/runner-claude.test.ts`。
  结果是 `× denies echo "a"# ; git push …`、`× denies echo 'a'# ; git push …`，`Tests 2 failed | 98 passed (100)`。
- **E2**：在 `:377` 的 `LEADING_KEYWORDS` 里每次只拿掉一个关键字，跑同一个文件：
  - 拿掉 `while`：`× denies while git push; do break; done`，`1 failed | 99 passed`
  - 拿掉 `until`：`× denies until git push; do :; done`，`1 failed`
  - 拿掉 `elif`：`× denies if false; then :; elif git push; then :; fi`，`1 failed`
  - 拿掉 `else`：`× denies if true; then :; else git push; fi`，`1 failed`
- **E3**：把 `:428` 的 `i = newline - 1;` 改成 `i = newline;`，让注释连换行一起吃掉。
  结果是 `× denies git push on the line after a trailing comment`。另外，已有的单元测试 `× drops a comment to the end of its line, keeping the newline as a separator` 也变红了，`2 failed | 98 passed`。新用例达到了要求。

本批次只改测试，不改任何规矩，所以第 5 节第 3 类实验（试写法的边界）不适用。

## 结论与理由
条目 1 要求的三点全部有用例，标题、取钩子的办法、角色和 `allowedTools` 都照指定的组来写。条目 2 的「只加不改」从 diff 上可以确认：只改了一个文件，没有删除行。条目点名的每一种改坏方式我都实际做了一遍，对应的用例都变红，其他用例不受影响。没有越界，也没有改动任何断言。结论是 PASS。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b67",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "新增一组 9 条用例，标题、钩子取法、角色与 allowedTools 均照条目；逐一撤掉开引号清词首标志、while/until/elif/else 四个关键字、注释只吃到行尾，对应用例均变红；diff 只加不改，仅触及 test/runner-claude.test.ts。"
}
```
