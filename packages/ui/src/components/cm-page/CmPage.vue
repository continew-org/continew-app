<script setup lang="ts">
import CmEmpty from '../cm-empty/CmEmpty.vue'

defineOptions({ name: 'CmPage' })

withDefaults(defineProps<{
  /** 加载中（骨架/loading 态） */
  loading?: boolean
  /** 错误文案（非空即错误态） */
  error?: string | null
  /** 是否为空态（由调用方按数据判断） */
  empty?: boolean
  /** 空态文案 */
  emptyText?: string
  /** 是否展示分页底部状态区 */
  showFooter?: boolean
  /** 加载更多中 */
  loadingMore?: boolean
  /** 是否已加载完所有数据 */
  finished?: boolean
  /** 全部加载完的底部提示文案 */
  finishedText?: string
  /** 加载更多按钮文案 */
  loadMoreText?: string
}>(), {
  loading: false,
  error: null,
  empty: false,
  emptyText: '暂无数据',
  showFooter: false,
  loadingMore: false,
  finished: false,
  finishedText: '没有更多了',
  loadMoreText: '加载更多',
})

const emit = defineEmits<{
  retry: []
  loadMore: []
}>()
</script>

<template>
  <view class="cm-page min-h-full">
    <!-- 加载态 -->
    <view v-if="loading" class="flex flex-row items-center justify-center py-24">
      <wd-loading size="20px" />
    </view>

    <!-- 错误态 -->
    <view v-else-if="error" class="flex flex-col items-center justify-center py-24">
      <text class="text-sm text-secondary">
        {{ error }}
      </text>
      <view class="mt-6">
        <wd-button size="small" variant="plain" @click="emit('retry')">
          重试
        </wd-button>
      </view>
    </view>

    <!-- 空态 -->
    <slot v-else-if="empty" name="empty">
      <CmEmpty :text="emptyText" />
    </slot>

    <!-- 正常内容 + 可选分页尾态 -->
    <template v-else>
      <slot />
      <view v-if="showFooter" class="flex flex-row items-center justify-center py-4">
        <wd-loading v-if="loadingMore" size="16px" />
        <text v-else-if="finished" class="type-caption text-placeholder">
          {{ finishedText }}
        </text>
        <wd-button v-else size="small" variant="text" @click="emit('loadMore')">
          {{ loadMoreText }}
        </wd-button>
      </view>
    </template>
  </view>
</template>
