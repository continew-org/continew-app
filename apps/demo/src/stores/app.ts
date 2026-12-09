import { defineStore } from 'pinia'
import { ref } from 'vue'
import { admin } from '@/api/admin'

function applySiteOption(
  map: Map<string, unknown>,
  key: string,
  target: { value: string },
): void {
  const raw = map.get(key)
  if (typeof raw === 'string' && raw) {
    target.value = raw
  }
  else if (typeof raw === 'number' && raw !== 0) {
    target.value = String(raw)
  }
}

export const useAppStore = defineStore('app', () => {
  const siteTitle = ref('ContiNew App')
  const siteDescription = ref('面向 ContiNew Admin 的 uni-app x 多端基础架子')
  const siteCopyright = ref('OpenContiNew')
  const loaded = ref(false)

  async function initSiteOptions(force = false) {
    if (loaded.value && !force)
      return
    try {
      const items = await admin.common.listSiteOptions()
      const map = new Map<string, unknown>(items.map(item => [item.label, item.value]))
      applySiteOption(map, 'SITE_TITLE', siteTitle)
      applySiteOption(map, 'SITE_DESCRIPTION', siteDescription)
      applySiteOption(map, 'SITE_COPYRIGHT', siteCopyright)
      loaded.value = true
    }
    catch {
      // 离线或后端未启动时保留默认展示文案
    }
  }

  return {
    siteTitle,
    siteDescription,
    siteCopyright,
    loaded,
    initSiteOptions,
  }
})
