import type { ConfigProviderThemeVars, Theme } from '@wot-ui/x/components/wd-config-provider/types'
import { defineTheme } from '@wot-ui/x/styles/theme-config'
import { computed, ref } from 'vue'

export type ThemeMode = 'light' | 'dark' | 'auto'
export type ResolvedTheme = Theme

const STORAGE_KEY = 'cm_theme_mode'

const BRAND_SCALE = {
  blue1: '#eff6ff',
  blue2: '#dbeafe',
  blue3: '#93c5fd',
  blue4: '#60a5fa',
  blue5: '#3b82f6',
  blue6: '#2563eb',
  blue7: '#1d4ed8',
  blue8: '#1e40af',
  blue9: '#1e3a8a',
  blue10: '#0f1f4a',
} as const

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
 * 现代双主题配置（浅色 Alabaster #f4f6fa + 深色纯粹 Obsidian #09090b / 卡片 #131317）：
 * 与 tokens.css 严格同源，保证 Wot UI X 组件与业务容器零色差。
 */
export const brandTheme = defineTheme({
  base: {
    components: {
      cell: {
        padding: '14px 16px',
        titleFontSize: '15px',
        labelFontSize: '12px',
      },
      tabbar: {
        height: '58px',
      },
    },
  },
  light: {
    colors: {
      ...BRAND_LIGHT,
      filledBottom: '#f4f6fa',
      filledOppo: '#ffffff',
      filledContent: '#f0f3f8',
    },
  },
  dark: {
    colors: {
      ...BRAND_DARK,
      filledBottom: '#09090b',
      filledOppo: '#131317',
      filledContent: '#1c1c23',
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
