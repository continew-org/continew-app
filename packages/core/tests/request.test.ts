import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../src/errors/api-error'
import { createRequestor } from '../src/http/request'

interface MockRequestArgs {
  url: string
  method?: string
  data?: unknown
  header?: Record<string, string>
  success?: (res: { statusCode: number, data: unknown, header?: Record<string, unknown> }) => void
  fail?: (err: { errMsg: string }) => void
}

interface MockUploadArgs {
  url: string
  filePath: string
  name: string
  formData?: Record<string, string>
  header?: Record<string, string>
  success?: (res: { statusCode: number, data: string }) => void
  fail?: (err: { errMsg: string }) => void
}

describe('createRequestor', () => {
  let requestMock: ReturnType<typeof vi.fn<(args: MockRequestArgs) => void>>
  let uploadMock: ReturnType<typeof vi.fn<(args: MockUploadArgs) => unknown>>
  let toastMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    requestMock = vi.fn()
    uploadMock = vi.fn()
    toastMock = vi.fn()
    vi.stubGlobal('uni', {
      request: requestMock,
      uploadFile: uploadMock,
      showToast: toastMock,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('支持数组 query 序列化、动态请求头、DELETE body 与 PATCH 降级', async () => {
    requestMock.mockImplementation((args) => {
      args.success?.({ statusCode: 200, data: { ok: true } })
    })

    const http = createRequestor({
      baseUrl: 'https://api.example.com/',
      getToken: () => 'tok-1',
      patchFallbackToPost: true,
      getHeaders: ({ path }) => ({
        'X-Tenant-Id': path === '/auth/refresh' ? undefined : '1001',
      }),
    })

    await http.get('/items', { page: 1, sort: ['createTime,desc', 'id,asc'], empty: undefined })
    expect(requestMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        url: 'https://api.example.com/items?page=1&sort=createTime%2Cdesc&sort=id%2Casc',
        method: 'GET',
        header: expect.objectContaining({
          'Authorization': 'Bearer tok-1',
          'X-Tenant-Id': '1001',
        }),
      }),
    )

    await http.patch('/user/profile', { nickname: 'Neo' })
    expect(requestMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        method: 'POST',
        header: expect.objectContaining({
          'X-HTTP-Method-Override': 'PATCH',
        }),
      }),
    )

    await http.del('/user/message', { body: { ids: ['1', '2'] } })
    expect(requestMock).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        method: 'DELETE',
        data: { ids: ['1', '2'] },
      }),
    )
  })

  it('支持自定义 responseAdapter 解包与 onBusinessError 拦截 toast', async () => {
    requestMock.mockImplementationOnce((args) => {
      args.success?.({
        statusCode: 200,
        data: { code: '0', success: true, data: { name: 'admin' }, msg: 'ok' },
      })
    }).mockImplementationOnce((args) => {
      args.success?.({
        statusCode: 200,
        data: { code: '428', success: false, data: null, msg: '密码已过期' },
      })
    })

    const onBusinessError = vi.fn((err: ApiError) => err.code === '428')
    const onErrorToast = vi.fn()

    const http = createRequestor({
      baseUrl: '/api',
      onErrorToast,
      onBusinessError,
      responseAdapter: <T>(res: { statusCode: number, data: unknown }) => {
        const body = res.data as { code: string, success: boolean, data: T, msg: string }
        if (!body.success) {
          throw new ApiError({ code: body.code, message: body.msg, status: res.statusCode })
        }
        return body.data
      },
    })

    const user = await http.get<{ name: string }>('/user/info')
    expect(user).toEqual({ name: 'admin' })

    await expect(http.get('/user/info')).rejects.toMatchObject({ code: '428', message: '密码已过期' })
    expect(onBusinessError).toHaveBeenCalledTimes(1)
    expect(onErrorToast).not.toHaveBeenCalled()
  })

  it('401 恢复成功后自动重试一次，传递 authGeneration，且不无限循环', async () => {
    let token = 'old-tok'
    let generation = 3
    let calls = 0
    requestMock.mockImplementation((args) => {
      calls += 1
      if (calls === 1) {
        args.success?.({ statusCode: 401, data: { error: { code: 'unauthorized', message: 'expired' } } })
      }
      else {
        args.success?.({ statusCode: 200, data: { tokenSeen: args.header?.Authorization } })
      }
    })

    const onUnauthorized = vi.fn(async ({ authGeneration }) => {
      expect(authGeneration).toBe(3)
      token = 'new-tok'
      generation = 4
      return true
    })

    const http = createRequestor({
      baseUrl: '/api',
      getToken: () => token,
      getAuthGeneration: () => generation,
      onUnauthorized,
    })

    const result = await http.get<{ tokenSeen: string }>('/protected')
    expect(result).toEqual({ tokenSeen: 'Bearer new-tok' })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(calls).toBe(2)
  })

  it('upload 封装支持 JSON 解包、进度回调与 401 刷新重试', async () => {
    let token = 'expired'
    let attempts = 0
    const onProgress = vi.fn()

    uploadMock.mockImplementation((args) => {
      attempts += 1
      const progressHandlers: Array<(p: { progress: number, totalBytesSent: number, totalBytesExpectedToSend: number }) => void> = []
      const task = {
        onProgressUpdate: (cb: (p: { progress: number, totalBytesSent: number, totalBytesExpectedToSend: number }) => void) => {
          progressHandlers.push(cb)
        },
      }
      queueMicrotask(() => {
        for (const cb of progressHandlers) {
          cb({ progress: 100, totalBytesSent: 1024, totalBytesExpectedToSend: 1024 })
        }
        if (attempts === 1) {
          args.success?.({ statusCode: 401, data: JSON.stringify({ error: { code: 'unauthorized', message: 'expired' } }) })
        }
        else {
          args.success?.({ statusCode: 200, data: JSON.stringify({ url: 'https://cdn.example.com/a.png' }) })
        }
      })
      return task
    })

    const http = createRequestor({
      baseUrl: '/api',
      getToken: () => token,
      onUnauthorized: async () => {
        token = 'fresh'
        return true
      },
    })

    const uploaded = await http.upload<{ url: string }>('/system/common/file', {
      filePath: '/tmp/avatar.png',
      onProgress,
    })

    expect(uploaded).toEqual({ url: 'https://cdn.example.com/a.png' })
    expect(attempts).toBe(2)
    expect(onProgress).toHaveBeenCalledWith({ progress: 100, totalBytesSent: 1024, totalBytesExpectedToSend: 1024 })
  })
})
