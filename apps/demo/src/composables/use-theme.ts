import type { ConfigProviderThemeVars, Theme } from '@wot-ui/x/components/wd-config-provider/types'
import { defineTheme } from '@wot-ui/x/styles/theme-config'
import { computed, ref } from 'vue'

/**
 * 双主题（默认亮色）
 *
 * 三态而不是两态：light / dark / auto。
 * 只做 light+dark 切换的后果是「用户手动切成暗色后，系统切回亮色时 App 不跟随」，
 * 这是移动端最常见的主题 bug。auto 是默认值，用户手动切过之后才固化。
 *
 * Wot UI X（uni-app x Vapor）下：
 * - 组件主题通过 defineTheme() + wd-config-provider 的 themeConfig / themeVars 注入（值为具体 CSS 字符串，不能写 var(...)）
 * - 业务容器通过 Provider 内部组件读取 useGlobalConfig().tokens，并与 tokens.css 的 .wot-theme-dark 保持同源
 */
export type ThemeMode = 'light' | 'dark' | 'auto'
export type ResolvedTheme = Theme

const STORAGE_KEY = 'cm_theme_mode'

const BRAND_SCALE = {
  blue1: '#e8f3ff',
  blue2: '#bedaff',
  blue3: '#94bfff',
  blue4: '#6aa1ff',
  blue5: '#4080ff',
  blue6: '#165dff',
  blue7: '#0e42d2',
  blue8: '#072ca6',
  blue9: '#031a79',
  blue10: '#000d4d',
} as const

// @wot-ui/x themeOverrideNames 仅开放被组件实际消费的 primary 键（1/2/3/5/6/7，无 4/8/9/10）
const BRAND_LIGHT = {
  ...BRAND_SCALE,
  primary1: BRAND_SCALE.blue1,
  primary2: BRAND_SCALE.blue2,
  primary3: BRAND_SCALE.blue3,
  primary5: BRAND_SCALE.blue5,
  primary6: BRAND_SCALE.blue6,
  primary7: BRAND_SCALE.blue7,
} as const

const BRAND_DARK = {
  ...BRAND_SCALE,
  primary1: BRAND_SCALE.blue10,
  primary2: BRAND_SCALE.blue9,
  primary3: BRAND_SCALE.blue8,
  primary5: BRAND_SCALE.blue6,
  primary6: BRAND_SCALE.blue5,
  primary7: BRAND_SCALE.blue4,
} as const

/**
 * 品牌主题配置（Wot UI X defineTheme）：
 * - 亮/暗主色阶与 tokens.css 的 --cm-brand-1..10 一致，暗色下整条反转并提亮 primary6 至 #4080ff
 * - 暗色下将 filledOppo（卡面/浮层）对齐为 coolgrey-9(#272b3b)，避免组件库默认 #000000 比页面底 #1d1f29 更深
 */
export const brandTheme = defineTheme({
  base: {
    components: {
      cell: {
        padding: '12px 16px',
        titleFontSize: '15px',
        labelFontSize: '12px',
      },
      tabbar: {
        height: '56px',
      },
    },
  },
  light: {
    colors: {
      ...BRAND_LIGHT,
      filledBottom: '#f7f8fa',
      filledOppo: '#ffffff',
    },
  },
  dark: {
    colors: {
      ...BRAND_DARK,
      filledBottom: '#1d1f29',
      filledOppo: '#272b3b',
    },
  },
})

function readStoredMode(): ThemeMode {
  const stored = uni.getStorageSync(STORAGE_KEY)
  return stored === 'light' || stored === 'dark' || stored === 'auto' ? stored : 'auto'
}

function readSystemTheme(): ResolvedTheme {
  const info = uni.getSystemInfoSync() as { theme?: string }
  if (info?.theme === 'dark')
    return 'dark'
  if (info?.theme === 'light')
    return 'light'
  // H5 / Web 端 systemInfo 不带 theme 字段，退回媒体查询
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  return 'light'
}

const mode = ref<ThemeMode>(readStoredMode())
const systemTheme = ref<ResolvedTheme>(readSystemTheme())
let listening = false

const isDark = computed(() => (mode.value === 'auto' ? systemTheme.value === 'dark' : mode.value === 'dark'))
const theme = computed<ResolvedTheme>(() => (isDark.value ? 'dark' : 'light'))
const themeVars: ConfigProviderThemeVars = {}

function setMode(next: ThemeMode) {
  mode.value = next
  uni.setStorageSync(STORAGE_KEY, next)
}

function toggleTheme() {
  setMode(isDark.value ? 'light' : 'dark')
}

function listenSystemTheme() {
  if (listening)
    return
  listening = true
  // onThemeChange 仅 App / 小程序可用（需 pages.json 开启 darkmode），Web 用媒体查询
  if (typeof uni.onThemeChange === 'function') {
    uni.onThemeChange((res: { theme?: string }) => {
      systemTheme.value = res?.theme === 'dark' ? 'dark' : 'light'
    })
    return
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      systemTheme.value = e.matches ? 'dark' : 'light'
    })
  }
}

export function useTheme() {
  return { mode, theme, isDark, brandTheme, themeVars, setMode, toggleTheme, listenSystemTheme }
}
