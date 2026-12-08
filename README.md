# ContiNew App

面向 Vibe Coding 的多端工程脚手架（App / 微信小程序 / H5 / 桌面端）。

[![GitHub](https://img.shields.io/github/stars/continew-org/continew-app?style=social)](https://github.com/continew-org/continew-app)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![CI](https://github.com/continew-org/continew-app/actions/workflows/ci.yml/badge.svg)](https://github.com/continew-org/continew-app/actions/workflows/ci.yml)

📚 [官方文档](https://continew.top) | 💬 [官方交流群](https://continew.top/discussion.html)

## 简介

ContiNew App 是 OpenContiNew 社区的多端工程脚手架，目标平台为 **App（Android/iOS）、微信小程序、H5、桌面端（Tauri，规划中）** 多端一套代码。

它的差异化不在组件，而在**工程治理与 AI 协作**：

- **AI 工程化闭环**：`AGENTS.md` 单一事实源 + 提交前真门禁（lint / typecheck / build），让 AI 写出的代码必须通过机器检查，而不只是文档约束
- **开箱对接 ContiNew Admin**：内置 `@continew-app/admin-adapter` 协议适配层（`R<T>` 解包、BODY 单飞刷新、多租户头、纯 TS RSA 加密、`428` 密码过期拦截、字典/权限/上传）
- **预封装业务组件**：`Cm*` 薄壳组件（`CmPage` / `CmEmpty` / `CmAuth` / `CmDictTag` / `CmUpload`）+ 组合式函数，AI 只能装配不能重写
- **现代技术栈**：uni-app x（Vapor 模式 + Vue 3.5 + Vite 5 + TS strict）+ `@wot-ui/x` + UnoCSS + Pinia 3 + pnpm catalog 集中版本管理

## 技术栈

| 层 | 选型 |
|:-----|:-----|
| 跨端框架 | uni-app x（Vapor 模式 + Vue 3.5 + Vite 5 + TypeScript strict） |
| UI 组件库 | `@wot-ui/x`（`Cm*` 薄壳封装） |
| 原子化 CSS | UnoCSS（`presetUni` + `presetRemToPx` + `presetWot`） |
| 状态管理 | Pinia 3 |
| 后端适配 | `@continew-app/admin-adapter`（对接 ContiNew Admin v4/v5） |
| 包管理 | pnpm 12（workspace + catalog 集中版本） |
| 质量门禁 | ESLint（`@antfu/eslint-config`）+ `review-lint` + `vue-tsc` + Vitest + 构建验证 |

> 架构选型、踩坑备忘与 ContiNew Admin 移动端 `sys_client` 初始化说明，见 [docs/architecture.md](docs/architecture.md) 与 [AGENTS.md](AGENTS.md)。

## 快速开始

### 环境要求

- Node.js 22+
- pnpm 12+（推荐 `corepack enable`，仓库 `packageManager` 字段已锁定版本）

### 安装与启动

```bash
# 安装依赖
pnpm install

# 启动演示应用（H5，默认端口 5173，/api 反代到 localhost:8000 对接 ContiNew Admin）
pnpm dev:demo

# 微信小程序（编译后导入微信开发者工具）
pnpm dev:mp-weixin

# App（编译后导入 HBuilderX 真机运行）
pnpm dev:app
```

### 环境变量（appid）

H5 与微信小程序**本地开发无需任何 appid**，开箱即跑。只有以下场景才需要配置真实 appid：

- **发布微信小程序** → 需微信小程序 appid（`wx*`，绑定你的小程序主体）
- **App 云端打包 / 开 uni 统计** → 需 uni 应用 appid（`__UNI__*`，DCloud 应用标识）

配置方式（真实值**绝不提交**，`.env` 已被 gitignore）：

```bash
# 复制模板为本地 .env，填入你自己的真实 appid
cp apps/demo/.env.example apps/demo/.env
# 编辑 apps/demo/.env：VITE_UNI_APPID= / VITE_WX_APPID=
```

`src/manifest.json` 由 `manifest.config.ts` 在 dev/build 时自动生成（已 gitignore），请勿手改；appid 从 `.env` 读取。

### 提交前门禁

```bash
# 完整验证：lint + typecheck + 三端构建
pnpm verify

# 快速验证：lint + typecheck
pnpm verify:quick
```

## 项目结构

```
continew-app/
├── apps/
│   └── demo/                 # ContiNew Admin 移动端集成基座（.uvue）
├── packages/
│   ├── core/                 # 协议无关通用运行时（请求/上传/会话/RSA/组合式函数）
│   ├── admin-adapter/        # ContiNew Admin v4/v5 协议与 API 适配器
│   ├── ui/                   # Cm* 薄壳组件（基于 @wot-ui/x）
│   └── eslint-config/        # 统一 ESLint 配置（含红线规则）
├── docs/                     # 架构决策与接入说明
└── tools/                    # 工程化工具（review-lint 红线扫描器）
```

## Roadmap

版本节奏三步走，详见 [ROADMAP.md](ROADMAP.md)（工作包在 [AtomGit 看板](https://atomgit.com/org/continew/kanban/3)跟踪）：

- **0.2.0 能力完备预览**（截至 2026-12-31）：会话契约收口、Cm* 业务组件层扩展、微信一键登录真实对接（code2Session）、全局异常与错误页规范
- **0.3.0 工程质量基线**（截至 2027-02-28）：三端演示交互回归、门禁与产物冒烟对齐、核心包测试覆盖基线、版本发布流水线与体积预算
- **1.0.0 GA 稳定发布**（截至 2027-03-31）：上手文档收口、ContiNew Admin 对接适配器（独立可选包）、文档站接入 continew.top；公共 API 语义化版本承诺
- **1.0+ 展望**：桌面端 Tauri、更多小程序平台、脚手架 CLI（不承诺，启动前先开 Issue 讨论）

## 项目源码

| 平台 | 地址 |
|:-----|:-----|
| GitHub | [continew-org/continew-app](https://github.com/continew-org/continew-app) |
| AtomGit | [continew/continew-app](https://atomgit.com/continew/continew-app) |
| Gitee | [continew/continew-app](https://gitee.com/continew/continew-app) |

## OpenContiNew 生态

| 项目 | 简介 |
|:-----|:-----|
| [continew-admin](https://github.com/continew-org/continew-admin) | 多租户中后台管理框架（Spring Boot 3 / Java 17） |
| [continew-admin-ui](https://github.com/continew-org/continew-admin-ui) | ContiNew Admin 前端（Vue 3 / Arco Design） |
| [continew-starter](https://github.com/continew-org/continew-starter) | 后端基础能力 Starter 库 |
| **continew-app** | 多端工程脚手架（本仓库） |

## 贡献

欢迎任何形式的贡献，请先阅读 [贡献指南](CONTRIBUTING.md)。提交代码前请确保 `pnpm verify` 三道门禁全部通过。

## License

[Apache-2.0](LICENSE) © 2026-present Charles7c Authors
