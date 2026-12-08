<script setup lang="ts">
import { onHide, onShow, onUnload } from '@dcloudio/uni-app'
import { useGlobalConfig } from '@wot-ui/x/composables/use-global-config'
import { providePagePortal } from '@wot-ui/x/composables/use-page-portal'
import { computed, watchEffect } from 'vue'

/**
 * Provider 内部业务表面容器：
 * 1. 通过 useGlobalConfig().tokens 读取当前主题解析后的具体色值（Wot UI X 推荐写法）
 * 2. 挂载 providePagePortal() 与 <wd-portal-host /> 宿主节点，支撑页面内外移弹层
 * 3. 将页面底色与原生导航栏颜色同步到当前解析主题
 */
const { config, tokens } = useGlobalConfig()
const { setActive, dispose } = providePagePortal()

const isDark = computed(() => config.value.theme === 'dark')
const pageStyle = computed(() => `background-color:${tokens.value['filled-bottom']};color:${tokens.value['text-main']};`)

onShow(() => setActive(true))
onHide(() => setActive(false))
onUnload(dispose)

watchEffect(() => {
  const dark = isDark.value
  const bg = tokens.value['filled-bottom']
  const navBg = dark ? tokens.value['filled-bottom'] : tokens.value['filled-oppo']
  if (typeof uni.setNavigationBarColor === 'function') {
    uni.setNavigationBarColor({
      frontColor: dark ? '#ffffff' : '#000000',
      backgroundColor: navBg,
      fail: () => {},
    })
  }
  if (typeof uni.setBackgroundColor === 'function') {
    uni.setBackgroundColor({ backgroundColor: bg })
  }
})
</script>

<template>
  <view
    class="min-h-screen bg-page"
    :class="isDark ? 'wot-theme-dark' : ''"
    :style="pageStyle"
  >
    <slot />
    <wd-portal-host />
  </view>
</template>
