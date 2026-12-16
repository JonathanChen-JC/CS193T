# Stanford CS193T「Thinking with AI」双语学习工作台

轻量、聚焦的 **Stanford CS193T（Autumn 2026，Cynthia Bailey）** 学习与自测工作台：
- **站内完整学习**：全量预置 9 讲高密度中文精编讲义（含 27 组课堂实操拆解、43 条反直觉避坑对照、18 条带时间戳现场追问、中英官方 Q&A 以及精准到页码的 Google Slides 原课件跳转）及 11 份实战作业清单，无需频繁跳转外链即可学透课程。
- **YouTube 禁嵌自动兼容**：由于 Stanford Online 官方禁止第三方网页内嵌播放（`playableInEmbed: false`），同步脚本自动探测播放状态，站内展示高清视频卡片与章节时间戳目录，点击任意章节直达 YouTube 对应秒数并复用同一播放标签页。
- **简洁成效检验**：每讲 5 道反直觉场景自测题（共 45 题，支持错题筛选）+ 简洁学习笔记 + 作业完成清单。
- **零 API Key 自动同步 + 多端云端隔离**：GitHub Actions 每日同步斯坦福官网、Slides 与 YouTube；Render Static Site 免费部署；可选接入 Supabase（Email OTP + 服务端好友邀请码 + RLS 物理隔离 + 跨终端自动同步）。

---

## 一、本地启动与同步

```bash
npm install
npm run sync      # 同步斯坦福官网、Slides 与 YouTube（含 embeddable 检测，幂等）
npm run dev       # 启动本地开发
npm run typecheck && npm run test && npm run build
```

---

## 二、30 秒配置 Supabase（多人独立空间）

1. 在 [Supabase](https://supabase.com) 新建免费项目，在 **SQL Editor** 执行 [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql)。
2. 插入你的好友邀请码（数据库仅存 SHA-256 哈希）：
   ```sql
   insert into public.invite_codes (code_hash, label, max_uses)
   values (
     encode(extensions.digest('CS193T-FRIEND-2026', 'sha256'), 'hex'),
     'Friends Cohort',
     20
   );
   ```
3. 在 **Project Settings → API** 复制 `Project URL`（`VITE_SUPABASE_URL`）和 `anon public key`（`VITE_SUPABASE_ANON_KEY`）。
4. 在 **Authentication → URL Configuration** 将你的 Render 域名加入 `Site URL` 与 `Redirect URLs`。

---

## 三、Render Static Site 免费部署 & GitHub Actions 保活

1. 将代码推送到 GitHub 后，在 Render 点击 **New + → Blueprint** 选中仓库（自动读取 [`render.yaml`](render.yaml)），按需填入 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`（不填则自动以本地游客模式运行）。
2. 在 GitHub 仓库 **Settings → Secrets → Actions** 添加 `SUPABASE_URL` 与 `SUPABASE_ANON_KEY`，工作流 [`.github/workflows/sync-course.yml`](.github/workflows/sync-course.yml) 每日同步课程时会自动调用只读 `health_ping()` 防止 Supabase 免费版休眠。
