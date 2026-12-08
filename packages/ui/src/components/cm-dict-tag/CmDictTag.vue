<script setup lang="ts">
import type { TagSize, TagType, TagVariant } from '@wot-ui/x/components/wd-tag/types'
import { computed } from 'vue'

export interface CmDictTagOption {
  label: string
  value: string | number
  extra?: string
}

defineOptions({ name: 'CmDictTag' })

const props = withDefaults(defineProps<{
  /** 字典选项列表 */
  options: readonly CmDictTagOption[]
  /** 当前字典值（字符串/数字宽松匹配） */
  value?: string | number | null
  /** 未命中时的兜底文案 */
  fallback?: string
  /** 标签尺寸 */
  size?: TagSize
  /** 标签变体 */
  variant?: TagVariant
}>(), {
  value: undefined,
  fallback: '-',
  size: 'small',
  variant: 'light',
})

const VALID_TAG_TYPES = new Set<TagType>([
  'default',
  'primary',
  'success',
  'warning',
  'danger',
  'volcano',
  'lightblue',
  'cyan',
  'pink',
  'purple',
])

const matched = computed(() => {
  if (props.value === undefined || props.value === null) {
    return undefined
  }
  const target = String(props.value)
  return props.options.find(item => String(item.value) === target)
})

const tagType = computed<TagType>(() => {
  const extra = matched.value?.extra
  if (extra === 'error') {
    return 'danger'
  }
  if (extra && VALID_TAG_TYPES.has(extra as TagType)) {
    return extra as TagType
  }
  return 'default'
})

const label = computed(() => matched.value?.label ?? props.fallback)
</script>

<template>
  <wd-tag :type="tagType" :size="size" :variant="variant">
    {{ label }}
  </wd-tag>
</template>
