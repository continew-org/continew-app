import type { HeaderContext, RawHttpResponse, ResponseAdapter } from '@continew-app/core'
import type { AdminApiRes } from './types'
import { ApiError } from '@continew-app/core'

/** 密码已过期的稳定业务错误码（与后端 PasswordExpiredException.CODE 一致） */
export const ADMIN_PWD_EXPIRED_CODE = '428'

const HTTP_STATUS_MESSAGES: Record<number, string> = {
  400: '请求参数有误（400）',
  401: '登录状态已失效，请重新登录',
  403: '没有访问权限（403）',
  404: '请求的接口不存在（404）',
  408: '请求超时（408）',
  500: '服务器内部错误（500）',
  502: '网关异常（502）',
  503: '服务暂不可用（503）',
  504: '网关超时（504）',
}

function isAdminEnvelope(data: unknown): data is AdminApiRes<unknown> {
  return (
    typeof data === 'object'
    && data !== null
    && 'success' in data
    && typeof (data as { success?: unknown }).success === 'boolean'
    && 'code' in data
  )
}

/**
 * ContiNew Admin 响应解包适配器：
 * - 解析后端 R<T> `{ code, data, msg, success, timestamp }`
 * - HTTP 200 且 `success === false` 时抛出业务 ApiError（保留后端 code 与 msg）
 * - HTTP 401/4xx/5xx 优先提取后端 R.fail 的 msg，否则使用状态码兜底文案
 */
export const continewResponseAdapter: ResponseAdapter = <T>(res: RawHttpResponse): T => {
  const { statusCode, data } = res

  if (isAdminEnvelope(data)) {
    if (statusCode >= 200 && statusCode < 300 && data.success) {
      return data.data as T
    }
    throw new ApiError({
      code: data.code,
      message: data.msg || HTTP_STATUS_MESSAGES[statusCode] || `请求失败（${statusCode}）`,
      status: statusCode,
      details: data,
    })
  }

  if (statusCode >= 200 && statusCode < 300) {
    return data as T
  }

  throw new ApiError({
    code: statusCode === 401 ? '401' : String(statusCode),
    message: HTTP_STATUS_MESSAGES[statusCode] || `请求失败（${statusCode}）`,
    status: statusCode,
  })
}

/**
 * 判断刷新令牌失败是否为终态失效：
 * - 网络异常、429、5xx 属临时故障，不清理本地会话，保留 refreshToken 供下次重试；
 * - HTTP 401 或 HTTP 200 业务层拒绝（success=false）属确定性失效，需清理会话并重新登录。
 */
export function isTerminalAdminRefreshError(error: unknown): boolean {
  if (!(error instanceof ApiError)) {
    return true
  }
  if (error.isNetworkError) {
    return false
  }
  if (error.status !== undefined) {
    if (error.status === 401)
      return true
    if (error.status === 403 || error.status === 429 || error.status >= 500)
      return false
  }
  // HTTP 200 + success=false 的业务拒绝（如刷新令牌被撤销/客户端配置变更）视为终态失败
  return true
}

/** 判断认证端点本身（避免触发 401 刷新死循环） */
export function isAdminAuthEndpoint(path: string): boolean {
  const clean = path.split('?')[0] ?? path
  return clean.endsWith('/auth/login') || clean.endsWith('/auth/refresh') || clean.endsWith('/auth/logout')
}

/**
 * 判断该请求是否应豁免自动注入 `X-Tenant-Id`（对齐 continew-admin-ui）：
 * - `/auth/refresh`、`/auth/logout` 始终由服务端 Refresh Session 决定租户上下文，禁止带旧 `X-Tenant-Id`；
 * - 非 SOCIAL 类型的 `/auth/login` 由显式 `X-Tenant-Code` 决定租户，同样不注入旧 `X-Tenant-Id`。
 */
export function isTenantIndependentAuthRequest(ctx: Pick<HeaderContext, 'path' | 'body'>): boolean {
  const clean = ctx.path.split('?')[0] ?? ctx.path
  if (clean.endsWith('/auth/refresh') || clean.endsWith('/auth/logout')) {
    return true
  }
  if (!clean.endsWith('/auth/login')) {
    return false
  }
  const body = ctx.body as { authType?: string } | undefined
  return !body || body.authType !== 'SOCIAL'
}
