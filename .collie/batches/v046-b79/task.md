---
schema_version: 1
run_id: r-20261214114621
batch_id: v046-b79
base_sha: ce6015da3067b7be68c4c7b98e3479e90252869a
created_at: 2026-12-14T11:46:22.043Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b79：测试补硬（十一）：`push` 等的是传进来的时限；`test/notify.test.ts` 不往系统临时目录留目录（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（3 个）

1. 读 SPEC 16.44。`test/git.test.ts` 加一条用例，标题是 `push: the time limit given is the limit used (SPEC 16.44, v046-b79)`：挂一个忽略 `SIGTERM` 的助手（搭法照同一个文件里 v046-b76 加的那条用例；助手脚本、找进程和杀进程的函数用文件里现成的，那一条已经给仓库加过 `origin`，注意别重复加），
   调用 `push(工作目录, 'origin', 'main', 300)`，记下从调用到它带着写明超时的错误返回过了多少毫秒。这段等待必须不少于 200 毫秒、不超过 3000 毫秒。用例结束时把可能残留的进程杀掉。
   把 `src/git.ts` 里 `setTimeout` 的时长改成 `Math.max(timeoutMs, 5000)`，这条用例必须失败；改成 `timeoutMs / 1000`，也必须失败。现在的写法必须通过（R1 量过：时限 300 毫秒，303 毫秒返回）。
2. 读 `test/config.test.ts` 第 338～348 行的做法，照它改 `test/notify.test.ts`：每条用例新建的临时目录（`mkdtempSync(join(tmpdir(), 'notify-test-'))`）必须记下来，在 `afterEach` 里删掉，用例失败时也删。已有的断言一条不改。跑完这一个文件，系统临时目录里不许多出 `notify-test-*` 目录。
3. 只加不改：不改任何已有断言（第 2 条只许加清理），不动 `src/` 下任何文件。R1 查过：`test/git.test.ts` 里带 `SIGTERM` 的用例只有 v046-b76 加的那一条，它只看错误信息和助手进程最后没了没有，不看等了多久；`test/` 下提到 `notify-test-` 的只有 `test/notify.test.ts` 自己；没有用例或不变量守着「测试不往系统临时目录留东西」。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这两个测试文件通过 | `npm test -- test/git.test.ts test/notify.test.ts` | exit 0 |
| 新的一条用例在 | `grep -qF "push: the time limit given is the limit used (SPEC 16.44, v046-b79)" test/git.test.ts` | exit 0 |
| 跑完 `test/notify.test.ts`，系统临时目录里没有新留下的目录 | `npm test -- test/notify.test.ts && [ -z "$(find "${TMPDIR:-/tmp}" -maxdepth 1 -name 'notify-test-*' -newer package.json -print -quit)" ]` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 测试里访问网络；把生成的文件留在仓库里、系统临时目录里
- 新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b79/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b79` 为提交信息单独提交并推送该文件。
