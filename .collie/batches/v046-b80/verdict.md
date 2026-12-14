# 批次 v046-b80 审核

## 读了什么
- `.collie/batches/v046-b80/task.md`，全文。
- 提交列表 `git log --format='%h %s' 237412338..4dfc146a -- . ':(exclude).collie/batches'`，共两个提交：`96529df docs: issue v046-b80 task envelope`、`4dfc146 roles: batch authorisation accepts another batch's old acceptance test files`。
- diff 的 `--stat`：改了 `src/backlog.ts`（+29/−2）、`test/acceptance/v046-b80/{MAP.md,new.test.ts,keep.test.ts}`。
- `git log … -- test/acceptance` 只列出信封提交 96529df。
- `src/backlog.ts` 的完整 diff，以及第 386–455 行（`isAllowablePath`、`OLD_ACCEPTANCE_TEST`、`isOwnAcceptanceTest`、`validateAllowedProtected`）。用 `grep` 看了第 518 行的调用处。
- `test/acceptance/v046-b80/` 下的三个文件，全文读过。
- SPEC 16.21 里 v046-b32 那一段（第 3800–3825 行附近），以及 16.56 全文。
- `grep "only .github"`，命中 `test/acceptance/v046-b34/new.test.ts:44,53`。
- `git diff --stat … -- scripts/mutation.ts test/invariants.test.ts` 输出为空。

## 条目要求与额外禁止
| 要求 | 出处 | 证据（文件:行） | 满足 |
|---|---|---|---|
| `isAllowablePath` 多认 `test/acceptance/<批次>/{new,keep}.test.ts`，`<批次>` 只能由字母、数字、连字符组成 | 条目 1 | `src/backlog.ts:410` `const OLD_ACCEPTANCE_TEST = /^test\/acceptance\/[A-Za-z0-9-]+\/(?:new\|keep)\.test\.ts$/;`；`:400` `if (OLD_ACCEPTANCE_TEST.test(path)) return true;` | ✓ |
| 原有三类不变；带 `..`、以 `/` 开头、带 `*` 或 `?` 的先拒 | 条目 1 | `:395` 原样保留，并且在新分支（`:400`）之前；`:396-398` 没动 | ✓ |
| 先查是不是本批次自己的验收测试，是就抛错，信息里有路径和 `a batch cannot authorise its own acceptance tests` | 条目 1 | `:433-439` 用 `isOwnAcceptanceTest(item, batchId)` 判断，抛 `BacklogError(source, labelLine, batchId, "…contains \"${item}\": a batch cannot authorise its own acceptance tests")`；`:414-418` 是精确等于判断 | ✓ |
| 不是本批次的，再照 `isAllowablePath` 查，信息里仍含 `only .github, paths under .github/, eslint.config.js, vitest.config.ts`，只在后面补 | 条目 1、额外禁止 | `:446` 原来那段一字未改，之后补了 `, test/acceptance/<batch>/new.test.ts or keep.test.ts of another batch` | ✓ |
| source、行号、批次号的做法不变 | 条目 1 | 两处都是 `BacklogError(source, labelLine, batchId, …)`，`labelLine` 仍取自 `:431` | ✓ |
| 不改别的文件；`collectEvidence` 不改 | 条目 2 | worker 的提交只动了 `src/backlog.ts`，`src/evidence.ts` 不在 diff 里 | ✓ |
| 不放宽别的路径（目录、MAP.md、别的文件名、`..`） | 额外禁止 | 正则两头都有锚点，文件名只能是 `new` 或 `keep`；见实验 E7 | ✓ |
| 不升 SCHEMA_VERSION，不加依赖 | 额外禁止 | diff 里没有这两处改动，R2 记的依赖变化为 0 项 | ✓ |
| 受保护路径：`test/acceptance` 下的改动只来自信封提交 | 第 2 节 | `git log -- test/acceptance` 只有 96529df | ✓ |
| 变异检查的清单 | 第 2 节 | `scripts/mutation.ts` 没有改动 | ✓ |
| 不变量数值变化 | — | 无 | ✓ |
| 被改写或删去的断言 | — | 无（worker 没有动任何测试文件） | ✓ |

## 情形与验收测试
| 情形 | 对应的用例 | 断言的是不是情形写的结果 | 拿掉这个行为会不会失败 |
|---|---|---|---|
| S1 | new.test.ts 里的 `S1: keep.test.ts … in order`、`S1: new.test.ts … alone` | 是。用 `toEqual` 断言完整数组和次序，也断言了 id | 会。见 E2，两条都失败 |
| S2 | new.test.ts 里的 `S2: a batch naming its own %s`，keep 和 new 各一条 | 是。在 try/catch 外面断言了 `toBeInstanceOf`、含路径、含那句话 | 会。见 E1，两条都失败 |
| K1 | keep.test.ts 里的 K1 | 是。四项都有，次序也断言了 | 原有行为，没撤 |
| K2 | keep.test.ts 里的 K2（七项） | 是。断言了 `BacklogError` 和信息里有那一项 | 会。见 E3，把正则放宽后 4 条失败 |
| K3 | keep.test.ts 里的 K3 | 是。`spec_diff_lines` 为 0，`authorizedDiffLines` 为 1 | 取证逻辑本批没改，没撤 |
| K4 | keep.test.ts 里的 K4 | 是。两项都是 1 | 同上 |

## 做过的实验
每次改之前先备份到 `.scratch/backlog.ts.bak`，试完拷回去，再用 `cmp` 确认已还原（每次都输出 `restored`）。每次跑的都是 `npx vitest run test/acceptance/v046-b80 test/acceptance/v046-b34 test/backlog.test.ts`（E1 只跑了前两个目录里的 b80 和 backlog）。

- **E1**：在 `src/backlog.ts:433` 前加 `false &&`，让查本批次那一步不起作用。结果 `× S2: … keep.test.ts is rejected`、`× S2: … new.test.ts is rejected`，`Tests 2 failed | 49 passed`。
- **E2**：在 `:400` 前加 `false &&`，不再认新的那一类。结果两条 S1 都失败，`Tests 2 failed | 59 passed`。
- **E3**：把 `:410` 的正则放宽成 `/^test\/acceptance\/.*$/`。结果 `rejects test/acceptance/x.test.ts`、K2 的 `v046-b69`、`MAP.md`、`other.test.ts`、`x.test.ts` 失败，`Tests 5 failed | 56 passed`。
- **E4**：把批次名的字符集放宽成 `[A-Za-z0-9._-]+`。结果 `Tests 61 passed (61)`，**没有用例失败**。
- **E5**：去掉正则末尾的 `$`。结果 `Tests 61 passed (61)`，**没有用例失败**。这样改之后，`keep.test.tsx`、`keep.test.ts/x` 都会被放行。
- **E6**：在 `:395` 去掉 `path.includes('..')`。结果 b34 的两条遍历路径用例失败，`Tests 2 failed | 59 passed`。
- **E7（试边界，真实实现）**：写了一个一次性的测试，放到 `test/zz-edge-scratch.test.ts`，跑完已删除。结果如下：
  - 被拒的写法：`test/acceptance/./keep.test.ts`、`v046_b69`、`v046.b69`、`keep.test.tsx`、`keep.test.ts/x`、`v046-b69//keep.test.ts`、`./test/acceptance/…`、多一层目录、`Keep.test.ts`、`keep.test.js`、`v99-b01/MAP.md`、`v99-b01/../v99-b01/keep.test.ts`、`*/keep.test.ts`、带反引号的写法。
  - 放行的写法：`v99-b01x`、`v99-b0`、`v046-b69/new.test.ts`、末尾带空格的写法（列表解析时去掉了空格）。
  - `V99-B01` 也被放行，当作「别的批次」。git 区分大小写，这条授权管不到 `v99-b01` 下的文件，所以不是漏洞。
  - 以上全部符合条目和 SPEC。

最后 `git status --short` 只有 `?? .scratch/` 和 `?? node_modules`，实现文件都已还原。

## 结论与理由
条目 1 的每一项都做到了：判断顺序对，报错信息的写法对，原来那一段一字未改，source、行号、批次号的做法不变。条目 2 也做到了：只改了 `src/backlog.ts`。额外禁止一条没犯，也没有改写任何断言。E1、E2、E3、E6 说明主要行为都有测试守着。E7 试过的边界写法，实现全部处理正确，没有查出实现的缺口，所以判 PASS。

E4 和 E5 两处改坏后没有测试失败。实现本身是对的，这是测试的缺口，记进 `test_gaps`，不影响 PASS。按第 3 节，批次照常通过，队列会停下，等 R1 决定要不要签一批把这两处测试补上。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b80",
  "verdict": "PASS",
  "gaps": [],
  "test_gaps": [
    "K2/S1：没有用例守住 <批次> 只能由字母、数字、连字符组成。把 src/backlog.ts:410 的字符集放宽成 [A-Za-z0-9._-]+ 后全部用例照过，test/acceptance/v046_b69/keep.test.ts、test/acceptance/v046.b69/keep.test.ts 这类写法被拒没有测试守着",
    "K2：没有用例守住正则末尾的锚点。去掉 src/backlog.ts:410 的 `$` 后全部用例照过，test/acceptance/v046-b69/keep.test.tsx、test/acceptance/v046-b69/keep.test.ts/x 会被放行"
  ],
  "reason": "条目 1、2 都做到了，额外禁止一条没犯，也没有改写断言；撤掉本批次自查或新认的那一类，S1、S2 都会失败，边界写法也都处理正确。只有批次名的字符集和正则末尾的锚点两处没有用例守着，记为 test_gaps。"
}
```
