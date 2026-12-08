import type { Requestor, TokenPair } from '@continew-app/core'
import type { LoginResp } from './types'
import {
  clearSession,
  createRequestor,
  createSingleFlightRefresher,
  getAuthGeneration,
  getRefreshToken,
  getTenantId,
  getToken,
  setTokens,
} from '@continew-app/core'
import {
  ADMIN_PWD_EXPIRED_CODE,
  continewResponseAdapter,
  isTenantIndependentAuthRequest,
  isTerminalAdminRefreshError,
} from './envelope'

export interface AdminHttpOptions {
  /** 后端基础地址（如 '/api' 或 'https://api.example.com'） */
  baseUrl: string
  /** 读取访问令牌（默认走 @continew-app/core session storage） */
  getAccessToken?: () => string | undefined | Promise<string | undefined>
  /** 读取刷新令牌（默认走 @continew-app/core session storage） */
  getRefreshToken?: () => string | undefined
  /** 写入轮换后的令牌对（默认走 @continew-app/core setTokens） */
  onTokensRefreshed?: (resp: LoginResp) => void
  /** 是否开启多租户（未传时只要 getTenantId 有值即自动携带） */
  getTenantEnabled?: () => boolean
  /** 读取当前租户 ID（默认走 @continew-app/core getTenantId） */
  getTenantId?: () => string | undefined
  /** 令牌刷新后同步租户 ID（默认由 setTokens 同步） */
  onTenantIdChange?: (tenantId: string | number | null | undefined) => void
  /** 业务错误提示回调 */
  onErrorToast?: (message: string) => void
  /** 收到 428 密码过期码时的拦截回调（返回后跳过默认错误 toast） */
  onPasswordExpired?: (message: string) => void
  /**
   * 终态会话失效回调（仅当失败请求的认证代次仍等于当前代次时触发，防止旧请求误踢新登录会话）。
   * 建议在此清理 store 状态并跳登录页。
   */
  onSessionInvalid?: (reason?: string) => void | Promise<void>
  /** 是否将 PATCH 降级为 POST + X-HTTP-Method-Override（默认仅 MP-WEIXIN 开启） */
  patchFallbackToPost?: boolean
}

export interface AdminHttpClient {
  /** 带鉴权、租户头、401 单飞刷新与 428 拦截的业务请求器 */
  http: Requestor
  /** 匿名请求器（用于登录、验证码、刷新令牌等前置接口，仍带 R<T> 解包） */
  plainHttp: Requestor
  /** 手动触发一次单飞令牌刷新 */
  refreshSession: () => Promise<boolean>
}

export function createAdminHttp(options: AdminHttpOptions): AdminHttpClient {
  const {
    baseUrl,
    getAccessToken = getToken,
    getRefreshToken: readRefreshToken = getRefreshToken,
    onTokensRefreshed,
    getTenantEnabled,
    getTenantId: readTenantId = getTenantId,
    onTenantIdChange,
    onErrorToast,
    onPasswordExpired,
    onSessionInvalid,
    patchFallbackToPost,
  } = options

  let lastInvalidHandledGeneration = -1

  const plainHttp = createRequestor({
    baseUrl,
    responseAdapter: continewResponseAdapter,
    onErrorToast,
    patchFallbackToPost,
  })

  const runRefresh = createSingleFlightRefresher(
    async (refreshToken): Promise<TokenPair> => {
      const resp = await plainHttp.post<LoginResp>(
        '/auth/refresh',
        { refreshToken },
        { silent: true, skipAuth: true, skipUnauthorizedHandler: true },
      )
      if (!resp?.accessToken) {
        throw new Error('刷新登录状态失败：未返回有效访问令牌')
      }
      onTokensRefreshed?.(resp)
      onTenantIdChange?.(resp.tenantId)
      return {
        token: resp.accessToken,
        refreshToken: resp.refreshToken ?? refreshToken,
        tenantId: resp.tenantId ?? null,
      }
    },
    {
      getRefreshToken: readRefreshToken,
      isTerminalError: isTerminalAdminRefreshError,
      onRefreshed: (pair) => {
        setTokens(pair)
      },
      // 终态清理统一由 notifySessionInvalidOnce / refreshSession 协调，避免提前递增 authGeneration 导致失效回调被误判为过期代次
      onTerminalFailure: () => {},
    },
  )

  async function notifySessionInvalidOnce(failedGeneration: number, reason?: string) {
    // 若失败请求之后已经完成了新登录或刷新，或该代次已通知过失效，直接忽略
    if (failedGeneration !== getAuthGeneration() || lastInvalidHandledGeneration === failedGeneration) {
      return
    }
    lastInvalidHandledGeneration = failedGeneration
    clearSession()
    onTenantIdChange?.(undefined)
    await onSessionInvalid?.(reason)
  }

  const http = createRequestor({
    baseUrl,
    getToken: getAccessToken,
    getAuthGeneration,
    responseAdapter: continewResponseAdapter,
    onErrorToast,
    patchFallbackToPost,
    getHeaders: (ctx) => {
      if (isTenantIndependentAuthRequest(ctx)) {
        return {}
      }
      const tenantEnabled = getTenantEnabled ? getTenantEnabled() : true
      const tenantId = tenantEnabled ? readTenantId() : undefined
      return tenantId ? { 'X-Tenant-Id': tenantId } : {}
    },
    onBusinessError: (err) => {
      if (err.code === ADMIN_PWD_EXPIRED_CODE && onPasswordExpired) {
        onPasswordExpired(err.toDisplayMessage())
        return true
      }
      return false
    },
    onUnauthorized: async ({ error, authGeneration }) => {
      // 认证代次已推进：说明并发请求里已有其他请求刷新成功，直接用新 token 重试
      if (authGeneration !== getAuthGeneration() && (await getAccessToken())) {
        return true
      }

      const result = await runRefresh()
      if (result.status === 'refreshed') {
        return true
      }
      if (result.status === 'transient') {
        // 网络/5xx 等临时失败：不踢用户，交由调用方感知错误
        return false
      }
      // 无 refreshToken 或终态失败：通知上层登出并跳登录页
      await notifySessionInvalidOnce(authGeneration, error.toDisplayMessage())
      return false
    },
  })

  async function refreshSession(): Promise<boolean> {
    const res = await runRefresh()
    if (res.status === 'terminal') {
      clearSession()
      onTenantIdChange?.(undefined)
    }
    return res.status === 'refreshed'
  }

  return { http, plainHttp, refreshSession }
}
