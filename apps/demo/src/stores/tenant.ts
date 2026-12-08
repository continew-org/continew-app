import { clearTenantId, getTenantId, setTenantId as persistTenantId } from '@continew-app/core'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { admin } from '@/api/admin'

const TENANT_ENABLED_KEY = 'cm_tenant_enabled'

function readStoredTenantEnabled(): boolean {
  return uni.getStorageSync(TENANT_ENABLED_KEY) === true
}

export const useTenantStore = defineStore('tenant', () => {
  const tenantEnabled = ref<boolean>(readStoredTenantEnabled())
  const tenantId = ref<string | undefined>(getTenantId())
  const loaded = ref(false)

  const needInputTenantCode = computed(() => tenantEnabled.value && !tenantId.value)

  function setTenantEnabled(enabled: boolean) {
    tenantEnabled.value = enabled
    uni.setStorageSync(TENANT_ENABLED_KEY, enabled)
  }

  function setTenantId(id?: string | number | null) {
    if (id === undefined || id === null || id === '') {
      tenantId.value = undefined
      clearTenantId()
    }
    else {
      tenantId.value = String(id)
      persistTenantId(id)
    }
  }

  async function initTenantStatus(force = false) {
    if (loaded.value && !force)
      return tenantEnabled.value
    try {
      const enabled = await admin.common.getTenantStatus()
      setTenantEnabled(Boolean(enabled))
      loaded.value = true
      return tenantEnabled.value
    }
    catch {
      return tenantEnabled.value
    }
  }

  return {
    tenantEnabled,
    tenantId,
    loaded,
    needInputTenantCode,
    setTenantEnabled,
    setTenantId,
    initTenantStatus,
  }
})
