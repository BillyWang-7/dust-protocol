# 版本规范

沙城协议 DUST PROTOCOL 采用 **4 段式版本号**：`V<主>.<里程碑>.<特性>.<迭代>`，例如 `V0.0.0.3`。

| 段位 | 名称 | 何时 +1 | 示例 |
| --- | --- | --- | --- |
| 第 1 位 | 主版本 | 正式版（V1.0.0.0 起） | V0.x → V1.0.0.0 |
| 第 2 位 | 里程碑 | 大节点：联机、新渲染管线、地图编辑器、全新模式 | V0.0.x → V0.1.0.0 |
| 第 3 位 | 特性 | 较大升级：新玩法系统、新地图 / 武器包、AI 2.0、UI 大改 | V0.0.0.x → V0.0.1.0 |
| 第 4 位 | 迭代 | 每次常规升级：修 Bug、平衡、建模 / UI / 音频打磨、AI 调优 | V0.0.0.3 → V0.0.0.4 |

**进位规则**：低位 +1，高位不变；高位 +1 时，它右边的所有低位归零。例如完成一次大升级：`V0.0.0.7 → V0.0.1.0`。

## 每次发版流程（Checklist）

1. 修改源代码，并先更新 `package.json` 的 `version`（唯一版本源，不带 `V`）。
2. 使用 `node build.mjs` 重新生成 `index.html`，确保该版本号同时注入页面与 `GAME_VERSION`。
3. 在 `CHANGELOG.md` 顶部新增本次条目（日期、版本号、新增 / 修复 / 优化）。
4. 更新 `ROADMAP.md`：把本次完成项从“后续版本”移出，并**续写之后的 5 个版本方向 + 长远规划**（每次升级完都必须列出来）。
5. 回归验证：`node tests/gameplay-rules.mjs` 与 `node tests/browser.mjs`。无头浏览器从真实离线 HTML 跑通关键流程，检查脚本错误和外部请求。
6. 提交并打标签（带注释的 tag）：

```bash
git add -A
git commit -m "release: V0.0.0.4 — 一句话摘要"
git tag -a v0.0.0.4 -m "V0.0.0.4: 本次升级要点"
```

## Git 使用约定

- 主分支：`main`；每个版本一个 tag（`v0.0.0.3`、`v0.0.0.4`…），tag 即“可回退的版本快照”。
- 提交信息前缀：`feat:` 新功能、`fix:` 修 Bug、`polish:` 建模/UI/音频打磨、`balance:` 数值平衡、`docs:` 文档、`release:` 发版提交。
- **回退到任意版本**：
  - 推荐独立试玩旧版：`git worktree add --detach ../dust-v0022 v0.0.2.2`，不会切换当前分支。
  - 临时查看 / 试玩某个旧版：`git checkout v0.0.0.3`（之后 `git checkout main` 回来）；
  - 撤销某次改动但保留历史：`git revert <commit>`；
  - 把整个项目恢复到某个旧版本（会丢弃之后未备份的改动，谨慎）：`git reset --hard v0.0.0.3`。
- `index.html` 是构建产物但也是直接可玩的交付物，随版本一起提交；`node_modules/`、`test/`（本地测试脚本与截图）、`.workbuddy/` 不入库。
- 本地仓库身份在 `.git/config` 中设置（首次提交时配置为 `BillyWang-7 <356970337+BillyWang-7@users.noreply.github.com>`），可按需改用自己的 Git 身份。
