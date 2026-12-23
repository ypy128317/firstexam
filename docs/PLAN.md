# 计划文档（PLAN）

| 项目 | 内容 |
| --- | --- |
| 项目名称 | DeepSeek 聊天页面 |
| 计划版本 | v1.0 |
| 编写日期 | 2026-12-23 |
| 关联文档 | [SPEC.md](SPEC.md) · [GITFLOW.md](GITFLOW.md) |

---

## 1. 开发方法

采用 **Spec 驱动 + Vibe Coding** 的方式：

1. 先阅读题目要求，产出本计划文档与规格设计文件（SPEC），明确边界与验收标准；
2. 按任务拆分到 feature 分支，由 AI 生成代码、人工审阅并验证；
3. 每个任务完成后自测 → 合并回 `dev` → 更新文档；
4. 全部功能完成后由 `dev` 向 `main` 提交 PR 合并。

**约定：**

- 每个 Task 对应一个 `feature/*` 分支，从 `dev` 切出，完成后 `--no-ff` 合并回 `dev`
- `main` 分支不直接提交、不直接推送，仅通过 PR 从 `dev` 合并
- 提交信息遵循 Conventional Commits：`feat:` / `fix:` / `docs:` / `chore:` / `refactor:`

---

## 2. 里程碑与时间安排（总计 3.5 小时）

| 阶段 | 时间 | 内容 | 产出 |
| --- | --- | --- | --- |
| M0 需求分析 | 0:00 – 0:20 | 拆解题目、明确功能与评分点 | SPEC.md、PLAN.md |
| M1 项目初始化 | 0:20 – 0:40 | 仓库初始化、Gitflow 分支模型、前后端骨架 | main / dev / feature 分支 |
| M2 后端基础 | 0:40 – 1:20 | 配置、ORM、注册登录 JWT、会话 CRUD | auth / conversations 接口 |
| M3 后端对话 | 1:20 – 2:10 | SSE 流式、DeepSeek 接入、深度思考、联网搜索、Mock 模式 | chat 接口 |
| M4 前端开发 | 2:10 – 3:00 | 登录注册页、聊天布局、流式渲染、会话管理、模型切换 | React 页面 |
| M5 容器化部署 | 3:00 – 3:20 | 前后端 Dockerfile、Nginx、docker-compose | 三容器编排 |
| M6 测试验收 | 3:20 – 3:35 | 全流程自测、构建验证、文档收尾、PR 合并 | 验收通过 |

---

## 3. 任务拆分

| Task | 任务内容 | 分支 | 依赖 | 验收标准 |
| --- | --- | --- | --- | --- |
| T-01 | 仓库初始化、.gitignore、README、SPEC、PLAN、GITFLOW | `feature/docs` | — | 文档齐全，main 仅保留初始提交 |
| T-02 | 后端骨架与基础模块：config / database / models / schemas / security / deps | `feature/backend-core` | T-01 | 模块可导入，模型与 SPEC 表结构一致 |
| T-03 | 认证接口：注册 / 登录 / 当前用户 | `feature/backend-auth` | T-02 | 注册重复用户名 400、登录成功返回 token、密码 bcrypt |
| T-04 | 会话管理接口：列表 / 新建 / 重命名 / 删除 / 历史消息 | `feature/backend-conversations` | T-03 | CRUD 正常，越权返回 404，删除级联 |
| T-05 | 对话服务：DeepSeek 流式客户端、Mock 模式、联网搜索、SSE 接口 | `feature/backend-chat` | T-04 | 事件顺序 meta→(search)→(reasoning)→content→done；异常返回 error |
| T-06 | 前端开发：Vite + React 工程、API 封装（含 SSE 解析）、登录注册页、聊天布局、会话管理、流式 Markdown 渲染、深度思考折叠块、联网搜索来源、模型切换、停止生成 | `feature/frontend` | T-01 | `npm run build` 通过；页面功能符合 SPEC FR-01、FR-02、FR-04 ~ FR-07 |
| T-07 | Docker 化：后端 Dockerfile、前端多阶段 Dockerfile、Nginx、docker-compose | `feature/docker-deploy` | T-05, T-06 | 三服务编排完整，配置符合 SPEC |
| T-08 | 联调验收与文档收尾，`dev` → `main` 合并 | `dev` | 全部 | 验收清单逐项通过 |

---

## 4. Gitflow 执行计划

```
main   ●──────────────────────────────────────────────● (PR: dev → main, tag v1.0.0)
        \                                            /
dev      ●──●──●──●──●──●──●──────────────────────────●
           \    \      \       \        \         \
       feature/docs  feature/backend-*  feature/frontend  feature/docker-deploy
```

1. `main` 创建初始提交（仅 .gitignore）后冻结
2. 从 `main` 切出 `dev`
3. 每个 Task 从 `dev` 切出 `feature/<name>`，完成后合并回 `dev` 并删除该 feature 分支
4. 全部完成后在远程仓库发起 `dev → main` 的 Pull Request，经审核合并并打 tag `v1.0.0`
5. 远程仓库对 `main` 开启保护：禁止直接 push、禁止删除，合并必须走 PR（配置步骤见 GITFLOW.md）

---

## 5. 风险与应对

| 风险 | 影响 | 应对措施 |
| --- | --- | --- |
| 没有 DeepSeek API Key 或网络不可用 | 对话功能无法演示 | 内置 Mock 流式引擎，未配置 Key 自动降级；配置 Key 后自动切真实 API |
| 上游模型名称与实际账号不一致 | 调用报错 | 模型名全部环境变量化（`DEEPSEEK_MODEL_*`），可在 `.env` 覆盖 |
| 联网搜索被限流或离线 | 搜索失败 | 8 秒超时 + 本地兜底结果，不阻断对话 |
| Docker 环境不可用 | 无法本地验证编排 | 严格按 SPEC 编写 Dockerfile / compose / nginx，并用静态检查核对端口、依赖与路径 |
| 前端流式 Markdown 渲染抖动 | 体验差 | react-markdown 增量渲染 + 自动滚动节流，代码块用 rehype-highlight |
| MySQL 启动慢于后端 | 后端启动失败 | 启动时数据库连接重试（30 次 × 2 秒）+ compose healthcheck |
| 时间不足 | 功能未完成 | 按优先级：登录 → 流式对话 → 会话管理 → 模型切换 → 深度思考 → 联网搜索 → Docker |

---

## 6. 验证计划

| 验证项 | 方式 |
| --- | --- |
| 后端接口 | pytest/TestClient 脚本（sqlite + Mock 模式）覆盖注册、登录、会话 CRUD、SSE 事件流 |
| 前端构建 | `npm run build` 检查编译错误 |
| 全流程 | 启动后端(8000) + 前端(5173)，浏览器手动走验收清单 |
| Docker | `docker compose config` 校验 + `docker compose up -d --build` 启动三容器 |
| 分支规范 | `git log --graph --all --oneline` 检查合并记录，确认 main 无直接提交 |

---

## 7. 交付物清单

- [x] 源代码（backend / frontend）
- [x] 规格设计文件 `docs/SPEC.md`
- [x] 计划文档 `docs/PLAN.md`
- [x] Gitflow 规范 `docs/GITFLOW.md`
- [x] Docker 容器化：前后端 Dockerfile、docker-compose.yml、Nginx 配置
- [x] 项目说明 `README.md`
- [ ] 考试录屏与录音（由考生本人完成）
- [ ] U 盘提交：项目文件夹命名为“学院+班级+姓名+周考/月考”
