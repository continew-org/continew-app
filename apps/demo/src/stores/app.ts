import { defineStore } from 'pinia'
import { ref } from 'vue'
import { admin } from '@/api/admin'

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
      const map = new Map(items.map(item => [item.label, item.value]))
      const title = map.get('SITE_TITLE')
      const desc = map.get('SITE_DESCRIPTION')
      const copyright = map.get('SITE_COPYRIGHT')
      if (title)
        siteTitle.value = String(title)
      if (desc)
        siteDescription.value = String(desc)
      if (copyright)
        siteCopyright.value = String(copyright)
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
