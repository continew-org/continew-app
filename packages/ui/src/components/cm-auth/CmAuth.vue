<script setup lang="ts">
import { computed } from 'vue'

defineOptions({ name: 'CmAuth' })

const props = withDefaults(defineProps<{
  /** 直接传入权限判定结果（优先级最高） */
  allowed?: boolean
  /** 当前用户拥有的权限码集合（配合 required 使用） */
  permissions?: readonly string[]
  /** 所需权限码（单个或多个） */
  required?: string | readonly string[]
  /** 多权限校验模式：any（满足其一，默认）/ all（全部满足） */
  mode?: 'any' | 'all'
  /** 超级权限通配符 */
  superPermission?: string
}>(), {
  allowed: undefined,
  permissions: () => [],
  required: undefined,
  mode: 'any',
  superPermission: '*:*:*',
})

const visible = computed(() => {
  if (props.allowed !== undefined) {
    return props.allowed
  }
  if (!props.required) {
    return true
  }
  if (props.permissions.includes(props.superPermission)) {
    return true
  }
  const list = typeof props.required === 'string' ? [props.required] : props.required
  if (list.length === 0) {
    return true
  }
  return props.mode === 'all'
    ? list.every(code => props.permissions.includes(code))
    : list.some(code => props.permissions.includes(code))
})
</script>

<template>
  <slot v-if="visible" />
  <slot v-else name="fallback" />
</template>
