# 规格设计文件（SPEC）

| 项目 | 内容 |
| --- | --- |
| 项目名称 | DeepSeek 聊天页面 |
| 文档版本 | v1.0 |
| 编写日期 | 2026-12-23 |
| 开发方式 | Vibe Coding（AI 辅助，Spec 驱动） |
| 技术栈 | React 18 + FastAPI + MySQL 8 + Docker Compose |

---

## 1. 项目概述

### 1.1 背景与目标

复刻 DeepSeek 网页版聊天体验，构建一套前后端分离的全栈 AI 聊天应用。用户注册登录后，可以创建多个会话，与 AI 进行 SSE 流式对话；对话支持 Markdown 实时渲染、深度思考过程展示、联网搜索引用，以及 Flash / V4 Pro 两种模型的自由切换。

### 1.2 范围

**包含：**

- 用户注册、登录、JWT 鉴权
- 会话管理：列表、新建、重命名、删除
- SSE 流式对话与历史消息持久化
- Markdown（GFM）流式渲染与代码高亮
- 深度思考（推理过程流式展示、可折叠）
- 联网搜索（搜索结果展示、注入上下文、引用来源）
- 模型切换：Flash / V4 Pro
- Docker 容器化与 Docker Compose 三容器编排
- 规格设计文件、计划文档、Gitflow 规范

**不包含（本期不做）：**

- 第三方 OAuth 登录、找回密码
- 文件上传、多模态图片理解
- 语音输入、消息编辑与重新生成
- 管理后台、用量计费

---

## 2. 用户角色与核心用例

| 角色 | 说明 |
| --- | --- |
| 访客 | 未登录用户，仅可访问登录/注册页 |
| 登录用户 | 可管理自己的会话并进行 AI 对话 |

**核心用例：**

1. 访客注册账号 → 自动登录进入聊天页
2. 登录用户新建会话 → 输入问题 → 实时看到回答逐字输出
3. 登录用户开启“深度思考” → 看到思考过程折叠块与最终答案
4. 登录用户开启“联网搜索” → 看到搜索到的来源，回答中引用来源
5. 登录用户切换 Flash / V4 Pro 模型发起提问
6. 登录用户在侧边栏重命名 / 删除会话，切换历史会话继续对话
7. 登录用户退出登录

---

## 3. 功能需求

### FR-01 用户注册与登录（10 分）

| 编号 | 需求描述 | 验收标准 |
| --- | --- | --- |
| FR-01-1 | 用户可使用用户名 + 密码注册 | 用户名 2~50 字符（字母/数字/下划线/中文/短横线），密码 6~64 位；重复用户名返回 400 且提示“用户名已存在” |
| FR-01-2 | 密码安全存储 | 使用 bcrypt 加盐哈希，数据库不存明文 |
| FR-01-3 | 注册成功自动登录 | 返回 JWT（HS256，默认 7 天有效）与用户信息 |
| FR-01-4 | 用户登录 | 用户名或密码错误统一返回 401“用户名或密码错误” |
| FR-01-5 | 鉴权保护 | 除注册/登录/健康检查外，所有接口必须携带 `Authorization: Bearer <token>`，未携带或失效返回 401 |
| FR-01-6 | 前端登录态 | token 存 localStorage，刷新页面通过 `/api/auth/me` 恢复登录态；401 自动回到登录页 |
| FR-01-7 | 退出登录 | 清除本地 token 并回到登录页 |

### FR-02 会话管理（5 分）

| 编号 | 需求描述 | 验收标准 |
| --- | --- | --- |
| FR-02-1 | 会话列表 | 侧边栏按 `updated_at` 倒序展示当前用户会话 |
| FR-02-2 | 新建会话 | 点击“开启新对话”进入欢迎页；发送首条消息时创建会话，标题取消息前 20 字 |
| FR-02-3 | 重命名会话 | 侧边栏行内编辑，提交后 PATCH 保存，空标题不可提交，最长 200 字 |
| FR-02-4 | 删除会话 | 二次确认后删除，级联删除该会话下全部消息；若删除当前会话则回到新对话状态 |
| FR-02-5 | 会话隔离 | 用户只能访问自己的会话，越权访问返回 404 |
| FR-02-6 | 历史消息 | 点击会话加载该会话完整消息（含思考过程与搜索来源） |

### FR-03 SSE 流式对话（5 分）

| 编号 | 需求描述 | 验收标准 |
| --- | --- | --- |
| FR-03-1 | SSE 接口 | `POST /api/chat/stream`，响应 `Content-Type: text/event-stream`，禁用代理缓冲 |
| FR-03-2 | 事件协议 | 按顺序推送 `meta` →（可选 `search`）→（可选 `reasoning`）→ 若干 `content` → `done`；异常时推送 `error` |
| FR-03-3 | 逐字输出 | 前端每收到一个 `content` 增量立即追加渲染，无需等待完整回答 |
| FR-03-4 | 停止生成 | 前端 AbortController 中断请求；后端捕获取消并保存已生成部分内容 |
| FR-03-5 | 持久化 | 用户消息与助手消息（含 content、reasoning、model、web_search）写入 MySQL |
| FR-03-6 | 上下文 | 携带最近 20 条历史消息作为上下文 |
| FR-03-7 | 错误处理 | 上游模型异常通过 `error` 事件返回可读信息，不导致服务崩溃 |

### FR-04 Markdown 流式渲染（5 分）

| 编号 | 需求描述 | 验收标准 |
| --- | --- | --- |
| FR-04-1 | 流式渲染 | 未补全的 Markdown 也能逐步渲染，不白屏、不报错 |
| FR-04-2 | GFM 支持 | 支持标题、粗体、斜体、列表、表格、引用、链接、分隔线、任务列表 |
| FR-04-3 | 代码高亮 | 围栏代码块带语言高亮与深色背景，行内代码有独立样式 |
| FR-04-4 | 防注入 | 不透传原始 HTML（react-markdown 默认转义），链接新窗口打开并带 `rel="noopener noreferrer"` |
| FR-04-5 | 流式光标 | 生成中在回答末尾显示闪烁光标 |

### FR-05 深度思考（10 分）

| 编号 | 需求描述 | 验收标准 |
| --- | --- | --- |
| FR-05-1 | 开关 | 输入框提供“深度思考”开关，状态随请求发送 `deep_think: true` |
| FR-05-2 | 推理模型 | 开启后后端选用推理模型（`DEEPSEEK_MODEL_REASONER`，默认 `deepseek-v4-pro`），解析 `reasoning_content` 增量；未开启时即使上游返回思考内容也不推送 |
| FR-05-3 | 流式展示 | 推理内容通过 `reasoning` 事件实时推送，前端折叠块实时更新 |
| FR-05-4 | 折叠交互 | 思考中自动展开并提示“思考中…”，回答开始后默认收起为“已深度思考”，可点击展开/收起 |
| FR-05-5 | 持久化 | reasoning 字段落库，刷新或切换会话后仍可查看 |
| FR-05-6 | Mock 演示 | Mock 模式生成模拟思考过程，保证无 API Key 时可演示 |

### FR-06 联网搜索（10 分）

| 编号 | 需求描述 | 验收标准 |
| --- | --- | --- |
| FR-06-1 | 开关 | 输入框提供“联网搜索”开关，状态随请求发送 `web_search: true` |
| FR-06-2 | 搜索执行 | 后端调用搜索服务（Bing RSS 优先，DuckDuckGo HTML 备用，均失败时降级为本地模拟结果），返回最多 5 条 `{title,url,snippet}` |
| FR-06-3 | 结果展示 | 通过 `search` 事件推送，前端展示“已联网搜索 · N 个来源”折叠列表，可点击跳转 |
| FR-06-4 | 上下文注入 | 搜索结果写入 system prompt，要求模型以 [1][2] 形式引用来源 |
| FR-06-5 | 容错 | 搜索超时或失败不影响对话继续，自动使用兜底结果 |

### FR-07 模型切换（5 分）

| 编号 | 需求描述 | 验收标准 |
| --- | --- | --- |
| FR-07-1 | 切换入口 | 聊天页顶部模型选择器，可在 **Flash** 与 **V4 Pro** 间切换并显示当前模型 |
| FR-07-2 | 模型映射 | Flash → `DEEPSEEK_MODEL_FLASH`；V4 Pro → `DEEPSEEK_MODEL_PRO`；开启深度思考时使用推理模型 |
| FR-07-3 | 请求携带 | 请求体携带 `model: "flash" | "pro"`，后端校验非法值返回 422 |
| FR-07-4 | 生效与展示 | 回答元信息展示所用模型，消息落库记录 model 字段 |

### FR-08 系统运行稳定性（5 分）

| 编号 | 需求描述 | 验收标准 |
| --- | --- | --- |
| FR-08-1 | 无报错 | 注册→登录→新建会话→对话→切换模型→重命名→删除→退出全流程无前端控制台错误、无后端 500 |
| FR-08-2 | 启动容错 | 后端启动时等待 MySQL 就绪并自动建表（重试 30 次） |
| FR-08-3 | 健康检查 | `GET /api/health` 返回 `{status: "ok"}` |

---

## 4. 非功能需求

| 类别 | 要求 |
| --- | --- |
| 性能 | 流式首包延迟取决于上游模型；前端增量渲染不阻塞输入；列表接口 P95 < 300ms |
| 安全 | 密码 bcrypt 哈希；JWT 鉴权；会话越权访问返回 404；CORS 白名单；不向前端暴露 API Key |
| 可用性 | 未配置 API Key / 搜索离线时自动降级 Mock，功能可完整演示 |
| 可维护性 | 分层结构（routers / services / models / schemas）；配置全部环境变量化；中文注释 |
| 可部署性 | `docker compose up -d --build` 一条命令启动前端、后端、数据库 |
| 兼容性 | 现代浏览器（Chrome / Edge / Firefox / Safari 最新版），桌面端优先并适配窄屏 |

---

## 5. 系统架构

```
┌──────────────────────────────────────────────────────────────┐
│                         浏览器（React SPA）                    │
│   AuthPage  │  Sidebar  │  MessageList  │  Composer            │
│        api.js（fetch + SSE 流解析）                            │
└───────────────────────────┬──────────────────────────────────┘
                            │ HTTP / SSE（/api/*）
              ┌─────────────▼─────────────┐
              │   Nginx（frontend 容器）    │
              │  静态资源 + /api 反向代理   │
              └─────────────┬─────────────┘
                            │
              ┌─────────────▼─────────────┐
              │   FastAPI（backend 容器）   │
              │  routers: auth / conv / chat│
              │  services: deepseek / search│
              │  security: JWT / bcrypt     │
              │  SQLAlchemy ORM             │
              └───────┬───────────┬───────┘
                      │           │
          ┌───────────▼──┐   ┌────▼─────────────────┐
          │ MySQL 8 容器  │   │ DeepSeek API / 搜索   │
          │ users         │   │ （无 Key 时走 Mock）   │
          │ conversations │   └──────────────────────┘
          │ messages      │
          └───────────────┘
```

**请求链路（流式对话）：**

1. 前端 `fetch POST /api/chat/stream`，携带 JWT 与 `{conversation_id, message, model, deep_think, web_search}`
2. 后端校验 JWT 与会话归属 → 保存用户消息 → 返回 `StreamingResponse`
3. 若开启联网搜索：执行搜索 → `search` 事件 → 注入 system prompt
4. 调用 DeepSeek（或 Mock）流式接口 → 逐块转发为 `reasoning` / `content` 事件
5. 流结束保存助手消息 → `done` 事件

---

## 6. 技术选型

| 模块 | 选型 | 理由 |
| --- | --- | --- |
| 前端框架 | React 18 + Vite 5 | 题目要求 React；Vite 启动快、配置简洁 |
| Markdown | react-markdown + remark-gfm + rehype-highlight | 组件化渲染、GFM 与代码高亮开箱即用、默认转义防 XSS |
| 状态管理 | React Hooks（useState/useRef/useEffect） | 页面状态规模适中，无需引入额外状态库 |
| 后端框架 | FastAPI | 异步支持好、原生 StreamingResponse 适合 SSE、自动生成 Swagger 文档 |
| ORM | SQLAlchemy 2.0 | 成熟稳定，模型与类型注解结合 |
| 数据库 | MySQL 8.0（utf8mb4） | 题目要求；utf8mb4 完整支持中文与 emoji |
| 鉴权 | PyJWT + bcrypt | 无状态 JWT，轻量且标准 |
| 上游调用 | httpx AsyncClient | 原生异步流式读取 `aiter_lines` |
| 容器化 | Docker 多阶段构建 + Nginx + Compose | 题目要求三容器编排 |

---

## 7. 数据库设计

### 7.1 ER 关系

```
users (1) ────< (N) conversations (1) ────< (N) messages
```

### 7.2 表结构

**users 用户表**

| 字段 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| id | INT | PK, AUTO_INCREMENT | 用户 ID |
| username | VARCHAR(50) | UNIQUE, NOT NULL, INDEX | 用户名 |
| password_hash | VARCHAR(255) | NOT NULL | bcrypt 哈希 |
| created_at | DATETIME | NOT NULL | 创建时间（UTC） |

**conversations 会话表**

| 字段 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| id | INT | PK, AUTO_INCREMENT | 会话 ID |
| user_id | INT | FK → users.id, ON DELETE CASCADE, INDEX | 所属用户 |
| title | VARCHAR(200) | NOT NULL, DEFAULT '新对话' | 会话标题 |
| created_at | DATETIME | NOT NULL | 创建时间 |
| updated_at | DATETIME | NOT NULL, INDEX | 最近更新时间（排序依据） |

**messages 消息表**

| 字段 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| id | INT | PK, AUTO_INCREMENT | 消息 ID |
| conversation_id | INT | FK → conversations.id, ON DELETE CASCADE, INDEX | 所属会话 |
| role | VARCHAR(20) | NOT NULL | `user` / `assistant` |
| content | TEXT | NOT NULL | 回答正文（Markdown） |
| reasoning | TEXT | NOT NULL, DEFAULT '' | 深度思考过程 |
| model | VARCHAR(50) | NOT NULL, DEFAULT '' | 使用的模型标识 |
| web_search | BOOL | NOT NULL, DEFAULT 0 | 是否联网搜索 |
| created_at | DATETIME | NOT NULL | 创建时间 |

> 搜索来源（search results）通过消息展示所需字段在流式事件中下发，不单独落库；assistant 消息体内通过引用标记保留来源信息。

---

## 8. API 设计

统一前缀 `/api`，请求/响应均为 JSON（流式接口除外）。错误响应格式：`{"detail": "错误信息"}`。

### 8.1 认证

| 方法 | 路径 | 请求体 | 响应 | 说明 |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/register` | `{username, password}` | `201 {access_token, token_type, user}` | 注册并登录 |
| POST | `/api/auth/login` | `{username, password}` | `200 {access_token, token_type, user}` | 登录 |
| GET | `/api/auth/me` | — | `200 {id, username, created_at}` | 当前用户（需 Bearer） |

### 8.2 会话

| 方法 | 路径 | 请求体 | 响应 | 说明 |
| --- | --- | --- | --- | --- |
| GET | `/api/conversations` | — | `200 [{id,title,created_at,updated_at}]` | 按 updated_at 倒序 |
| POST | `/api/conversations` | `{title?}` | `201 {id,title,...}` | 新建会话 |
| PATCH | `/api/conversations/{id}` | `{title}` | `200 {id,title,...}` | 重命名 |
| DELETE | `/api/conversations/{id}` | — | `204` | 删除（级联消息） |
| GET | `/api/conversations/{id}/messages` | — | `200 [{id,role,content,reasoning,model,web_search,created_at}]` | 消息历史 |

### 8.3 对话（SSE）

`POST /api/chat/stream`

请求体：

```json
{
  "conversation_id": 12,
  "message": "介绍一下 SSE",
  "model": "flash",
  "deep_think": false,
  "web_search": true
}
```

- `conversation_id` 为空时自动新建会话
- `model` 取值 `flash` | `pro`
- 响应 `Content-Type: text/event-stream; charset=utf-8`

**SSE 事件协议：**

| 事件 | data 示例 | 说明 |
| --- | --- | --- |
| `meta` | `{"conversation_id":12,"user_message_id":34,"title":"介绍一下 SSE","model":"deepseek-flash","mock":true}` | 首事件，返回会话/消息 ID、标题、实际模型、是否 Mock |
| `search` | `{"results":[{"title":"...","url":"...","snippet":"..."}]}` | 仅在 `web_search=true` 时发送 |
| `reasoning` | `{"delta":"用户想知道..."}` | 推理增量（深度思考时） |
| `content` | `{"delta":"SSE 是..."}` | 回答正文增量 |
| `done` | `{"message_id":35,"conversation_id":12,"title":"..."}` | 正常结束 |
| `error` | `{"message":"上游模型调用失败"}` | 异常结束 |

### 8.4 其他

| 方法 | 路径 | 响应 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/models` | `[{key:"flash",label:"Flash",description:"..."},{key:"pro",label:"V4 Pro",...}]` | 模型选项 |
| GET | `/api/health` | `{status:"ok"}` | 健康检查 |

---

## 9. 前端页面与交互设计

### 9.1 页面结构

| 页面 | 路由/条件 | 主要内容 |
| --- | --- | --- |
| 登录/注册页 | 未登录 | 品牌区、登录/注册切换 Tab、用户名与密码输入、提交按钮、错误提示 |
| 聊天页 | 已登录 | 左侧会话侧边栏 + 右侧主区域（顶栏、欢迎页/消息列表、输入区） |

### 9.2 聊天页布局

```
┌────────────────────┬──────────────────────────────────────────┐
│  DeepSeek  Logo    │  [模型选择器 ▾ Flash]          [用户 ▾]   │
│  [+ 开启新对话]     ├──────────────────────────────────────────┤
│                    │                                          │
│  ▸ 会话标题 1  ✎ 🗑 │   欢迎页 / 消息列表（Markdown 渲染）        │
│  ▸ 会话标题 2  ✎ 🗑 │   · 用户气泡（右）                         │
│  ▸ 会话标题 3  ✎ 🗑 │   · 助手回答（左）：搜索来源 / 思考过程 /   │
│                    │     Markdown 正文 / 复制                   │
│  ────────────────  │                                          │
│  👤 用户名   退出   │  ┌────────────────────────────────────┐  │
│                    │  │ 输入消息…                           │  │
│                    │  │ [深度思考] [联网搜索]          [发送]│  │
│                    │  └────────────────────────────────────┘  │
└────────────────────┴──────────────────────────────────────────┘
```

### 9.3 关键交互

| 交互 | 行为 |
| --- | --- |
| 发送消息 | Enter 发送、Shift+Enter 换行；空内容不发送；生成中禁止重复发送，发送按钮变为“停止” |
| 生成中 | 助手消息依次显示：搜索来源 → 思考过程（自动展开）→ 正文逐字渲染 + 光标；正文开始后思考块自动收起 |
| 停止生成 | 点击停止或中断请求，保留已生成内容，标记“已停止生成” |
| 模型切换 | 顶栏下拉选择 Flash / V4 Pro，带选中态与说明 |
| 重命名 | 侧边栏点击编辑图标进入行内输入，Enter/失焦保存，Esc 取消 |
| 删除 | 点击删除图标弹出确认，确认后删除；若为当前会话则回到欢迎页 |
| 复制回答 | 助手消息底部“复制”按钮复制 Markdown 原文 |
| 响应式 | 窗口宽度 < 820px 时侧边栏可折叠（汉堡按钮） |

### 9.4 视觉风格

- 主色 `#4d6bfe`（DeepSeek 蓝），浅色主题，圆角卡片与柔和阴影
- 侧边栏 `#f3f5fb`，消息区纯白，用户气泡浅蓝底，思考块浅灰底左侧竖线
- 字体：系统字体栈；代码块深色主题（highlight.js github-dark）

---

## 10. 模型接入设计

### 10.1 模型映射

| 前端选项 | 请求 `model` | 默认上游模型 | 说明 |
| --- | --- | --- | --- |
| Flash | `flash` | `DEEPSEEK_MODEL_FLASH`（deepseek-flash） | 快速响应 |
| V4 Pro | `pro` | `DEEPSEEK_MODEL_PRO`（deepseek-v4-pro） | 更强能力 |
| 深度思考（任意模型） | 任意 | `DEEPSEEK_MODEL_REASONER`（deepseek-v4-pro） | 开启后使用该模型并推送其 `reasoning_content` 思考过程；关闭时不展示思考内容 |

> 容错：若上游返回 400/404（例如账号未开通 V4 Pro 模型），后端自动降级为 `DEEPSEEK_MODEL_FLASH` 重试，并再次推送 `meta` 事件更新实际使用的模型。

### 10.2 DeepSeek 调用

- 地址：`{DEEPSEEK_BASE_URL}/chat/completions`
- 认证：`Authorization: Bearer {DEEPSEEK_API_KEY}`
- 参数：`stream: true`，`messages` = system prompt + 最近 20 条历史消息
- 解析：按行读取 `data:`，取 `choices[0].delta.reasoning_content` 与 `delta.content`

### 10.3 联网搜索

- 主通道：`GET https://cn.bing.com/search?format=rss&q={query}`，解析 RSS 的 `item` 得到标题、链接、摘要（国内可直连）
- 备用通道：`POST https://html.duckduckgo.com/html/`（表单 `q`），解析结果标题、链接（解码 `uddg` 参数）、摘要
- 单通道超时 6 秒，均失败时降级到本地模拟结果（标注“离线模拟搜索结果”）
- 系统提示词追加：搜索结果列表 + 要求回答时以 `[1]` 形式引用来源

### 10.4 Mock 模式

当 `DEEPSEEK_API_KEY` 为空时启用：

- 根据用户问题生成结构化的模拟回答（标题、要点、代码块、表格、引用）
- 深度思考开启时先流式输出模拟推理过程
- 联网搜索开启时结合搜索到的结果生成引用
- 以固定小延迟逐字符推送，完整模拟 SSE 时序

---

## 11. 部署设计

### 11.1 容器编排（docker-compose.yml）

| 服务 | 镜像/构建 | 端口 | 依赖 | 说明 |
| --- | --- | --- | --- | --- |
| mysql | `mysql:8.0` | 3306:3306 | — | 数据卷持久化，healthcheck `mysqladmin ping`，utf8mb4 |
| backend | `./backend/Dockerfile` | 8000:8000 | mysql (service_healthy) | uvicorn 单进程，启动自动建表 |
| frontend | `./frontend/Dockerfile` | 80:80 | backend | Nginx 托管静态资源并反代 `/api/` |

### 11.2 Dockerfile

- **后端**：`python:3.12-slim` → 安装 requirements → 复制 `app` → 启动 `uvicorn app.main:app --host 0.0.0.0 --port 8000`
- **前端**：多阶段构建
  1. `node:20-alpine`：`npm ci`（无 lock 时 `npm install`）→ `npm run build`
  2. `nginx:1.27-alpine`：复制 `dist` 与 `nginx.conf`

### 11.3 Nginx 配置

- SPA 回退：`try_files $uri $uri/ /index.html`
- `/api/` 代理到 `http://backend:8000`，关闭缓冲（`proxy_buffering off`）以支持 SSE
- 静态资源长缓存，`index.html` 不缓存

---

## 12. 安全设计

| 风险 | 措施 |
| --- | --- |
| 密码泄露 | bcrypt 加盐哈希；接口响应永不返回 password_hash |
| 越权访问会话 | 所有会话操作校验 `conversation.user_id == current_user.id`，否则 404 |
| 未授权访问 | 全局 Bearer JWT 依赖；token 过期返回 401 |
| XSS | react-markdown 不渲染原始 HTML；外链 `rel="noopener noreferrer"` |
| 注入 | SQLAlchemy 参数化查询 |
| 密钥泄露 | API Key 仅存在后端环境变量；`.env` 加入 `.gitignore` |
| CORS | 仅允许配置的前端来源 |

---

## 13. 验收清单

- [ ] 注册、登录、退出全流程正常，错误提示友好
- [ ] 新建会话后首条消息自动创建会话并生成标题
- [ ] 回答逐字流式输出，Markdown 表格/代码块/列表渲染正确
- [ ] 打开“深度思考”可见思考过程折叠块，结束后可展开
- [ ] 打开“联网搜索”可见来源列表，回答带引用
- [ ] 切换 Flash / V4 Pro 后请求模型随之变化并在消息中展示
- [ ] 重命名、删除会话生效且刷新后保持
- [ ] 刷新页面后登录态、会话与历史消息完整恢复
- [ ] `docker compose up -d --build` 可一键启动三个容器
- [ ] 仓库包含 SPEC、PLAN、GITFLOW 文档及规范的 feature 分支合并记录
