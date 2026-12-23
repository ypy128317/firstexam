# Gitflow 规范

本项目严格遵循以下分支模型与协作规则，所有 AI 辅助开发（Agent）同样受此约束。

## 1. 分支模型

| 分支 | 用途 | 允许的操作 | 保护规则 |
| --- | --- | --- | --- |
| `main` | 生产主分支 | 仅接受来自 `dev` 的 PR 合并 | 禁止直接 push、禁止删除、合并必须走 PR、要求审核通过 |
| `dev` | 集成分支 | 接受 `feature/*` 合并；功能完成后推送并发起 PR 到 `main` | 禁止强推 |
| `feature/*` | 功能开发分支 | 从 `dev` 切出，完成后合并回 `dev` 并删除 | 开发期间可自由推送 |

**核心规则：**

1. **主分支代码不允许修改、提交、推送** —— `main` 只通过 PR 接收 `dev` 的合并。
2. 所有 Task 的开发必须基于 `dev` 新建对应的 `feature/<name>` 分支。
3. 在 `feature` 分支开发完毕后合并到 `dev`（使用 `--no-ff` 保留合并记录）。
4. 功能开发完毕后推送 `dev` 分支到远程仓库，然后提交 PR 合并到 `main`。
5. 功能分支合并后删除，保持分支列表整洁。

## 2. 命名规范

- feature 分支：`feature/<简短英文描述>`，例如 `feature/backend-auth`、`feature/frontend-stream`
- 修复分支：`fix/<描述>`
- 提交信息：Conventional Commits

| 类型 | 含义 | 示例 |
| --- | --- | --- |
| `feat` | 新功能 | `feat(chat): 实现 SSE 流式对话接口` |
| `fix` | 缺陷修复 | `fix(auth): 修正登录失败提示文案` |
| `docs` | 文档 | `docs: 补充规格设计文件与计划文档` |
| `chore` | 构建/配置/杂项 | `chore(docker): 新增前端多阶段 Dockerfile` |
| `refactor` | 重构 | `refactor(chat): 抽取 SSE 事件编码函数` |

## 3. 标准操作流程

### 3.1 开始一个新任务

```bash
# 1. 确保位于 dev 且为最新
git checkout dev
git pull origin dev

# 2. 从 dev 切出 feature 分支
git checkout -b feature/backend-auth
```

### 3.2 开发与提交

```bash
git add .
git commit -m "feat(auth): 实现注册登录接口与 JWT 鉴权"
```

### 3.3 合并回 dev

```bash
git checkout dev
git pull origin dev
git merge --no-ff feature/backend-auth -m "merge: 合并 feature/backend-auth 到 dev"
git branch -d feature/backend-auth

# 推送 dev 到远程
git push origin dev
```

### 3.4 发布：dev → main（PR 流程）

```bash
git push origin dev
# 在 GitHub / GitLab / Gitee 网页端：
# 1. 新建 Pull Request：base = main，compare = dev
# 2. 填写标题与说明，关联任务
# 3. 至少 1 人 Review 通过后点击 Merge（推荐 --no-ff）
# 4. 合并后打标签
git checkout main
git pull origin main
git tag -a v1.0.0 -m "第一周周考：DeepSeek 聊天页面 v1.0.0"
git push origin v1.0.0
```

## 4. 远程仓库保护配置

> 创建远程仓库后，由仓库管理员在网页端完成以下设置，确保“main 分支不允许删除、推送，合并必须提交 PR”。

### 4.1 GitHub

1. 推送初始分支：`git remote add origin <仓库地址>`，`git push -u origin main dev`
2. 进入仓库 **Settings → Branches → Add branch protection rule**（或 Rulesets）
3. Branch name pattern 填 `main`，勾选：
   - [x] Require a pull request before merging（必须 PR）
     - Require approvals: 1
   - [x] Require status checks to pass
   - [x] Do not allow bypassing the above settings
   - [x] Restrict deletions（禁止删除）
   - [x] Block force pushes（禁止强推）
4. 如需禁止任何人（包括管理员）直接推送 `main`，在 Rulesets 中启用 **Restrict updates** 并将 bypass 列表留空
5. 对 `dev` 同样建议开启 **Restrict deletions** 与 **Block force pushes**

### 4.2 GitLab

1. **Settings → Repository → Protected branches**
2. `main`：Allowed to merge = Maintainers；Allowed to push and merge = No one；勾选“Allowed to force push”不选；Protected branches 默认不允许删除
3. **Settings → Merge requests**：开启 “Require approval” 与 “Pipelines must succeed”

### 4.3 Gitee

1. **管理 → 分支管理 → 保护分支 → 添加保护分支**
2. 分支选择 `main`，设置“禁止管理员推送”“禁止强推”“允许合并角色：管理员”，并开启“合并前需审核”

## 5. 本项目分支记录

本项目在本地完整执行了上述流程，分支与合并记录如下（可通过 `git log --graph --all --oneline` 查看）：

| 分支 | 对应任务 | 状态 |
| --- | --- | --- |
| `main` | 初始提交；最终合并 `dev`（模拟 PR，`--no-ff`），打 tag `v1.0.0` | 受保护 |
| `dev` | 集成分支，汇总全部 feature | 已合并至 main |
| `feature/docs` | T-01 文档与仓库初始化 | 已合并至 dev |
| `feature/backend-core` | T-02 后端基础模块 | 已合并至 dev |
| `feature/backend-auth` | T-03 认证接口 | 已合并至 dev |
| `feature/backend-conversations` | T-04 会话管理接口 | 已合并至 dev |
| `feature/backend-chat` | T-05 SSE 流式对话与深度思考/联网搜索 | 已合并至 dev |
| `feature/model-fallback` | 修复：上游模型不可用时自动降级为 Flash 模型 | 已合并至 dev |
| `feature/real-api-models` | 适配真实 API 模型（deepseek-flash / deepseek-v4-pro）与深度思考展示 | 已合并至 dev |
| `feature/search-bing` | 联网搜索接入 Bing RSS 主通道，DuckDuckGo 作为备用 | 已合并至 dev |
| `feature/docker-pip-mirror` | 后端 Dockerfile 支持配置 PyPI 镜像源，加速国内服务器构建 | 已合并至 dev |
| `feature/frontend` | T-06 前端工程与全部页面（登录注册、流式渲染、思考/搜索、会话、模型切换） | 已合并至 dev |
| `feature/docker-deploy` | T-07 Docker 容器化与编排 | 已合并至 dev |

## 6. Agent 行为约束

在 Vibe Coding 过程中，AI Agent 必须遵守：

1. 不得直接在 `main` 分支修改或提交任何文件；
2. 不得直接在 `dev` 分支编写功能代码，必须先切出 `feature/*` 分支；
3. 每次提交前运行自测，禁止提交明显无法运行的代码；
4. 一个 feature 只做一件事，完成后立即合并回 `dev` 并删除；
5. 所有配置、密钥、文档变更同样走 feature 分支流程。
