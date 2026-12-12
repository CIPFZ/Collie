# 批次 v046-b77 审核

## 读了什么
- diff 范围：`git diff fcbb3615..815add7d -- . ':(exclude).collie/batches'`。只有一个提交 `815add7`，改了 2 个文件：`eslint.config.js` 加 8 行，`test/invariants.test.ts` 加 15 行，没有删除任何行。
- `.collie/batches/v046-b77/task.md` 全文。
- `eslint.config.js` 全文（1–102 行）。
- `SPEC.md` 16.52 节（4084–4091 行）和 14.56 节相关段落（3146–3160 行）。
- `package.json` 20–40 行，确认 `eslint` 早已在 devDependencies 里（第 29 行），不是这批新加的。
- `git diff … -- scripts/mutation.ts`：输出为空。
- `ls test/acceptance/v046-b68/`。v046-b74 的目录已不在树里，它是被拦的批次，验收测试随收尾拿掉了（SPEC 4063 行）。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| 新加一段覆盖，`files` 是 `test/acceptance/**/*.test.ts` | 条目 1 | `eslint.config.js:96` `files: ['test/acceptance/**/*.test.ts'],` | ✓ |
| 这一段里 `@typescript-eslint/no-unnecessary-type-assertion` 设成 `'off'`，不带别的规则 | 条目 1 | `eslint.config.js:97-99` 的 rules 里只有 `'@typescript-eslint/no-unnecessary-type-assertion': 'off',` 这一项 | ✓ |
| 上面写两行注释：实现之后断言变多余、目录受保护测试 agent 不能回来改、SPEC 16.52 | 条目 1 | `eslint.config.js:94-95` "Acceptance tests are written before the implementation, so a cast they need then becomes unnecessary afterwards; the directory is protected and the tester cannot come back (SPEC 16.52)." | ✓ |
| 放在 `test/**/*.ts` 那一段之后 | 条目 1 | 那一段在 84–92 行，新段在 93–100 行，`prettier` 之前 | ✓ |
| 别的段、别的规则都不动 | 条目 1、3，额外禁止 | diff 在 `eslint.config.js` 只有一个 hunk（`@@ -90,5 +90,13 @@`），全是新增行。84–92 行原来的段仍只关 `no-magic-numbers` 和 `no-restricted-syntax` | ✓ |
| 不关 `test/acceptance/` 以外文件的这条规则 | 额外禁止 | 新段的 `files` 只有 `test/acceptance/**/*.test.ts`。另外用实验 2b 验证过：`test/git.test.ts` 上这条规则算出来是 2（error） | ✓ |
| 新用例，标题完全一致 | 条目 2 | `test/invariants.test.ts:787` `it('eslint: acceptance tests are not under no-unnecessary-type-assertion (SPEC 16.52, v046-b77)', async () => {` | ✓ |
| 对 `test/acceptance/v046-b68/new.test.ts`，规则算出来是关的 | 条目 2 | `test/invariants.test.ts:788-797`。用 `new ESLint({ cwd: ROOT }).calculateConfigForFile(...)` 取出严重级别，再 `expect(await severity('test/acceptance/v046-b68/new.test.ts')).toBe(0);` | ✓ |
| 对 `test/git.test.ts`，规则是开的 | 条目 2 | `test/invariants.test.ts:798` `expect(await severity('test/git.test.ts')).toBe(2);` | ✓ |
| 删掉这段覆盖、或把 `files` 改成别的，这条用例必须失败 | 条目 2 | 实验 1、2a、2b、2c 都失败（见下节） | ✓ |
| 不改别的文件 | 条目 3，额外禁止 | `--stat` 只列出 2 个文件，`src/` 和 `vitest.config.ts` 都没动 | ✓ |
| 受保护路径只改点名的 `eslint.config.js`，且不超出条目 | 本批次可改的受保护路径 | 那 8 行就是条目 1 要的内容；`test/acceptance` 下没有提交 | ✓ |
| 不新增依赖 | 额外禁止 | `import { ESLint } from 'eslint'` 用的是已有的 devDependency（`package.json:29`），`package.json` 没改 | ✓ |
| 不删测试、不跳过测试、不改写已有断言 | 额外禁止 | `test/invariants.test.ts` 有两个 hunk：第 7 行新增一行 import，文件末尾（785–799 行）新增一条用例，没有删除行 | ✓ |
| `scripts/mutation.ts` 的清单 | 第 2 节 | diff 为空 | ✓ |
| 不变量数值变化 | — | 无 | — |
| 被改写或删去的断言 | — | 无 | — |

## 做过的实验
每次改动之前都先用 `cp` 把 `eslint.config.js` 备份到 `.scratch/eslint.config.js.bak`，跑完拷回去，再用 `cmp` 确认已还原。下文说的「那条用例」都是用这条命令跑的：`npx vitest run test/invariants.test.ts -t "acceptance tests are not under"`。

0. **基线：** 原样跑那条用例，结果 `Tests  1 passed | 98 skipped (99)`。
1. **删掉整段覆盖**（删 `eslint.config.js:93-100`）：失败，`AssertionError: expected 2 to be +0`，`Tests  1 failed`。
2. **把第 96 行的 `files` 改成三种别的写法：**
   - a. 改成 `['test/acceptance/*.test.ts']`（不再匹配子目录）：失败，`expected 2 to be +0`。
   - b. 放宽成 `['test/**/*.ts']`：失败，`expected +0 to be 2`。这说明第二条断言防得住「范围放宽到别的测试文件」。
   - c. 改成 `['test/acceptance/**/*.spec.ts']`：失败，`expected 2 to be +0`。
3. **把第 98 行的 `'off'` 改成 `'warn'`：** 失败，`expected 1 to be +0`。
4. **确认这段覆盖真的起作用：** 删掉这段后跑 `npx eslint test/acceptance/v046-b68/new.test.ts`，报出 `278:20  error  This assertion is unnecessary … @typescript-eslint/no-unnecessary-type-assertion`；还原后再跑，`exit=0`。
5. 最后 `git status --short` 只剩 `?? .scratch/` 和 `?? node_modules`（链接）。实现文件都已还原。

## 结论与理由
三个条目都做到了：
- 覆盖段的位置、`files`、规则和注释都和条目一致。
- 新用例用 ESLint 的 API 对两个路径各算一次严重级别。删掉覆盖段、把 `files` 改窄、改偏、放宽、把 `off` 改成 `warn`，实验里每一种都让它失败，守得住。

diff 没有超出两个点名的文件，没有新增依赖，没有改动或删除任何断言，额外禁止一条也没有犯。这一批不带情形，没有验收测试要核对。用例名字说的两件事（验收路径上关、普通测试上开），测试里都实际算出来并断言了。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b77",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [],
  "reason": "覆盖段与新用例都按条目做到，范围只在两个点名文件内；删段、改 files（改窄、改偏、放宽）、改成 warn 的实验都让新用例失败，守得住。"
}
```
