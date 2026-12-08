<script setup lang="ts">
import type { TabbarChangePayload } from '@wot-ui/x/components/wd-tabbar/types'
import { onMounted } from 'vue'

defineOptions({ name: 'DemoTabBar' })

const props = withDefaults(defineProps<{
  /** 当前激活项 key */
  current: string
}>(), {})

onMounted(() => {
  // #ifdef WEB || H5 || APP || APP-PLUS
  uni.hideTabBar({ fail: () => {} })
  // #endif
})

interface TabItem {
  key: string
  text: string
  icon: string
  path: string
}

const tabs: TabItem[] = [
  { key: 'home', text: '工作台', icon: 'home', path: '/pages/home/index' },
  { key: 'message', text: '消息', icon: 'message', path: '/pages/message/index' },
  { key: 'profile', text: '我的', icon: 'user', path: '/pages/profile/index' },
]

function onTabChange({ value }: TabbarChangePayload) {
  if (value === props.current)
    return
  const target = tabs.find(item => item.key === value)
  if (target)
    uni.switchTab({ url: target.path })
}
</script>

<template>
  <view class="cm-tabbar-wrap">
    <wd-tabbar fixed safe-area-inset-bottom placeholder :model-value="current" @change="onTabChange">
      <wd-tabbar-item
        v-for="item in tabs"
        :key="item.key"
        :name="item.key"
        :title="item.text"
        :icon="item.icon"
      />
    </wd-tabbar>
  </view>
</template>
