# DeepSeek 聊天页面

> 人工智能学段 第一周周考技能项目 —— 使用 Vibe Coding 方式开发的 DeepSeek 风格 AI 聊天页面。

基于 **React + FastAPI + MySQL** 的全栈项目，支持 SSE 流式对话、Markdown 流式渲染、深度思考、联网搜索、会话管理、Flash / V4 Pro 模型切换，并提供 Docker Compose 三容器一键部署与完整的 Gitflow 分支管理记录。

---

## 功能特性

- **用户登录 / 注册**：bcrypt 密码加密，JWT 鉴权，登录态本地持久化
- **SSE 流式对话**：后端 `StreamingResponse` 逐 token 推送，前端 `fetch` 流式解析并实时渲染
- **Markdown 流式渲染**：GFM 表格、代码块高亮、引用、列表、链接，输出过程中实时渲染
- **深度思考**：切换至推理模型，独立思考过程实时折叠展示（推理结束后可展开/收起）
- **联网搜索**：对话前执行搜索（Bing RSS 优先 / DuckDuckGo 备用 / 离线兜底）并将结果作为上下文注入，回答中标注引用来源
- **会话管理**：会话列表（按最近更新排序）、新建会话、删除会话、重命名会话
- **模型切换**：手动切换 **Flash** / **V4 Pro** 模型
- **Mock 模式**：未配置 `DEEPSEEK_API_KEY` 时自动启用内置模拟流式输出，离线可完整演示
- **Docker 部署**：前端（Nginx）+ 后端（Uvicorn）+ 数据库（MySQL 8）三容器编排

## 技术栈

| 层级 | 技术 |
| --- | --- |
| 前端 | React 18、Vite 5、react-markdown、remark-gfm、rehype-highlight |
| 后端 | Python 3.12、FastAPI、SQLAlchemy 2、PyMySQL、PyJWT、bcrypt、httpx |
| 数据库 | MySQL 8.0（utf8mb4） |
| 部署 | Docker、Docker Compose、Nginx |
| 流程 | Gitflow（main / dev / feature）、Spec 驱动 + Vibe Coding |

## 目录结构

```
周考一/
├── README.md                # 项目说明
├── docker-compose.yml       # 前端 / 后端 / MySQL 三容器编排
├── .env.example             # 环境变量模板
├── docs/
│   ├── SPEC.md              # 规格设计文件
│   ├── PLAN.md              # 计划文档
│   └── GITFLOW.md           # Gitflow 规范与远程仓库保护配置
├── .github/
│   └── pull_request_template.md
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── .env.example
│   └── app/
│       ├── main.py          # FastAPI 入口
│       ├── config.py        # 配置（pydantic-settings）
│       ├── database.py      # SQLAlchemy 引擎与会话
│       ├── models.py        # ORM 模型：users / conversations / messages
│       ├── schemas.py       # Pydantic 数据模型
│       ├── security.py      # JWT 与密码哈希
│       ├── deps.py          # 依赖注入（当前用户等）
│       ├── routers/
│       │   ├── auth.py          # 注册 / 登录 / 当前用户
│       │   ├── conversations.py # 会话 CRUD 与消息历史
│       │   └── chat.py          # SSE 流式对话
│       └── services/
│           ├── deepseek.py      # DeepSeek API 客户端 + Mock 流式引擎
│           └── search.py        # 联网搜索（DuckDuckGo + 离线兜底）
└── frontend/
    ├── Dockerfile
    ├── nginx.conf           # 生产环境静态资源 + /api 反向代理
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── api.js           # HTTP 与 SSE 流解析
        ├── index.css
        └── components/
            ├── AuthPage.jsx
            ├── ChatPage.jsx
            ├── Sidebar.jsx
            ├── MessageList.jsx
            ├── Markdown.jsx
            └── Composer.jsx
```

## 快速开始

### 方式一：Docker Compose 一键部署（推荐）

前置条件：已安装 Docker 与 Docker Compose。

```bash
# 1. 可选：配置环境变量（不配置则使用 Mock 模式）
cp .env.example .env
# 编辑 .env，填入 DEEPSEEK_API_KEY=sk-xxxx

# 2. 构建并启动前端、后端、MySQL 三个容器
docker compose up -d --build

# 3. 查看容器状态
docker compose ps
```

启动后访问：

| 服务 | 地址 |
| --- | --- |
| 前端页面 | http://localhost |
| 后端 API 文档（Swagger） | http://localhost:8000/docs |
| 健康检查 | http://localhost:8000/api/health |
| MySQL | localhost:3306（root / root123456，库 `deepseek_chat`） |

停止与清理：

```bash
docker compose down          # 停止并移除容器
docker compose down -v       # 同时删除数据库数据卷
```

### 方式二：本地开发

**后端**（端口 8000）：

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env               # 不配置 API Key 则启用 Mock 模式
uvicorn app.main:app --reload --port 8000
```

> 后端默认连接本机 MySQL。若本机暂无 MySQL，可在 `backend/.env` 中设置
> `DATABASE_URL=sqlite:///./dev.db` 以便快速体验。

**前端**（端口 5173，已配置 `/api` 代理到 8000）：

```bash
cd frontend
npm install
npm run dev
```

浏览器打开 http://localhost:5173 ，注册账号后即可开始对话。

## 环境变量说明

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 空 | 留空启用 Mock 模式；填写后调用真实 DeepSeek API |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | DeepSeek API 地址 |
| `DEEPSEEK_MODEL_FLASH` | `deepseek-flash` | 前端 Flash 模型映射 |
| `DEEPSEEK_MODEL_PRO` | `deepseek-v4-pro` | 前端 V4 Pro 模型映射 |
| `DEEPSEEK_MODEL_REASONER` | `deepseek-v4-pro` | 开启“深度思考”时使用的模型（推送其 `reasoning_content` 思考过程） |
| `JWT_SECRET` | 示例值 | JWT 签名密钥，生产环境务必更换 |
| `DATABASE_URL` | MySQL 连接串 | 后端数据库连接（可用 sqlite 进行本地调试） |
| `CORS_ORIGINS` | localhost 相关地址 | 允许跨域的前端来源，逗号分隔 |

## 接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/register` | 用户注册，返回 JWT |
| POST | `/api/auth/login` | 用户登录，返回 JWT |
| GET | `/api/auth/me` | 获取当前登录用户 |
| GET | `/api/conversations` | 会话列表 |
| POST | `/api/conversations` | 新建会话 |
| PATCH | `/api/conversations/{id}` | 重命名会话 |
| DELETE | `/api/conversations/{id}` | 删除会话 |
| GET | `/api/conversations/{id}/messages` | 获取会话消息 |
| POST | `/api/chat/stream` | SSE 流式对话 |
| GET | `/api/models` | 可用模型列表 |
| GET | `/api/health` | 健康检查 |

SSE 事件类型：`meta`、`search`、`reasoning`、`content`、`done`、`error`，详见 `docs/SPEC.md`。

## 文档

- [规格设计文件](docs/SPEC.md)
- [计划文档](docs/PLAN.md)
- [Gitflow 规范](docs/GITFLOW.md)

## Git 分支

- `main`：受保护主分支，仅接受来自 `dev` 的 PR 合并，不直接提交
- `dev`：集成分支，所有 `feature/*` 合并到此
- `feature/*`：每个任务一个分支，从 `dev` 切出、完成后合并回 `dev`

完整分支记录可通过 `git log --graph --all --oneline` 查看。
