#!/usr/bin/env node
/**
 * ContiNew App 红线扫描器（review-lint）。
 *
 * 扫描 ESLint 无法覆盖的工程红线：
 * - package.json 依赖版本是否写死（应统一用 catalog:）
 * - 是否引入第二家 UI 组件库（只用 @wot-ui/x）
 * - 是否在页面/组件/业务 TS 中裸调 uni.request 或 uni.uploadFile（应走 @continew-app/core）
 * - 是否写了硬编码中性色 / 色值（双主题下不会翻转，必须走语义类）
 * - 各 app 的 tokens.css 中引用 wot 变量的语义 token 是否在暗色块重新声明
 * - 各 app 引用的 import.meta.env.VITE_* 环境变量是否均已同步进 .env.example
 *
 * 用法：node tools/review-lint.mjs [--diff]（--diff 只扫描 git 暂存区，供 pre-commit 使用；
 * tokens.css 与 .env.example 守卫始终全量执行）
 */
import { execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { parseCssBlocks } from './css-blocks.mjs'

const ROOT = process.cwd()
const DIFF_MODE = process.argv.includes('--diff')

const RED = '\x1B[31m'
const YELLOW = '\x1B[33m'
const RESET = '\x1B[0m'

const issues = []

function relPath(file) {
  return relative(ROOT, file).replaceAll('\\', '/')
}

function report(level, file, line, message) {
  issues.push({ level, file, line, message })
}

function getAppDirs() {
  const appsRoot = join(ROOT, 'apps')
  if (!existsSync(appsRoot))
    return []
  return readdirSync(appsRoot)
    .map(name => join(appsRoot, name))
    .filter(full => statSync(full).isDirectory())
}

function walkDir(dir, predicate, acc = []) {
  if (!existsSync(dir))
    return acc
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === 'unpackage' || entry === '.git')
      continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory())
      walkDir(full, predicate, acc)
    else if (predicate(entry, full))
      acc.push(full)
  }
  return acc
}

function getSourceFiles() {
  if (DIFF_MODE) {
    try {
      const out = execSync('git diff --cached --name-only --diff-filter=ACM', { cwd: ROOT, encoding: 'utf8' }) // NOSONAR: 本地 pre-commit 脚本，git 跨平台无固定绝对路径，信任开发者 PATH
      return out.split('\n').filter(f => /\.(u?vue|ts|json)$/.test(f) && !f.includes('node_modules'))
    }
    catch {
      return []
    }
  }
  const files = []
  walkDir(join(ROOT, 'apps'), entry => /\.(u?vue|ts|json)$/.test(entry), files)
  walkDir(join(ROOT, 'packages'), entry => /\.(u?vue|ts|json)$/.test(entry), files)
  return files
}

function scanPackageJson(file) {
  const content = readFileSync(file, 'utf8')
  const rel = relPath(file)
  for (const match of content.matchAll(/"([^"]+)":\s*"(\^|~|>=?)[^"]+"/g)) {
    const [, dep, range] = match
    if (dep === 'node' || dep === 'pnpm')
      continue
    report('error', rel, 0, `依赖 "${dep}" 写死了版本号（${range}...），请改为 "catalog:" 并在根 pnpm-workspace.yaml 的 catalog 中声明`)
  }
}

function scanNetworkCalls(file, content, rel) {
  // 白名单：请求层实现与单测文件
  if (rel.includes('packages/core/src/http/') || rel.includes('/tests/'))
    return

  for (const match of content.matchAll(/uni\.request\s*\(/g)) {
    const line = content.slice(0, match.index).split('\n').length
    report('error', rel, line, '裸调 uni.request，请使用 @continew-app/core 的 createRequestor')
  }

  for (const match of content.matchAll(/uni\.uploadFile\s*\(/g)) {
    const line = content.slice(0, match.index).split('\n').length
    report('error', rel, line, '裸调 uni.uploadFile，请使用 @continew-app/core 请求器的 upload()')
  }
}

function scanVueFile(file) {
  const content = readFileSync(file, 'utf8')
  const rel = relPath(file)

  scanNetworkCalls(file, content, rel)

  // 第二家 UI 组件库
  const bannedLibs = ['@nutui', 'uview-plus', 'uv-ui', 'sard-uniapp', 'tdesign-miniprogram', 'vant-weapp']
  for (const lib of bannedLibs) {
    if (content.includes(lib)) {
      report('error', rel, 0, `引入第二家 UI 组件库 "${lib}"，本项目只用 @wot-ui/x + Cm* 薄壳`)
    }
  }

  // 硬编码中性色：双主题的杀手（红线 8）
  const HARDCODED_NEUTRAL = /(?:^|[\s"':])((?:bg|text|border|divide|from|via|to)-(?:white|black|(?:gray|slate|zinc|neutral|stone)-\d{2,3}))(?=[\s"':])/g
  for (const match of content.matchAll(HARDCODED_NEUTRAL)) {
    const line = content.slice(0, match.index).split('\n').length
    report('error', rel, line, `硬编码中性色 "${match[1]}"，暗色模式下不会翻转；请改用语义类：bg-card / bg-page / bg-sunken / bg-divider / bg-on-brand / text-main / text-secondary / text-on-brand / border-line`)
  }

  // 硬编码色值：bg-[#fff] / text-[#333] 同理，且绕过了 tokens.css 这唯一值来源
  for (const match of content.matchAll(/(?:bg|text|border)-\[#[0-9a-fA-F]{3,8}\]/g)) {
    const line = content.slice(0, match.index).split('\n').length
    report('error', rel, line, `硬编码色值 "${match[0]}"，请用语义类（值统一在 src/styles/tokens.css）`)
  }
}

function scanTsFile(file) {
  const content = readFileSync(file, 'utf8')
  const rel = relPath(file)
  scanNetworkCalls(file, content, rel)
}

/**
 * 主题 token 冻结检查：自动发现 apps/<name>/src/styles/tokens.css。
 * 凡在亮色块引用 var(--wot-*) 的 --cm-* 语义 token，必须在 .wot-theme-dark 块重新声明。
 */
function scanThemeTokens() {
  for (const appDir of getAppDirs()) {
    const tokenPath = join(appDir, 'src/styles/tokens.css')
    const rel = relPath(tokenPath)
    if (!existsSync(tokenPath)) {
      report('warn', relPath(appDir), 0, '应用目录缺少 src/styles/tokens.css，已跳过暗色主题 token 冻结检查')
      continue
    }

    const css = readFileSync(tokenPath, 'utf8')
    const blocks = parseCssBlocks(css)
    const lightBody = blocks
      .filter(b => b.selector.includes(':root') || b.selector === 'page')
      .map(b => b.body)
      .join('\n')
    const darkBody = blocks.find(b => b.selector.includes('.wot-theme-dark'))?.body ?? ''

    const refsWot = [...lightBody.matchAll(/(--cm-[\w-]+)\s*:[^;]*var\(--wot-[^;]*;/g)].map(m => m[1])
    const darkDeclared = new Set([...darkBody.matchAll(/(--cm-[\w-]+)\s*:/g)].map(m => m[1]))
    const missing = [...new Set(refsWot)].filter(name => !darkDeclared.has(name))
    if (missing.length > 0) {
      report('error', rel, 0, `暗色主题变量冻结：${missing.join('、')} 在亮色块引用了 var(--wot-*) 但未在 .wot-theme-dark 重新声明——暗色下将冻结在亮色值；请在暗色块重新声明`)
    }
  }
}

function parseDeclaredEnvKeys(envExamplePath) {
  const envContent = readFileSync(envExamplePath, 'utf8')
  const declaredKeys = new Set()
  for (const line of envContent.split(/\r?\n/)) {
    const match = /^[ \t]*(VITE_[A-Z0-9_]+)[ \t]*=/.exec(line)
    if (match) {
      declaredKeys.add(match[1])
    }
  }
  return declaredKeys
}

function scanAppEnvRefs(appDir, envExamplePath, declaredKeys) {
  const envExampleRel = relPath(envExamplePath)
  const codeFiles = walkDir(appDir, entry => /\.(u?vue|ts)$/.test(entry) && !entry.endsWith('.d.ts'))
  for (const file of codeFiles) {
    const content = readFileSync(file, 'utf8')
    const rel = relPath(file)
    for (const match of content.matchAll(/import\.meta\.env\.(VITE_[A-Z0-9_]+)/g)) {
      const key = match[1]
      if (!declaredKeys.has(key)) {
        const line = content.slice(0, match.index).split('\n').length
        report('error', rel, line, `引用了环境变量 "${key}"，但未在 ${envExampleRel} 中声明`)
      }
    }
  }
}

/**
 * 环境变量同步检查（红线 11）：凡在 apps/<name> 代码中引用的 VITE_* 变量，必须同步声明在对应应用的 .env.example 中。
 */
function scanEnvExamples() {
  for (const appDir of getAppDirs()) {
    const envExamplePath = join(appDir, '.env.example')
    if (!existsSync(envExamplePath)) {
      report('warn', relPath(appDir), 0, '应用目录缺少 .env.example')
      continue
    }
    const declaredKeys = parseDeclaredEnvKeys(envExamplePath)
    scanAppEnvRefs(appDir, envExamplePath, declaredKeys)
  }
}

function main() {
  scanThemeTokens()
  scanEnvExamples()

  const files = getSourceFiles()
  if (files.length === 0) {
    console.log('[review-lint] 无待扫描文件')
    return
  }

  for (const file of files) {
    const full = file.startsWith(ROOT) ? file : join(ROOT, file)
    if (file.endsWith('package.json'))
      scanPackageJson(full)
    else if (file.endsWith('.vue') || file.endsWith('.uvue'))
      scanVueFile(full)
    else if (file.endsWith('.ts') && !file.endsWith('.d.ts'))
      scanTsFile(full)
  }

  const errors = issues.filter(i => i.level === 'error')
  const warnings = issues.filter(i => i.level === 'warn')

  for (const { level, file, line, message } of issues) {
    const color = level === 'error' ? RED : YELLOW
    const location = line ? `${file}:${line}` : file
    console.log(`${color}[${level.toUpperCase()}]${RESET} ${location}  ${message}`)
  }

  console.log(`\n[review-lint] 扫描 ${files.length} 个文件：${errors.length} 个错误，${warnings.length} 个警告`)
  if (errors.length > 0)
    process.exit(1)
}

main()
