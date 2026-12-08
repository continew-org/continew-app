import type { ApiError } from '../errors/api-error'

/** 默认服务端错误体形状：未注入 responseAdapter 时兜底解析 */
export interface CmApiErrorBody {
  error: {
    code: string
    message: string
    details?: unknown
  }
}

/** uni.request 支持的 HTTP 方法（小程序平台暂不支持 PATCH，见 request.ts 注释） */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'OPTIONS' | 'HEAD' | 'TRACE' | 'CONNECT'

/** 应用层方法：PATCH 在小程序端由 request.ts 自动降级为 POST + X-HTTP-Method-Override */
export type AppHttpMethod = HttpMethod | 'PATCH'

export type QueryValue = string | number | boolean | undefined | null | ReadonlyArray<string | number>
export type RequestQuery = Record<string, QueryValue>

export interface RawHttpResponse {
  statusCode: number
  data: unknown
  header?: Record<string, unknown>
}

export interface RequestConfig {
  method?: AppHttpMethod
  /** query 参数，自动拼到 URL（支持数组参数展开） */
  query?: RequestQuery
  /** 请求体（JSON） */
  body?: unknown
  /** 额外请求头 */
  header?: Record<string, string>
  /** 本次请求跳过默认错误提示 */
  silent?: boolean
  /** 跳过自动注入 Authorization 令牌头 */
  skipAuth?: boolean
  /** 跳过 401 恢复钩子（刷新令牌 / 退出登录等接口使用） */
  skipUnauthorizedHandler?: boolean
}

export interface UploadProgress {
  progress: number
  totalBytesSent: number
  totalBytesExpectedToSend: number
}

export interface UploadConfig {
  /** 待上传的本地临时文件路径 */
  filePath: string
  /** 表单文件字段名，默认 'file' */
  name?: string
  /** 额外表单字段 */
  formData?: Record<string, string | number | boolean | undefined>
  /** query 参数 */
  query?: RequestQuery
  /** 额外请求头 */
  header?: Record<string, string>
  /** 跳过默认错误提示 */
  silent?: boolean
  /** 跳过自动注入 Authorization 令牌头 */
  skipAuth?: boolean
  /** 跳过 401 恢复钩子 */
  skipUnauthorizedHandler?: boolean
  /** 上传进度回调 */
  onProgress?: (progress: UploadProgress) => void
}

export interface HeaderContext {
  path: string
  method: AppHttpMethod | 'UPLOAD'
  body?: unknown
}

export interface ResponseAdapterContext {
  path: string
  method: AppHttpMethod | 'UPLOAD'
  config: RequestConfig | UploadConfig
}

/**
 * 响应解包适配器：将底层 HTTP 响应转为业务数据 T，或抛出 ApiError。
 * 用于对接不同后端协议（例如 ContiNew Admin 的 R<T> 返回壳）。
 */
export type ResponseAdapter = <T>(res: RawHttpResponse, ctx: ResponseAdapterContext) => T

export interface UnauthorizedContext {
  error: ApiError
  path: string
  authGeneration: number
}

export interface RequestOptions {
  /** 基础地址，如 import.meta.env.VITE_API_BASE_URL */
  baseUrl: string
  /** 获取访问令牌（每次请求调用，支持异步） */
  getToken?: () => string | undefined | Promise<string | undefined>
  /** Authorization 令牌前缀，默认 'Bearer ' */
  tokenPrefix?: string
  /** 动态请求头钩子（如多租户 X-Tenant-Id、语言头等；值为 undefined 时不发送） */
  getHeaders?: (ctx: HeaderContext) => Record<string, string | undefined> | Promise<Record<string, string | undefined>>
  /** 读取当前认证代次，用于避免旧请求的 401 误清理新会话 */
  getAuthGeneration?: () => number
  /** 自定义响应解包适配器（默认：2xx 直接返回 data，非 2xx 解析 CmApiErrorBody） */
  responseAdapter?: ResponseAdapter
  /**
   * 业务错误拦截钩子（如 428 密码过期跳转）：
   * 返回 true 表示已处理，将跳过默认错误 toast。
   */
  onBusinessError?: (error: ApiError, ctx: ResponseAdapterContext) => boolean | void | Promise<boolean | void>
  /** 业务错误是否默认 toast 提示，默认 true */
  toastOnError?: boolean
  /**
   * 是否将 PATCH 降级为 POST + X-HTTP-Method-Override: PATCH。
   * 微信小程序 uni.request 不支持 PATCH，默认仅在 MP-WEIXIN 条件编译下启用；H5 / App 默认直发 PATCH。
   */
  patchFallbackToPost?: boolean
  /** 自定义错误提示（默认使用 uni.showToast） */
  onErrorToast?: (message: string) => void
  /**
   * 401 处理：返回 true 表示已恢复（如单飞刷新令牌成功），原请求自动重试一次；
   * 返回 false/undefined 则按未认证处理（通常会话已失效，需重新登录）。
   */
  onUnauthorized?: (ctx: UnauthorizedContext) => Promise<boolean>
}

export interface Requestor {
  request: <T>(path: string, config?: RequestConfig) => Promise<T>
  get: <T>(path: string, query?: RequestQuery, config?: Omit<RequestConfig, 'method' | 'query'>) => Promise<T>
  post: <T>(path: string, body?: unknown, config?: Omit<RequestConfig, 'method' | 'body'>) => Promise<T>
  put: <T>(path: string, body?: unknown, config?: Omit<RequestConfig, 'method' | 'body'>) => Promise<T>
  patch: <T>(path: string, body?: unknown, config?: Omit<RequestConfig, 'method' | 'body'>) => Promise<T>
  del: <T>(path: string, config?: Omit<RequestConfig, 'method'>) => Promise<T>
  upload: <T>(path: string, config: UploadConfig) => Promise<T>
}
