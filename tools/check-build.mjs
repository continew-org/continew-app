#!/usr/bin/env node
/**
 * 构建产物冒烟守卫（check-build）：
 * 规避 @uni-helper/unh build 在 Vite 报错时仍可能返回退出码 0 的盲区，
 * 强制校验 H5 与微信小程序核心产物已真实生成且结构有效。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const DEMO_DIST = join(ROOT, 'apps/demo/dist/build')
const errors = []

function assertFile(relPath, minBytes = 1) {
  const full = join(DEMO_DIST, relPath)
  if (!existsSync(full)) {
    errors.push(`缺失构建产物：apps/demo/dist/build/${relPath}`)
    return null
  }
  const size = statSync(full).size
  if (size < minBytes) {
    errors.push(`构建产物异常过小（${size}B）：apps/demo/dist/build/${relPath}`)
    return null
  }
  return full
}

function checkH5() {
  const htmlPath = assertFile('h5/index.html', 100)
  if (htmlPath) {
    const html = readFileSync(htmlPath, 'utf8')
    if (!html.includes('<script')) {
      errors.push('H5 产物 index.html 缺少入口脚本标签')
    }
  }
  const assetsDir = join(DEMO_DIST, 'h5/assets')
  if (!existsSync(assetsDir)) {
    errors.push('缺失 H5 静态资源目录：apps/demo/dist/build/h5/assets')
    return
  }
  const jsFiles = readdirSync(assetsDir).filter(f => f.endsWith('.js'))
  if (jsFiles.length === 0) {
    errors.push('H5 产物 assets 目录未生成任何 .js 文件')
  }
}

function checkMpWeixin() {
  assertFile('mp-weixin/app.js', 50)
  const appJsonPath = assertFile('mp-weixin/app.json', 50)
  if (appJsonPath) {
    try {
      const parsed = JSON.parse(readFileSync(appJsonPath, 'utf8'))
      if (!Array.isArray(parsed.pages) || parsed.pages.length === 0) {
        errors.push('微信小程序产物 app.json 缺少有效的 pages 列表')
      }
    }
    catch (err) {
      errors.push(`微信小程序产物 app.json 解析失败：${err instanceof Error ? err.message : String(err)}`)
    }
  }
}

checkH5()
checkMpWeixin()

if (errors.length > 0) {
  for (const msg of errors) {
    console.error(`[check-build] ERROR: ${msg}`)
  }
  process.exit(1)
}

console.log('[check-build] H5 与微信小程序构建产物冒烟校验通过')
