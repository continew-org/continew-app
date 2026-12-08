import { createAdminClient } from '@continew-app/admin-adapter'
import { createDictManager, getTenantId, toLoginPage } from '@continew-app/core'
import { API_BASE_URL, CLIENT_ID, RSA_PUBLIC_KEY } from '@/config'
import { feedback } from './feedback'

export interface AdminSessionHooks {
  getTenantEnabled: () => boolean
  getTenantId: () => string | undefined
  onTenantIdChange: (tenantId: string | number | null | undefined) => void
  onTokensRefreshed: (accessToken: string) => void
  onSessionInvalid: () => void
}

let sessionHooks: AdminSessionHooks | null = null

/** 在应用启动时绑定 Pinia store 钩子，避免 api/admin 与 stores 产生循环依赖 */
export function bindAdminSessionHooks(hooks: AdminSessionHooks): void {
  sessionHooks = hooks
}

let pwdExpiredNavigating = false

function redirectToPwdExpired() {
  if (pwdExpiredNavigating)
    return
  const pages = getCurrentPages()
  const current = pages[pages.length - 1]
  if (current?.route === 'pages/pwd-expired/index')
    return
  pwdExpiredNavigating = true
  uni.reLaunch({
    url: '/pages/pwd-expired/index?force=1',
    complete: () => {
      setTimeout(() => {
        pwdExpiredNavigating = false
      }, 300)
    },
  })
}

/** ContiNew Admin 统一后端客户端实例（对齐 R<T>、BODY 单飞刷新、多租户与 428 改密拦截） */
export const admin = createAdminClient({
  baseUrl: API_BASE_URL,
  clientId: CLIENT_ID,
  rsaPublicKey: RSA_PUBLIC_KEY,
  getTenantEnabled: () => sessionHooks?.getTenantEnabled() ?? false,
  getTenantId: () => sessionHooks?.getTenantId() ?? getTenantId(),
  onTenantIdChange: (tenantId) => {
    sessionHooks?.onTenantIdChange(tenantId)
  },
  onTokensRefreshed: (resp) => {
    sessionHooks?.onTokensRefreshed(resp.accessToken)
  },
  onErrorToast: (message) => {
    feedback.error(message)
  },
  onPasswordExpired: () => {
    redirectToPwdExpired()
  },
  onSessionInvalid: (reason) => {
    sessionHooks?.onSessionInvalid()
    feedback.error(reason || '登录状态已失效，请重新登录')
    toLoginPage('/pages/login/index')
  },
})

/** 全局字典管理器（内存缓存 + 并发请求去重） */
export const dictManager = createDictManager(code => admin.common.listDict(code))
