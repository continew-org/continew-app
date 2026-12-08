<script setup lang="ts">
import { onMounted } from 'vue'
import { useTheme } from '@/composables/use-theme'

/**
 * 页面主题包裹层：每个页面的根容器，负责将主题模式与 defineTheme() 配置挂载到 wd-config-provider。
 * 具体页面底色、原生导航栏同步及 RootPortal 宿主由内部的 DemoThemeSurface 读取 useGlobalConfig().tokens 完成。
 */
const { theme, brandTheme, themeVars, listenSystemTheme } = useTheme()

onMounted(listenSystemTheme)
</script>

<template>
  <wd-config-provider
    :theme="theme"
    :theme-config="brandTheme"
    :theme-vars="themeVars"
    custom-style="display:flex;flex-direction:column;min-height:100%;"
  >
    <DemoThemeSurface>
      <slot />
    </DemoThemeSurface>
  </wd-config-provider>
</template>
