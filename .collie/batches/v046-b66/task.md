---
schema_version: 1
run_id: r-20261211235651
batch_id: v046-b66
base_sha: c8ed1c3cd0db93d8693cea4cdaa25fd14812dca8
created_at: 2026-12-11T23:56:51.833Z
attempt: 1
interrupted_at: null
issued_by: collie
---

# 批次 v046-b66：测试补硬（五）：固定版本目录的三处（只改测试）

## 你的身份与边界

你的身份、权限边界与工作协议见 `AGENT-worker.md`，全局铁律见 `CONSTRAINTS.md`，
方案来源见 `SPEC.md`。本文件只做本批次提醒。

## 本批次条目（2 个）

1. 读 SPEC 16.34 里 v046-b57 那一段与 16.42。`test/follow.test.ts` 加一组用例，`describe` 的标题是 `pinned dir integrity: HEAD comparison, node_modules link, short sha reuse (SPEC 16.34, v046-b66)`，搭法照这个文件里固定版本目录的几条用例（注入的 `pinnedParentDir`、假子进程、假时钟）。三条，每一条都要在实现改坏时变红：
   - **HEAD 的比较。** 先让 `follow` 建出固定版本目录，再在这个目录里 `git checkout --detach` 到另一个提交（工作区是干净的），换一个基准提交跑一轮：目录被重建，`git -C <目录> rev-parse HEAD` 等于固定版本提交的 40 位 sha。把 `src/follow.ts` 里比较 HEAD 的那一步拿掉，这条用例必须失败。
   - **`node_modules` 链接。** 沙箱里提交一份 `package-lock.json`，与固定版本提交里的相同，让固定版本目录里建出指向沙箱 `node_modules` 的链接（沙箱里先建一个 `node_modules` 目录、放一个文件，并把 `node_modules` 写进沙箱的 `.gitignore`）；删掉固定版本目录里一个被跟踪的文件，换一个基准提交再跑一轮：沙箱 `node_modules` 里那个文件还在；重建之后的目录里 `node_modules` 又是链接、指向同一份；`git worktree list` 里这个固定版本目录只出现一次。把「只断开链接」改成先删链接指向的那一份，这条用例必须失败。
   - **短 sha 的复用。** next.md 的「固定版本」写 7 位短 sha；跑一轮让目录建出来，往里放一个没有被跟踪的 `marker.txt`，换一个基准提交再跑一轮：`marker.txt` 还在（目录完好，直接复用）；假的子进程收到的 `npm ci` 仍然只有第一轮那一次。把「先解析成 40 位再比」那一步拿掉，这条用例必须失败。
2. 只加不改：不改任何已有断言，不动 `src/` 下任何文件。R1 查过：`test/follow.test.ts` 里关于固定版本目录的用例只造过「目录不存在」「锁文件不同」「`npm ci` 失败」三种；`test/acceptance/v046-b57/` 的 S3 靠的是 `git status` 失败，不守 HEAD 的比较。

## 验收标准（可机器判定）

| 说明 | 命令 | 期望 |
|---|---|---|
| 代码规范零错误 | `npm run lint` | exit 0 |
| 类型检查零错误 | `npm run typecheck` | exit 0 |
| 全部测试通过（含各批次的验收测试） | `npm test` | exit 0 |
| 这个测试文件通过 | `npm test -- test/follow.test.ts` | exit 0 |
| 新的一组用例在 | `grep -qF "pinned dir integrity: HEAD comparison, node_modules link, short sha reuse (SPEC 16.34, v046-b66)" test/follow.test.ts` | exit 0 |

## 本批次额外禁止

- 改动任何受保护路径；改 `src/` 下任何文件；改 `test/follow.test.ts` 之外的文件
- 改写或删去任何已有断言；把新用例写成永远通过的
- 在系统临时目录里留下固定版本目录；新增依赖

## 汇报要求

完成后写 `.collie/batches/v046-b66/report.md`：固定四段（做了什么 / 测试结果 / 偏离或疑问 / 下一步建议）
+ 尾部围栏 JSON 块，格式见 SPEC 3.4。
写完后以 `report(collie): v046-b66` 为提交信息单独提交并推送该文件。
