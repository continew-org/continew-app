import type { AccountLoginReq, AdminUserInfo, LoginExtraOptions, LoginResp, PhoneLoginReq, SocialLoginReq } from '@continew-app/admin-adapter'
import {
  clearSession,
  getStoredUser,
  getToken,
  setStoredUser,
  setTokens,
} from '@continew-app/core'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { admin, dictManager } from '@/api/admin'
import { useTenantStore } from './tenant'

export const useUserStore = defineStore('user', () => {
  const token = ref<string | undefined>(getToken())
  const userInfo = ref<AdminUserInfo | undefined>(getStoredUser<AdminUserInfo>())

  const isLoggedIn = computed(() => Boolean(token.value))
  const roles = computed(() => userInfo.value?.roles ?? [])
  const permissions = computed(() => userInfo.value?.permissions ?? [])

  function syncAccessToken(nextToken?: string) {
    token.value = nextToken
  }

  function applyLoginResp(resp: LoginResp) {
    setTokens({
      token: resp.accessToken,
      refreshToken: resp.refreshToken,
      tenantId: resp.tenantId,
    })
    token.value = resp.accessToken
    useTenantStore().setTenantId(resp.tenantId)
  }

  async function fetchUserInfo(): Promise<AdminUserInfo> {
    const info = await admin.auth.getUserInfo()
    userInfo.value = info
    setStoredUser(info)
    return info
  }

  async function ensureUserInfo(): Promise<AdminUserInfo | undefined> {
    if (!token.value)
      return undefined
    if (userInfo.value)
      return userInfo.value
    try {
      return await fetchUserInfo()
    }
    catch {
      return undefined
    }
  }

  async function loginByAccount(
    req: Omit<AccountLoginReq, 'authType' | 'clientId'>,
    extra?: LoginExtraOptions,
  ) {
    const resp = await admin.auth.loginByAccount(req, extra)
    applyLoginResp(resp)
    return fetchUserInfo()
  }

  async function loginByPhone(
    req: Omit<PhoneLoginReq, 'authType' | 'clientId'>,
    extra?: LoginExtraOptions,
  ) {
    const resp = await admin.auth.loginByPhone(req, extra)
    applyLoginResp(resp)
    return fetchUserInfo()
  }

  async function loginBySocial(req: Omit<SocialLoginReq, 'authType' | 'clientId'>) {
    const resp = await admin.auth.loginBySocial(req)
    applyLoginResp(resp)
    return fetchUserInfo()
  }

  function resetLocalState() {
    clearSession()
    token.value = undefined
    userInfo.value = undefined
    useTenantStore().setTenantId(undefined)
    dictManager.clearDict()
  }

  async function logout() {
    try {
      if (token.value) {
        await admin.auth.logout()
      }
    }
    catch {
      // 服务端注销异常时不阻塞本地登出
    }
    finally {
      resetLocalState()
    }
  }

  return {
    token,
    userInfo,
    isLoggedIn,
    roles,
    permissions,
    syncAccessToken,
    fetchUserInfo,
    ensureUserInfo,
    loginByAccount,
    loginByPhone,
    loginBySocial,
    resetLocalState,
    logout,
  }
})
