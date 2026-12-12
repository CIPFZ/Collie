# 批次 v046-b66 汇报

## 做了什么

1. 在 `test/follow.test.ts` 末尾新加一组 `describe('pinned dir integrity: HEAD comparison, node_modules link, short sha reuse (SPEC 16.34, v046-b66)')`，
   搭法和已有的固定版本目录用例一样：`Sandbox`、注入的 `pinnedParentDir`（放在 `box.dir/pinned` 下，随沙箱一起删）、假子进程（preflight 成功、`run --continue` 每次建一个新的 `q-` 目录、report 成功、记 `npm ci` 次数）、假时钟。
   每条都是先跑一轮建出固定版本目录，再提交一个新的基准提交、改 next.md 指向它，跑第二轮。
   - **HEAD 的比较**：第一轮后在固定版本目录里 `git checkout -q --detach <另一个提交>`（"ops: next -> run" 那个提交），并断言工作区 `status --porcelain --untracked-files=no` 为空；第二轮后同一个目录 `rev-parse HEAD` 是 40 位、等于固定版本提交。
   - **`node_modules` 链接**：沙箱提交 `package-lock.json`、`tracked.txt`，`.gitignore` 加 `node_modules/`，这个提交即固定版本；沙箱建 `node_modules/keep.txt`。第一轮后断言目录里 `node_modules` 是链接、realpath 指向沙箱 `node_modules`、没有 `npm ci`。删掉目录里的 `tracked.txt` 后跑第二轮：`keep.txt` 还在、内容不变；`tracked.txt` 回来；`node_modules` 又是指向同一处的链接；`git worktree list --porcelain` 里这个目录只出现一次。
   - **短 sha 的复用**：next.md 的「固定版本」写 7 位；第一轮后目录 HEAD 为完整 sha、`npm ci` 1 次（沙箱没有锁文件）；放未跟踪的 `marker.txt`，第二轮后 `marker.txt` 还在、`npm ci` 仍是 1 次。
   - 只新增了两个 `node:fs` 的 import（`lstatSync`、`realpathSync`）。
2. 只加不改：`git diff` 为 191 行新增、0 行删除；没有动 `src/` 或别的文件。

变异核对（手工临时改 `src/follow.ts`，每次跑完即还原，未提交）：
- 删掉 `if (head !== pinnedFullSha) return false;` → 只有 HEAD 那条失败；
- 断开链接前先 `rmSync(realpathSync(child), { recursive: true })` → 只有 node_modules 那条失败；
- 删掉 `pinnedFullSha = await revParse(root, pinnedSha);` → 只有短 sha 那条失败。

## 测试结果

- `npm run lint`：exit 0（Prettier 全部通过）
- `npm run typecheck`：exit 0
- `GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 npm test`：Test Files 121 passed (121)，Tests 1815 passed (1815)
- `npm test -- test/follow.test.ts -t "pinned dir integrity"`：3 passed | 35 skipped
- `npm run test:mutation`：`mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0`
- 系统临时目录下没有 `collie-r2-*` 目录（`ls /tmp | grep -c collie-r2` 为 0）

## 偏离或疑问

无。没有改写或删除任何已有断言，没有改 `scripts/mutation.ts`。
说明一点：node_modules 那条用「删掉一个被跟踪的文件」弄坏目录，用的是专门提交的 `tracked.txt`；worktree 登记用 `--porcelain` 输出按路径（原路径或 realpath）精确计数。

## 下一步建议

可以考虑把本批次的三处变异（HEAD 比较、只断开链接、短 sha 解析）加进 `scripts/mutation.ts` 清单，让后续回归由变异检查自动守着。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b66",
  "head_sha": "90777321a349f9833f422d9ba0e382cd246ae006",
  "claims": {
    "commits": ["90777321a349f9833f422d9ba0e382cd246ae006"],
    "tests_passed": 1815,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
