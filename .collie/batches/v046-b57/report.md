# 批次 v046-b57 汇报

## 做了什么

只改 `src/follow.ts` 一个文件（条目 1、2 的全部内容）。

**1. 复用固定版本目录之前先查它完整（SPEC 16.34 / 14.44 留下那一条）。**

`preparePinnedR2` 原来是 `if (existsSync(pinnedDir)) return pinnedDir;`，现在目录已存在时先做两项检查，新增 `isPinnedDirIntact(dir, pinnedFullSha)`：

- `git -C <目录> rev-parse HEAD`，取 trim 后的输出，必须**逐字等于**固定版本提交的 40 位 sha；命令失败（目录已不是 git 工作区，例如 `.git` 那个文件没了）也算不完整。
- `git -C <目录> status --porcelain --untracked-files=no`，输出 trim 后必须为空；这样就只算被删、被改的被跟踪文件，未跟踪的东西（`node_modules` 的链接、`marker.txt` 这类）不影响判定。

两项都成立才 `return pinnedDir` 复用。有一项不成立：

- `removePinnedDir(dir)`：只删这一个路径。用 `lstatSync` 判断目标本身，目录则逐个 entry 处理——符号链接（`node_modules`）只 `unlinkSync` 断开，不去动它指向的那一份；其余条目 `rmSync({recursive:true})`；最后 `rmdirSync` 删掉自己。目标不是目录（文件、符号链接）时直接 unlink。这样不会碰到父目录里的任何别的东西，因为所有操作都以 `pinnedDir` 或它的子路径为参数。
- `git -C <root> worktree prune`（在注入的仓库根上跑，清掉刚被删除那一份的登记）。
- 然后落到与「目录不存在」完全相同的代码路径：`git worktree add --detach --quiet <目录> <sha>`，再照旧比 `package-lock.json`：相同则链接 `node_modules`，不同或读不到则 `npm ci`。命名（`collie-r2-<项目名>-<sha 前 12 位>`）、第一次新建的办法、`npm ci` 失败时 `git worktree remove --force` + 抛错、外层的「通知一次 + 退避」都没有动。

**一处实现细节需要说明：短 sha 的解析。** `固定版本` 在 `handoff.ts` 里按 `/^[0-9a-f]{7,40}$/` 校验，真实任务书写的是 7 位（当前是 `99016b7`），而 `rev-parse HEAD` 永远给 40 位。若直接拿两者比较，真实运行时每一圈都会判成「不完整」，把好好的固定版本目录删掉重建、每圈跑一次 `npm ci`——验收用例（固定版本写的是 40 位）反而看不出来。所以目录已存在时先用 `revParse(root, pinnedSha)`（`src/git.ts` 里现成的 `rev-parse --verify --end-of-options <rev>^{commit}`）在主仓库把它解析成 40 位再比。解析失败时保留原样传下去：那种情况下面的 `git worktree add` 也会失败，走的是既有的「准备失败 → 通知 + 退避」路径。这一步只在目录已存在时多跑一次 git，目录不存在时行为与原来逐字相同。

**2. 没有改别的文件，也没有改任何已有断言。** `git diff --stat` 只有 `src/follow.ts`（+62/−3）。`test/follow.test.ts` 一字未动；本批次新增的验收用例全部通过，不需要为它改动既有测试。

**验收命令的第 4 条**（`npm test -- test/acceptance/v046-b57`）通过，`new.test.ts` 的三条（S1/S2/S3）与 `keep.test.ts` 的五条（K1~K5）都绿。

**自测（不属于提交内容，仅供审核参考）：** 为了确认新用例真的守着新行为，把 `isPinnedDirIntact` 临时改成 `return true;` 跑了一次 `test/acceptance/v046-b57`：S1、S2、S3 三条全红（S3 报 `git rev-parse HEAD failed ... not a git repository`），K1~K5 仍绿。随后用备份还原，`git diff` 复核与提交内容一致，再跑全量 1733 条全过。

## 测试结果

实跑命令与输出（都在提交前、本机主仓库里跑的）：

```
$ npm run lint
> eslint . && prettier --check .
Checking formatting...
All matched files use Prettier code style!            (exit 0)

$ npm run typecheck
> tsc -p tsconfig.json                                (exit 0)

$ npm test
 Test Files  112 passed (112)
      Tests  1733 passed (1733)
   Duration  23.23s

$ npm test -- test/acceptance/v046-b57   （实际用 npx vitest run test/acceptance/v046-b57）
 Test Files  2 passed (2)
      Tests  8 passed (8)
   Duration  1.59s

$ npm run test:mutation
All mutations caught ✓
mutation: caught 49 survived 0 invalid 0 timeout 0 stale 0
```

变异清单一项没动：新代码没有被清单里任何一项盯着的那一行，所以没有 `stale`。

## 偏离或疑问

- **短 sha → 40 位的那次 `revParse`（上面已说明）**。SPEC 16.34 写的是「`rev-parse HEAD` 等于固定版本提交的 40 位 sha」，但 `固定版本` 允许 7~40 位、真实任务书用的是 7 位；不做解析会让「完整性检查」在真实运行里变成「每圈重建」。任务行没提这一点，我按 SPEC 的意图（比 40 位）实现，把解析放在比较之前，并在报告里留痕供 R1 裁定措辞。
- 解析失败时的兜底是「保留原样、让它像未解析一样比」，结果是判为不完整 → 删目录 → `git worktree add` 也失败 → 通知 + 退避。也就是说，如果将来 `固定版本` 指向的提交从主仓库对象库里消失了，旧的固定版本目录会被删掉而不是继续被复用。本项目的固定版本都是 main 上的历史提交，正常不会出现；若 R1 认为这种情况也该保住旧目录，需要改判据（例如允许前缀匹配），我没有自行放宽。
- 任务行外的一点观察，没有改：`git worktree prune` 会顺带清掉主仓库里**其它**已经失效的 worktree 登记（目录已不存在的那种）。它只删 `.git/worktrees/` 下的登记，不删任何目录，符合「只删这一个路径」；但如果主仓库里恰好还有另一个被清空的 `collie-r2-` 目录，它的登记也会一起被清掉，下一圈会照不存在重建（结果正确，只是多一次 `npm ci`）。
- 其余无。

## 下一步建议

- 建议 reviewer 重点看两处：`removePinnedDir` 对符号链接只 `unlink` 的处理（`node_modules` 指向的那一份不能被碰），以及短 sha 解析这一步是不是符合 SPEC 意图。
- 本批次了结了 14.44 留下的那条（系统临时目录被定期清理、复用时不检查完整性）。下一次真实队列如果跑在 `/tmp` 会被清理的机器上，这一处就会自己重建并通知——值得在下一轮队列的裁定里核一次实际表现。
- 任务信封点名的 S3（`.git` 被删）走的是「rev-parse 抛错 → 删 → prune → worktree add」；`git worktree prune` 在这一格是必要的（否则 add 会因登记仍在而报 "already exists"），已有用例守着，不必再加。

```json
{
  "schema_version": 1,
  "batch_id": "v046-b57",
  "head_sha": "83c0e72cb9796dc7806f65e6ae9024f1a4bff4b5",
  "claims": {
    "commits": ["83c0e72cb9796dc7806f65e6ae9024f1a4bff4b5"],
    "tests_passed": 1733,
    "tests_failed": 0,
    "pushed": true,
    "new_deps": [],
    "spec_touched": false
  },
  "open_questions": []
}
```
