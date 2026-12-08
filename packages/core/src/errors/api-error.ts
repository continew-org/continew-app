import type { CmApiErrorBody } from '../http/types'

/** 业务错误码约定：服务端返回体 error.code 的已知值，服务端可扩展新码 */
export const API_ERROR_CODES = [
  'invalid_input',
  'unauthorized',
  'not_found',
  'conflict',
  'internal_error',
] as const

export type ApiErrorCode = (typeof API_ERROR_CODES)[number]

const KNOWN_CODES: readonly string[] = API_ERROR_CODES

/** 判断是否为本约定内的已知业务码；后端可能扩展新码，未知码按普通 string 处理 */
export function isKnownApiErrorCode(code: string): code is ApiErrorCode {
  return KNOWN_CODES.includes(code)
}

export interface ApiErrorInit {
  /** 业务错误码：支持字符串或数字（内部归一化为 string） */
  code: string | number
  message: string
  status?: number
  details?: unknown
  /** 是否为底层网络/超时故障（与服务端业务拒绝区分） */
  isNetworkError?: boolean
}

/** 统一 API 错误：页面用 `err instanceof ApiError` 区分业务错误与网络错误 */
export class ApiError extends Error {
  readonly code: string
  readonly status?: number
  readonly details?: unknown
  readonly isNetworkError: boolean

  constructor(init: ApiErrorInit) {
    super(init.message)
    this.name = 'ApiError'
    this.code = String(init.code)
    this.status = init.status
    this.details = init.details
    this.isNetworkError = init.isNetworkError ?? this.code === 'network_error'
  }

  static fromBody(body: CmApiErrorBody, status?: number): ApiError {
    return new ApiError({
      code: body.error.code,
      message: body.error.message,
      status,
      details: body.error.details,
    })
  }

  /** 是否为未认证错误（HTTP 401 或业务码 401/unauthorized） */
  isUnauthorized(): boolean {
    return this.status === 401 || this.code === '401' || this.code === 'unauthorized'
  }

  /** 面向用户的可读文案（业务错误用 message，其余给兜底文案） */
  toDisplayMessage(): string {
    return this.message || '请求失败，请稍后重试'
  }
}
