export const TOKEN_STORAGE_KEY = 'cm_token'
export const REFRESH_TOKEN_STORAGE_KEY = 'cm_refresh_token'
export const USER_INFO_STORAGE_KEY = 'cm_user_info'
export const TENANT_ID_STORAGE_KEY = 'cm_tenant_id'

/** 会话状态机：valid（可用）/ expired（过期，可尝试刷新）/ unavailable（不可用，需重新登录） */
export type SessionStatus = 'valid' | 'expired' | 'unavailable'

export interface SessionUser {
  id: string
  nickname?: string
  avatar?: string
  [key: string]: unknown
}

export interface TokenPair {
  token: string
  refreshToken?: string
  tenantId?: string | number | null
}

/** 认证代次：登录、刷新成功或清空会话时递增，用于防止旧请求 401 误清理新会话 */
let authGeneration = 0

export function getAuthGeneration(): number {
  return authGeneration
}

export function bumpAuthGeneration(): number {
  authGeneration += 1
  return authGeneration
}

export function getToken(): string | undefined {
  return uni.getStorageSync(TOKEN_STORAGE_KEY) || undefined
}

export function getRefreshToken(): string | undefined {
  return uni.getStorageSync(REFRESH_TOKEN_STORAGE_KEY) || undefined
}

export function getTenantId(): string | undefined {
  const value = uni.getStorageSync(TENANT_ID_STORAGE_KEY)
  return value === '' || value === undefined || value === null ? undefined : String(value)
}

export function setTenantId(tenantId?: string | number | null): void {
  if (tenantId === undefined || tenantId === null || tenantId === '') {
    uni.removeStorageSync(TENANT_ID_STORAGE_KEY)
  }
  else {
    uni.setStorageSync(TENANT_ID_STORAGE_KEY, String(tenantId))
  }
}

export function clearTenantId(): void {
  uni.removeStorageSync(TENANT_ID_STORAGE_KEY)
}

export function setTokens({ token, refreshToken, tenantId }: TokenPair): void {
  uni.setStorageSync(TOKEN_STORAGE_KEY, token)
  if (refreshToken !== undefined) {
    uni.setStorageSync(REFRESH_TOKEN_STORAGE_KEY, refreshToken)
  }
  if (tenantId !== undefined) {
    setTenantId(tenantId)
  }
  bumpAuthGeneration()
}

export function clearSession(): void {
  uni.removeStorageSync(TOKEN_STORAGE_KEY)
  uni.removeStorageSync(REFRESH_TOKEN_STORAGE_KEY)
  uni.removeStorageSync(USER_INFO_STORAGE_KEY)
  uni.removeStorageSync(TENANT_ID_STORAGE_KEY)
  bumpAuthGeneration()
}

export function getStoredUser<T extends SessionUser = SessionUser>(): T | undefined {
  const raw = uni.getStorageSync(USER_INFO_STORAGE_KEY)
  return (raw || undefined) as T | undefined
}

export function setStoredUser(user: SessionUser): void {
  uni.setStorageSync(USER_INFO_STORAGE_KEY, user)
}

export type RefreshResult
  = | { status: 'refreshed', pair: TokenPair }
    | { status: 'no_refresh_token' }
    | { status: 'terminal', error: unknown }
    | { status: 'transient', error: unknown }

export interface SingleFlightRefresherOptions {
  /**
   * 判定刷新失败是否为终态失效（例如 401 或业务拒绝）。
   * 返回 true 时清理本地会话；返回 false（如网络断开、5xx）时保留本地会话供下次重试。
   * 默认全部按终态处理。
   */
  isTerminalError?: (error: unknown) => boolean
  /** 读取当前 refreshToken（默认走 session storage） */
  getRefreshToken?: () => string | undefined
  /** 写入轮换后的令牌对（默认走 session storage） */
  onRefreshed?: (pair: TokenPair) => void
  /** 终态失效清理回调（默认调用 clearSession） */
  onTerminalFailure?: (error: unknown) => void
}

/**
 * 单飞令牌刷新器（带终态/临时失败区分）：
 * 并发触发时仅发一次刷新请求，其余调用共享同一 Promise 结果，避免 Refresh Token 被并发轮换失效。
 */
export function createSingleFlightRefresher(
  refresh: (refreshToken: string) => Promise<TokenPair>,
  options: SingleFlightRefresherOptions = {},
) {
  const {
    isTerminalError = () => true,
    getRefreshToken: readRefreshToken = getRefreshToken,
    onRefreshed = setTokens,
    onTerminalFailure = () => clearSession(),
  } = options

  let inflight: Promise<RefreshResult> | null = null

  return function runRefresh(): Promise<RefreshResult> {
    if (inflight) {
      return inflight
    }

    const refreshToken = readRefreshToken()
    if (!refreshToken) {
      return Promise.resolve({ status: 'no_refresh_token' })
    }

    inflight = refresh(refreshToken)
      .then((pair): RefreshResult => {
        onRefreshed(pair)
        return { status: 'refreshed', pair }
      })
      .catch((error): RefreshResult => {
        if (isTerminalError(error)) {
          onTerminalFailure(error)
          return { status: 'terminal', error }
        }
        return { status: 'transient', error }
      })
      .finally(() => {
        inflight = null
      })

    return inflight
  }
}

/**
 * 兼容旧版单飞刷新令牌助手：返回刷新后的访问令牌，失败返回 undefined。
 */
export function createSessionRefresher(
  refresh: (refreshToken: string) => Promise<TokenPair>,
  options: SingleFlightRefresherOptions = {},
) {
  const runRefresh = createSingleFlightRefresher(refresh, options)

  return async function ensureFreshToken(): Promise<string | undefined> {
    const result = await runRefresh()
    if (result.status === 'refreshed') {
      return result.pair.token
    }
    if (result.status === 'no_refresh_token') {
      return getToken()
    }
    return undefined
  }
}
