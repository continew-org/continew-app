# 架构决策、踩坑备忘与 ContiNew Admin 接入指南

本文档承接原 `AGENTS.md` 中的背景说明与运维细则，保持 `AGENTS.md` 精简聚焦当前硬约束。

## 1. 关键技术选型与约束

- **uni-app x Vapor 模式 + `@wot-ui/x`**：页面与入口使用 `.uvue`（`App.uvue`、`pages/**/*.uvue`），组件库及内部普通组件保留 `.vue`。`manifest.config.ts` 启用 `"uni-app-x": { "vapor": true, "styleIsolationVersion": "2", "vapor-default-script-lang": "ts" }`。
- **Vite 锁死 `5.2.8`**：`@dcloudio/vite-plugin-uni` 的 peerDependencies 锁定 `vite: 5.2.8`（且 CSS 预处理器使用 `sass`，不支持 `sass-embedded`），升级须待官方兼容后再改 `pnpm-workspace.yaml` 的 `catalog`。
- **Pinia 3 devtools alias stub**：Pinia 3 静态导入 `@vue/devtools-api`，在 `apps/demo/vite.config.ts` 中 alias 到 `src/stubs/devtools.ts` 空实现；**不能改用 `rollupOptions.external`**，否则产物残留裸 import 导致浏览器报错。
- **UnoCSS 组合与单位策略**：`presetUni` + `presetRemToPx` + `presetWot`，全站统一固定 `px`（`px-4 = 16px`），避免 H5 根字号缩放导致三端失真。语义色在 `apps/demo/uno.config.ts` 收敛为短名（`text-main` / `bg-card` 等），新增令牌前务必先用 `unocss` `createGenerator` 验证能生成 CSS，防止拼错静默失效。
- **零依赖纯 TS RSA 加密**：`packages/core/src/crypto/rsa.ts` 基于原生 `BigInt` 实现 DER SPKI/PKCS#1 解析与 PKCS#1 v1.5 加密，不依赖 `window` / `document` / `Buffer`，避免 `jsencrypt` 在微信小程序报错。
- **PATCH 方法平台差异**：H5 与 App 原生直发 `PATCH`（直接兼容 ContiNew Admin 的 `PATCH /user/profile/*`、`PATCH /user/message/*`）；仅微信小程序在 `packages/core/src/http/request.ts` 默认降级为 `POST + X-HTTP-Method-Override: PATCH`。若小程序端调用 PATCH 接口，需在后端注册 `X-HTTP-Method-Override` 过滤器或提供 POST 别名。

## 2. Wot UI X 与双主题踩坑备忘

1. **暗色卡面反转修正**：组件库暗色默认 `filledOppo` 为 `#000000`、比页面底 `#1d1f29` 更暗；`use-theme.ts` 的 `defineTheme()` 与 `tokens.css` 的 `.wot-theme-dark` 均将其对齐为 `#272b3b`，勿删。
2. **暗色类名挂载**：`@wot-ui/x` 的 `wd-config-provider` 不再自动挂 `.wot-theme-dark` class，由 `<DemoThemeSurface>` 在 Provider 内部读取 `useGlobalConfig().tokens` 并同步挂载 `.wot-theme-dark` 与原生导航栏色。
3. **CSS 自定义属性计算值继承**：`tokens.css` 中引用 `var(--wot-*)` 的 `--cm-*` 必须在 `.wot-theme-dark` 重新声明，否则暗色下冻结为亮色值（已由 `review-lint` 拦截）。
4. **自定义 TabBar 双重保险**：`pages.json` 的 `tabBar.height: "0"` 与 `DemoTabBar.vue` 的 `uni.hideTabBar()` 勿删，防止 Web/H5/App 原生 tabbar 遮挡 `wd-tabbar`。
5. **`manifest.json` 为生成产物**：由 `@uni-helper/unh` 在 dev/build 前根据 `apps/demo/manifest.config.ts` 自动生成（已 gitignore），请勿手改 `src/manifest.json`；保留 `@uni-helper/vite-plugin-uni-manifest` 依赖供 `unh` 检测。

## 3. ContiNew Admin 后端对接配置

### 3.1 移动端 `sys_client` 初始化（BODY 刷新模式）

ContiNew Admin v4.2+ / v5.0 默认 `PC` 客户端使用浏览器 HttpOnly Cookie 传输 Refresh Token；移动端（App / 小程序 / H5 统一）须在 `sys_client` 中配置 `refresh_token_mode = 'BODY'` 的客户端：

```sql
INSERT INTO sys_client (
  client_id, client_type, auth_type,
  active_timeout, timeout,
  refresh_token_timeout, refresh_token_mode, refresh_token_idle_timeout,
  status, create_user, create_time
) VALUES (
  'a9c4e7f2b8d140369e5a2c7f1b4d8e60',
  'ANDROID',
  '["ACCOUNT", "EMAIL", "PHONE", "SOCIAL"]',
  1800, 86400, 2592000, 'BODY', 0,
  1, 1, NOW()
);
```

随后复制 `apps/demo/.env.example` 为 `apps/demo/.env`，配置 `VITE_API_BASE_URL`、`VITE_CLIENT_ID` 与 `VITE_RSA_PUBLIC_KEY`。本地 H5 开发通过 `apps/demo/vite.config.ts` 将 `/api` 代理到 `http://localhost:8000`。

## 4. Linux vs Windows 多端验收清单

- **Linux（日常研发 & CI 门禁）**：
  - `pnpm verify && pnpm test`（覆盖 ESLint、review-lint、全包 typecheck、核心/适配器单测、H5 与 `mp-weixin` 生产构建）
  - `pnpm dev:h5` 直连本地 ContiNew Admin（8000 端口）联调登录、刷新、消息分页、字典、上传、资料与改密
- **Windows / HBuilderX（发版前真机回归）**：
  - 微信开发者工具导入 `apps/demo/dist/build/mp-weixin`，检查自定义 TabBar、暗色切换、RSA 登录、`<CmUpload>` 上传与 `PATCH` 请求兼容性
  - HBuilderX 5.31+ 导入 `apps/demo` 运行 Android / iOS 真机，核验 uni-app x Vapor 页面渲染、安全区、双主题与 `uni.uploadFile`
