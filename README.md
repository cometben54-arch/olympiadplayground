# Olympiad Playground

A small Cloudflare-native platform that:

- 显示一个**好评题目排行榜**（按赞踩分数排序）。
- 允许用户对**题目**和**解析**分别**点赞 / 点踩**、发表**评论**、提交**报错**。
- 支持在所有输入处使用 **LaTeX**，并通过 KaTeX 实时渲染（`$...$`、`$$...$$`、`\(...\)`、`\[...\]`）。
- 支持上传 `.tex` 文件或粘贴 LaTeX 源码；后端调用 **AI** 自动整理出
  题目标题、题干、解析、知识点标签、难度等结构化字段。

整个项目运行在 Cloudflare 上：

| 组件 | 用途 |
| --- | --- |
| Cloudflare **Workers** (Hono) | API 后端 + 静态资源托管 |
| Cloudflare **D1** | 题目、投票、评论、报错的 SQLite 数据库 |
| Cloudflare **R2** | 原始 `.tex` 上传归档 |
| Cloudflare **Workers AI** | 默认 AI 解析；也可切到 Anthropic Claude API |
| Vite + React + KaTeX | 前端 SPA，作为 Worker static assets 部署 |

## 目录结构

```
.
├── wrangler.toml          # Worker / D1 / R2 / AI 绑定
├── package.json           # 顶层 npm workspaces
├── db/
│   ├── schema.sql         # D1 表结构
│   └── seed.sql           # 演示数据
├── worker/
│   └── src/
│       ├── index.ts       # Hono 路由
│       ├── db.ts          # D1 数据访问
│       ├── ai.ts          # tex -> 结构化 AI 调用
│       └── types.ts
└── frontend/
    ├── index.html
    └── src/
        ├── App.tsx
        ├── api.ts
        ├── pages/         # 排行榜 / 详情 / 上传
        └── components/    # Latex 渲染、投票、评论、报错…
```

## 本地开发

```bash
npm install

# 创建并初始化本地 D1（首次）
npx wrangler d1 create olympiad-db
# 把上一行返回的 database_id 粘到 wrangler.toml 的 REPLACE_WITH_D1_ID
npm run db:init
npm run db:seed

# 创建 R2 bucket（首次）
npx wrangler r2 bucket create olympiad-tex

# 终端 1：启动 Worker（本地 D1 + AI 仿真）
npm run dev

# 终端 2：启动 Vite 前端（自动代理 /api 到 Worker）
npm run dev:frontend
# 打开 http://localhost:5173
```

`/api/*` 由 Hono 路由处理，其它路径回落到 SPA。

## 部署到 Cloudflare

```bash
# 远程 D1 初始化（仅首次）
npm run db:init:remote
npm run db:seed:remote      # 可选

# 构建前端 + 部署 Worker（包含静态资源）
npm run deploy
```

部署完成后，前端和 API 由同一个 Worker 提供服务（无需 Pages）。

### AI provider

默认使用 Workers AI（`@cf/meta/llama-3.1-8b-instruct`），无需密钥。

如果想用 Anthropic Claude（更适合数学 LaTeX 的解析）：

```bash
# wrangler.toml 内
# AI_PROVIDER = "anthropic"
# ANTHROPIC_MODEL = "claude-sonnet-4-6"

npx wrangler secret put ANTHROPIC_API_KEY
```

## API 一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET  | `/api/problems?sort=top|new&tag=...` | 排行榜 |
| GET  | `/api/problems/:id?voter=<clientId>` | 题目详情 + 当前用户的投票 |
| POST | `/api/problems` | 手动创建题目（直接用 JSON） |
| POST | `/api/problems/:id/vote` | 对题目或解析点赞/点踩，`value ∈ {-1,0,1}` |
| GET  | `/api/problems/:id/comments?target=problem|solution` | 评论列表 |
| POST | `/api/problems/:id/comments` | 发表评论 |
| POST | `/api/problems/:id/report` | 报错 |
| POST | `/api/problems/:id/tags` | 追加标签 |
| GET  | `/api/tags` | 标签 + 题目数 |
| POST | `/api/preview` | 仅 AI 预览（不入库） |
| POST | `/api/upload` | 上传 `.tex` / JSON tex，AI 解析 + 入库 + R2 归档 |

## 设计要点

- **匿名身份**：浏览器持久化一个 `crypto.randomUUID()` 作为投票去重 key。可选展示名（`handle`）随评论/上传一起保存，纯字符串。
- **LaTeX 渲染**：`Latex.tsx` 用扫描器拆 `$..$ / $$..$$ / \(..\) / \[..\]` 段，分别交给 KaTeX；非数学部分按 `pre-wrap` 文本输出，保留段落。
- **AI 输出契约**：严格 JSON `{title, statement_tex, solution_tex, difficulty, tags, source}`。Worker 端会再校验一次，越界字段被夹紧 / 丢弃。
- **denormalized score**：`problems.score / upvotes / downvotes` 在每次 `castVote` 后由 SQL 重新汇总，避免读路径上跑聚合。

## 后续可加

- 用户系统（Cloudflare Access / GitHub OAuth）替代匿名 voter。
- 评论的点赞 / 嵌套回复。
- 更细的难度评级（Beta 分布、Elo 等）。
- 全文搜索（D1 FTS5 或 Vectorize）。
