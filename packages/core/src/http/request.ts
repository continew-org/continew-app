import type {
  AppHttpMethod,
  CmApiErrorBody,
  RawHttpResponse,
  RequestConfig,
  RequestOptions,
  Requestor,
  RequestQuery,
  ResponseAdapterContext,
  UploadConfig,
} from './types'
import { ApiError } from '../errors/api-error'

function buildUrl(baseUrl: string, path: string, query?: RequestQuery): string {
  const normalizedBase = baseUrl.replace(/\/$/, '')
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = `${normalizedBase}${normalizedPath}`
  if (!query)
    return url

  const pairs: string[] = []
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null)
      continue
    if (Array.isArray(value)) {
      for (const item of value) {
        pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(item))}`)
      }
    }
    else {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    }
  }
  return pairs.length > 0 ? `${url}?${pairs.join('&')}` : url
}

function isApiErrorBody(data: unknown): data is CmApiErrorBody {
  return (
    typeof data === 'object'
    && data !== null
    && 'error' in data
    && typeof (data as { error?: unknown }).error === 'object'
    && (data as { error?: unknown }).error !== null
  )
}

function defaultResponseAdapter<T>(res: RawHttpResponse): T {
  const { statusCode, data } = res
  if (statusCode >= 200 && statusCode < 300) {
    return data as T
  }
  if (isApiErrorBody(data)) {
    throw ApiError.fromBody(data, statusCode)
  }
  throw new ApiError({
    code: statusCode === 401 ? 'unauthorized' : 'http_error',
    message: `请求失败（${statusCode}）`,
    status: statusCode,
  })
}

function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError)
    return err
  const message = err instanceof Error ? err.message : '请求失败'
  return new ApiError({ code: 'unknown_error', message })
}

function parseUploadData(raw: unknown): unknown {
  if (typeof raw !== 'string')
    return raw
  const trimmed = raw.trim()
  if (!trimmed)
    return raw
  try {
    return JSON.parse(trimmed)
  }
  catch {
    return raw
  }
}

/**
 * 创建统一请求器（三端通用，底层走 uni.request / uni.uploadFile）。
 *
 * 红线（AGENTS.md）：页面与 composable 一律通过它发请求，不裸调 uni.request / uni.uploadFile。
 */
export function createRequestor(options: RequestOptions): Requestor {
  const {
    baseUrl,
    getToken,
    tokenPrefix = 'Bearer ',
    getHeaders,
    getAuthGeneration,
    responseAdapter = defaultResponseAdapter,
    onBusinessError,
    toastOnError = true,
    patchFallbackToPost,
    onErrorToast,
    onUnauthorized,
  } = options

  let shouldFallbackPatch = false
  // #ifdef MP-WEIXIN
  shouldFallbackPatch = true
  // #endif
  const usePatchFallback = patchFallbackToPost ?? shouldFallbackPatch

  const showErrorToast = (message: string) => {
    if (onErrorToast) {
      onErrorToast(message)
    }
    else {
      uni.showToast({ title: message, icon: 'none', duration: 2500 })
    }
  }

  async function buildHeaders(
    path: string,
    method: AppHttpMethod | 'UPLOAD',
    config: RequestConfig | UploadConfig,
    includeJsonContentType: boolean,
  ): Promise<Record<string, string>> {
    const finalHeader: Record<string, string> = {}
    if (includeJsonContentType) {
      finalHeader['Content-Type'] = 'application/json'
    }

    if (getHeaders) {
      const dynamicHeaders = await getHeaders({
        path,
        method,
        body: 'body' in config ? config.body : undefined,
      })
      for (const [k, v] of Object.entries(dynamicHeaders)) {
        if (v !== undefined) {
          finalHeader[k] = v
        }
      }
    }

    if (!config.skipAuth) {
      const token = await getToken?.()
      if (token) {
        finalHeader.Authorization = `${tokenPrefix}${token}`
      }
    }

    if (config.header) {
      Object.assign(finalHeader, config.header)
    }

    return finalHeader
  }

  async function handleError(
    err: ApiError,
    ctx: ResponseAdapterContext,
    canRecoverUnauthorized: boolean,
  ): Promise<never> {
    if (canRecoverUnauthorized && err.isUnauthorized()) {
      throw err
    }

    const handled = await onBusinessError?.(err, ctx)
    if (!handled && !ctx.config.silent && toastOnError && !err.isUnauthorized()) {
      showErrorToast(err.toDisplayMessage())
    }
    throw err
  }

  async function executeRawRequest<T>(path: string, config: RequestConfig): Promise<T> {
    const { method = 'GET', query, body } = config
    const finalHeader = await buildHeaders(path, method, config, true)

    // 仅在启用降级时将 PATCH 转为 POST + X-HTTP-Method-Override（微信小程序默认开启，H5/App 直发 PATCH）
    const isPatchFallback = method === 'PATCH' && usePatchFallback
    const finalMethod = (isPatchFallback ? 'POST' : method) as UniApp.RequestOptions['method']
    if (isPatchFallback) {
      finalHeader['X-HTTP-Method-Override'] = 'PATCH'
    }

    const ctx: ResponseAdapterContext = { path, method, config }

    const rawRes = await new Promise<RawHttpResponse>((resolve, reject) => {
      uni.request({
        url: buildUrl(baseUrl, path, query),
        method: finalMethod,
        data: body as Record<string, unknown> | undefined,
        header: finalHeader,
        success: (res) => {
          resolve({
            statusCode: res.statusCode,
            data: res.data,
            header: res.header as Record<string, unknown> | undefined,
          })
        },
        fail: (err) => {
          reject(new ApiError({
            code: 'network_error',
            message: err.errMsg || '网络异常，请检查网络连接',
            isNetworkError: true,
          }))
        },
      })
    })

    return responseAdapter<T>(rawRes, ctx)
  }

  async function executeRawUpload<T>(path: string, config: UploadConfig): Promise<T> {
    const finalHeader = await buildHeaders(path, 'UPLOAD', config, false)
    const formData: Record<string, string> = {}
    if (config.formData) {
      for (const [k, v] of Object.entries(config.formData)) {
        if (v !== undefined) {
          formData[k] = String(v)
        }
      }
    }

    const ctx: ResponseAdapterContext = { path, method: 'UPLOAD', config }

    const rawRes = await new Promise<RawHttpResponse>((resolve, reject) => {
      const task = uni.uploadFile({
        url: buildUrl(baseUrl, path, config.query),
        filePath: config.filePath,
        name: config.name ?? 'file',
        formData,
        header: finalHeader,
        success: (res) => {
          resolve({
            statusCode: res.statusCode,
            data: parseUploadData(res.data),
          })
        },
        fail: (err) => {
          reject(new ApiError({
            code: 'network_error',
            message: err.errMsg || '文件上传失败，请检查网络连接',
            isNetworkError: true,
          }))
        },
      })

      if (config.onProgress && task && typeof task.onProgressUpdate === 'function') {
        task.onProgressUpdate((progress) => {
          config.onProgress?.({
            progress: progress.progress,
            totalBytesSent: progress.totalBytesSent,
            totalBytesExpectedToSend: progress.totalBytesExpectedToSend,
          })
        })
      }
    })

    return responseAdapter<T>(rawRes, ctx)
  }

  async function retryAfterUnauthorized<T>(
    runner: () => Promise<T>,
    ctx: ResponseAdapterContext,
  ): Promise<T> {
    try {
      return await runner()
    }
    catch (retryErr) {
      return handleError(toApiError(retryErr), ctx, false)
    }
  }

  async function runWithUnauthorizedRetry<T>(
    path: string,
    method: AppHttpMethod | 'UPLOAD',
    config: RequestConfig | UploadConfig,
    runner: () => Promise<T>,
  ): Promise<T> {
    const authGeneration = getAuthGeneration?.() ?? 0
    const ctx: ResponseAdapterContext = { path, method, config }

    try {
      return await runner()
    }
    catch (err) {
      const apiError = toApiError(err)
      const canRecover = Boolean(onUnauthorized && !config.skipUnauthorizedHandler && apiError.isUnauthorized())
      if (!canRecover || !onUnauthorized) {
        return handleError(apiError, ctx, false)
      }

      const recovered = await onUnauthorized({ error: apiError, path, authGeneration })
      if (!recovered) {
        throw apiError
      }
      return retryAfterUnauthorized(runner, ctx)
    }
  }

  function request<T>(path: string, config: RequestConfig = {}): Promise<T> {
    const method = config.method ?? 'GET'
    return runWithUnauthorizedRetry(path, method, config, () => executeRawRequest<T>(path, config))
  }

  function upload<T>(path: string, config: UploadConfig): Promise<T> {
    return runWithUnauthorizedRetry(path, 'UPLOAD', config, () => executeRawUpload<T>(path, config))
  }

  return {
    request,
    get: <T>(path: string, query?: RequestQuery, config: Omit<RequestConfig, 'method' | 'query'> = {}) =>
      request<T>(path, { ...config, method: 'GET', query }),
    post: <T>(path: string, body?: unknown, config: Omit<RequestConfig, 'method' | 'body'> = {}) =>
      request<T>(path, { ...config, method: 'POST', body }),
    put: <T>(path: string, body?: unknown, config: Omit<RequestConfig, 'method' | 'body'> = {}) =>
      request<T>(path, { ...config, method: 'PUT', body }),
    patch: <T>(path: string, body?: unknown, config: Omit<RequestConfig, 'method' | 'body'> = {}) =>
      request<T>(path, { ...config, method: 'PATCH', body }),
    del: <T>(path: string, config: Omit<RequestConfig, 'method'> = {}) =>
      request<T>(path, { ...config, method: 'DELETE' }),
    upload,
  }
}
