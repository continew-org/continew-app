# AGENTS.md

面向在本仓库工作的 AI 编程智能体的精简工程指引。架构选型背景、踩坑备忘与后端接入指南见 [docs/architecture.md](./docs/architecture.md)；外部社区贡献与 PR 礼仪见 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## 1. 技术栈与平台策略

- **底座**：uni-app x（Vapor 模式，页面入口 `App.uvue` / `pages/**/*.uvue`，组件保留 `.vue`）+ Vue 3.5 + Vite 5.2.8 + TypeScript strict + `@wot-ui/x` + UnoCSS + Pinia 3
- **运行时**：Node 22+ | pnpm 12（`packageManager` 锁定，禁止 npm/yarn）
- **三端策略**：代码与协议保持 **App / 微信小程序 / H5** 三端兼容；Linux 环境优先验证 H5 联调与 `mp-weixin` 编译门禁，App 与小程序真机调试在 Windows / HBuilderX 完成。本期不做桌面端（Tauri）。

## 2. Monorepo 结构与包边界

| 包 | 职责 | 边界约束 |
|:---|:-----|:---------|
| `@continew-app/core` | 协议无关通用运行时（请求/上传、会话/代次、纯 TS RSA、`useList`/`usePermission`/`useDict`/`useRouteGuard`、反馈、安全导航） | 无 UI 依赖；不写死 ContiNew Admin 私有路径或响应壳 |
| `@continew-app/admin-adapter` | ContiNew Admin v4/v5 协议适配器（`R<T>` 解包、BODY 单飞刷新、多租户头、`428` 改密拦截、标准 API 模块） | 仅依赖 `@continew-app/core` |
| `@continew-app/ui` | 基于 `@wot-ui/x` 的 `Cm*` 薄壳（`CmPage` / `CmEmpty` / `CmAuth` / `CmDictTag` / `CmUpload`） | 只依赖 `@wot-ui/x` + Vue，不依赖 `core` 或第二家组件库；保留 `.vue` |
| `@continew-app/eslint-config` | 唯一 ESLint 配置源（含机器红线） | 各包不单独维护 `.eslintrc` |
| `@continew-app/demo` | ContiNew Admin 集成基座 & 唯一页面规范载体（`.uvue`） | 新增页面照它的结构写，所有中后台开关由后端或 env 驱动 |

## 3. 常用命令与提交前门禁

```bash
pnpm install              # 安装依赖
pnpm dev:h5               # H5 开发（端口 5173，/api 代理到 localhost:8000）
pnpm dev:mp-weixin        # 微信小程序开发构建
pnpm dev:app              # App 开发构建
pnpm lint / pnpm lint:fix # ESLint 检查与自动修复
pnpm lint:redline         # review-lint 红线扫描
pnpm typecheck            # 全仓 tsc / vue-tsc 类型检查
pnpm test                 # Vitest + tools 单测
pnpm build                # 生产构建（H5 + 微信小程序）
pnpm verify               # 完整门禁：lint + lint:redline + typecheck + build
pnpm verify:quick         # 快速门禁：lint + lint:redline + typecheck
```

**提交前必须全绿**：`pnpm verify && pnpm test`。AI 生成较大部分改动时，commit 末尾追加 `Assisted-by: <Agent>` trailer。

## 4. ContiNew Admin 核心协议速查

- **响应壳 `R<T>`**：`{ code, data, msg, success, timestamp }`（`code` 为字符串如 `"0"` / `"428"`）；业务错误多为 HTTP 200 + `success: false`，由 `continewResponseAdapter` 统一转 `ApiError`。
- **认证与刷新**：登录需 `clientId`（后台 `sys_client` 设为 `refresh_token_mode = BODY`）+ `authType` + RSA 加密密码 + 动态图形验证码（`CaptchaResp.isEnabled`）；401 单飞刷新区分终态（401/业务拒绝 → 清会话）与临时故障（断网/429/5xx → 保留会话），并用 `authGeneration` 防旧请求误杀新会话。
- **多租户头**：登录显式传 `X-Tenant-Code`；业务请求自动注 `X-Tenant-Id`；`/auth/refresh`、`/auth/logout` 及非 `SOCIAL` 登录严格豁免 `X-Tenant-Id`。
- **分页与删除**：分页统一 `{ page, size, sort? }` → `{ list, total }`；批量删除走 `DELETE /xxx` + `{ ids }`；`PATCH` 仅在微信小程序降级为 `POST + X-HTTP-Method-Override`，H5/App 直发原生 `PATCH`。
- **密码过期**：业务码 `"428"` 由 `onPasswordExpired` 统一拦截跳转 `/pages/pwd-expired/index`。

## 5. 代码红线（违反即返工）

| # | 红线 | 拦截方式 |
|:--|:-----|:---------|
| 1 | 不裸调 `uni.request` / `uni.uploadFile`：一律走 `@continew-app/core` 请求器或 `@continew-app/admin-adapter` | `review-lint`（白名单：`packages/core/src/http/`） |
| 2 | 不裸调 `uni.navigateBack`：一律走 `safeBack()` | ESLint `no-restricted-properties` |
| 3 | 不裸调 `uni.showModal` 做删除确认：一律走 `confirmDelete()` | ESLint `no-restricted-properties` |
| 4 | 不裸调 `uni.showToast` / `showLoading` / `hideToast` / `hideLoading`：一律走 `feedback` 实例 | ESLint `no-restricted-properties` |
| 5 | 列表页必须有加载 / 错误 / 空三态：用 `useList()` + `<cm-page>` | 人工 / 审查遵守 |
| 6 | 不引入第二家 UI 组件库：只用 `@wot-ui/x` + `Cm*` 薄壳 | `review-lint` |
| 7 | SFC 不写 `<style>` 块、不写 `:deep()`：用 UnoCSS 语义短名（`text-main` / `bg-card` 等），不手拼 `wot-*` 类名 | ESLint `vue/no-restricted-block` |
| 8 | 不写硬编码中性色 / 色值（`bg-white` / `bg-gray-100` / `bg-[#fff]`）：统一用 `tokens.css` 语义类 | `review-lint` |
| 9 | 组件脚本与模板各 ≤300 行：纯计算抽到 `core` 或独立模块 | ESLint `vue/max-lines-per-block` |
| 10 | 依赖版本统一放根 `pnpm-workspace.yaml` 的 `catalog`，各 `package.json` 写 `catalog:`，内部包写 `workspace:*` | `review-lint` |
| 11 | 新增 `VITE_*` 环境变量必须同步到 `.env.example` | `review-lint` |
| 12 | 权限控制用 `<cm-auth>` 或 `appPermission`，不写自定义指令；加密与上传禁依赖 DOM / `FormData` | 人工 / 审查遵守 |

## 6. 常见任务与高频约束

- **改 manifest**：改 `apps/demo/manifest.config.ts`，禁止手改生成产物 `src/manifest.json`。
- **`@wot-ui/x` API 差异**：按钮镂空用 `variant="plain"`；表单项标题用 `title`；`wd-tabbar` 用 `@change`；图标名必须核对 `@wot-ui/x/components/wd-icon/icons.generated.ts`（拼错静默空白）；`defineTheme()` 禁写 `var(...)`。
- **双主题**：页面必须用 `<DemoTheme>` 包裹（小程序无全局 App 模板）；`tokens.css` 中引用 `var(--wot-*)` 的 `--cm-*` 须在 `.wot-theme-dark` 重新声明（`review-lint` 拦截）。
- **外部社区 PR**：对外提 Issue/PR 时遵循 [CONTRIBUTING.md](./CONTRIBUTING.md)，不以 AI 身份在讨论区发表评论，新增第三方依赖须先在 Issue 讨论评估体积与三端兼容性。
