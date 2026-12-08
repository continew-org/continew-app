import {
  clearSession,
  getRefreshToken,
  getTenantId,
  getToken,
  setTokens,
} from '@continew-app/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ADMIN_PWD_EXPIRED_CODE,
  createAdminClient,
  isTenantIndependentAuthRequest,
  isTerminalAdminRefreshError,
} from '../src/index'

const DEV_PUBLIC_KEY
  = 'MFwwDQYJKoZIhvcNAQEBBQADSwAwSAJBAM51dgYtMyF+tTQt80sfFOpSV27a7t9uaUVeFrdGiVxscuizE7H8SMntYqfn9lp8a5GH5P1/GGehVjUD2gF/4kcCAwEAAQ=='

interface MockReqArgs {
  url: string
  method?: string
  data?: unknown
  header?: Record<string, string>
  success?: (res: { statusCode: number, data: unknown }) => void
  fail?: (err: { errMsg: string }) => void
}

describe('@continew-app/admin-adapter', () => {
  let store: Map<string, unknown>
  let requestMock: ReturnType<typeof vi.fn<(args: MockReqArgs) => void>>
  let toastMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    store = new Map()
    requestMock = vi.fn()
    toastMock = vi.fn()
    vi.stubGlobal('uni', {
      getStorageSync: (key: string) => store.get(key) ?? '',
      setStorageSync: (key: string, val: unknown) => store.set(key, val),
      removeStorageSync: (key: string) => store.delete(key),
      request: requestMock,
      showToast: toastMock,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('登录自动注入 clientId、authType、RSA 密文与 X-Tenant-Code，且不带旧 X-Tenant-Id', async () => {
    setTokens({ token: 'stale', tenantId: '999' })

    requestMock.mockImplementationOnce((args) => {
      args.success?.({
        statusCode: 200,
        data: {
          code: '0',
          success: true,
          msg: '操作成功',
          timestamp: Date.now(),
          data: {
            accessToken: 'acc-1',
            tokenType: 'Bearer',
            expiresIn: 900,
            refreshExpiresIn: 86400,
            refreshToken: 'ref-1',
            tenantId: '100',
          },
        },
      })
    })

    const admin = createAdminClient({
      baseUrl: '/api',
      clientId: 'client-mobile',
      rsaPublicKey: DEV_PUBLIC_KEY,
    })

    const res = await admin.auth.loginByAccount(
      { username: 'admin', password: 'plain-password', captcha: '1234', uuid: 'u-1' },
      { tenantCode: 'tenant-a' },
    )

    expect(res.accessToken).toBe('acc-1')
    expect(res.refreshToken).toBe('ref-1')
    const call = requestMock.mock.calls[0]![0]
    expect(call.url).toBe('/api/auth/login')
    expect(call.header?.['X-Tenant-Code']).toBe('tenant-a')
    expect(call.header?.['X-Tenant-Id']).toBeUndefined()
    expect(call.header?.Authorization).toBeUndefined()
    const body = call.data as Record<string, unknown>
    expect(body.clientId).toBe('client-mobile')
    expect(body.authType).toBe('ACCOUNT')
    expect(body.password).not.toBe('plain-password')
  })

  it('业务请求自动注入 X-Tenant-Id，但 /auth/refresh 与 /auth/logout 豁免租户头', async () => {
    expect(isTenantIndependentAuthRequest({ path: '/auth/refresh' })).toBe(true)
    expect(isTenantIndependentAuthRequest({ path: '/auth/logout' })).toBe(true)
    expect(isTenantIndependentAuthRequest({ path: '/auth/login', body: { authType: 'ACCOUNT' } })).toBe(true)
    expect(isTenantIndependentAuthRequest({ path: '/auth/login', body: { authType: 'SOCIAL' } })).toBe(false)
    expect(isTenantIndependentAuthRequest({ path: '/user/message' })).toBe(false)

    setTokens({ token: 'tok-1', refreshToken: 'rt-1', tenantId: '42' })
    requestMock.mockImplementation((args) => {
      args.success?.({
        statusCode: 200,
        data: { code: '0', success: true, msg: 'ok', timestamp: 1, data: { list: [], total: 0 } },
      })
    })

    const admin = createAdminClient({
      baseUrl: '/api',
      clientId: 'c1',
      rsaPublicKey: DEV_PUBLIC_KEY,
      getTenantEnabled: () => true,
    })

    await admin.userMessage.listMessages({ page: 1, size: 10 })
    expect(requestMock.mock.calls[0]![0].header?.['X-Tenant-Id']).toBe('42')

    await admin.auth.logout()
    expect(requestMock.mock.calls[1]![0].header?.['X-Tenant-Id']).toBeUndefined()
    expect(requestMock.mock.calls[1]![0].data).toEqual({ refreshToken: 'rt-1' })
  })

  it('拦截 428 密码过期业务码并跳过默认错误提示', async () => {
    const onPasswordExpired = vi.fn()
    const onErrorToast = vi.fn()

    requestMock.mockImplementationOnce((args) => {
      args.success?.({
        statusCode: 200,
        data: { code: ADMIN_PWD_EXPIRED_CODE, success: false, msg: '密码已过期', timestamp: 1, data: null },
      })
    })

    const admin = createAdminClient({
      baseUrl: '/api',
      clientId: 'c1',
      rsaPublicKey: DEV_PUBLIC_KEY,
      onPasswordExpired,
      onErrorToast,
    })

    await expect(admin.auth.getUserInfo()).rejects.toMatchObject({ code: '428' })
    expect(onPasswordExpired).toHaveBeenCalledWith('密码已过期')
    expect(onErrorToast).not.toHaveBeenCalled()
  })

  it('并发 401 只发一次 BODY 模式 /auth/refresh，轮换令牌与租户后重试所有请求', async () => {
    setTokens({ token: 'old-tok', refreshToken: 'rt-1', tenantId: '10' })
    let refreshCount = 0

    requestMock.mockImplementation((args) => {
      if (args.url.endsWith('/auth/refresh')) {
        refreshCount += 1
        expect(args.data).toEqual({ refreshToken: 'rt-1' })
        args.success?.({
          statusCode: 200,
          data: {
            code: '0',
            success: true,
            msg: 'ok',
            timestamp: 1,
            data: {
              accessToken: 'new-tok',
              tokenType: 'Bearer',
              expiresIn: 900,
              refreshExpiresIn: 86400,
              refreshToken: 'rt-2',
              tenantId: '20',
            },
          },
        })
        return
      }

      if (args.header?.Authorization === 'Bearer old-tok') {
        args.success?.({
          statusCode: 401,
          data: { code: '401', success: false, msg: 'token expired', timestamp: 1, data: null },
        })
        return
      }

      args.success?.({
        statusCode: 200,
        data: {
          code: '0',
          success: true,
          msg: 'ok',
          timestamp: 1,
          data: { ok: args.url, tenant: args.header?.['X-Tenant-Id'] },
        },
      })
    })

    const onSessionInvalid = vi.fn()
    const admin = createAdminClient({
      baseUrl: '/api',
      clientId: 'c1',
      rsaPublicKey: DEV_PUBLIC_KEY,
      onSessionInvalid,
    })

    const [r1, r2] = await Promise.all([
      admin.http.get<{ ok: string, tenant: string }>('/a'),
      admin.http.get<{ ok: string, tenant: string }>('/b'),
    ])

    expect(refreshCount).toBe(1)
    expect(r1).toEqual({ ok: '/api/a', tenant: '20' })
    expect(r2).toEqual({ ok: '/api/b', tenant: '20' })
    expect(getToken()).toBe('new-tok')
    expect(getRefreshToken()).toBe('rt-2')
    expect(getTenantId()).toBe('20')
    expect(onSessionInvalid).not.toHaveBeenCalled()
  })

  it('刷新遇到 503 临时故障保留本地会话，遇到 401 终态失效清理会话并仅通知一次', async () => {
    setTokens({ token: 'tok-1', refreshToken: 'rt-1' })
    const onSessionInvalid = vi.fn()

    requestMock.mockImplementation((args) => {
      if (args.url.endsWith('/auth/refresh')) {
        args.success?.({ statusCode: 503, data: { code: '503', success: false, msg: 'busy', timestamp: 1, data: null } })
        return
      }
      args.success?.({ statusCode: 401, data: { code: '401', success: false, msg: 'expired', timestamp: 1, data: null } })
    })

    const admin = createAdminClient({
      baseUrl: '/api',
      clientId: 'c1',
      rsaPublicKey: DEV_PUBLIC_KEY,
      onSessionInvalid,
    })

    await expect(admin.http.get('/protected')).rejects.toMatchObject({ status: 401 })
    // 503 属临时故障：不清理本地会话，不触发重新登录
    expect(getRefreshToken()).toBe('rt-1')
    expect(onSessionInvalid).not.toHaveBeenCalled()

    // 切换为 401 终态刷新失败
    requestMock.mockImplementation((args) => {
      args.success?.({ statusCode: 401, data: { code: '401', success: false, msg: '会话已过期', timestamp: 1, data: null } })
    })

    await expect(admin.http.get('/protected')).rejects.toMatchObject({ status: 401 })
    expect(getToken()).toBeUndefined()
    expect(getRefreshToken()).toBeUndefined()
    expect(onSessionInvalid).toHaveBeenCalledTimes(1)
    expect(onSessionInvalid).toHaveBeenCalledWith('会话已过期')

    clearSession()
  })

  it('isTerminalAdminRefreshError 正确区分终态与临时错误', async () => {
    const { ApiError } = await import('@continew-app/core')
    expect(isTerminalAdminRefreshError(new ApiError({ code: 'network_error', message: 'offline', isNetworkError: true }))).toBe(false)
    expect(isTerminalAdminRefreshError(new ApiError({ code: '503', message: 'unavailable', status: 503 }))).toBe(false)
    expect(isTerminalAdminRefreshError(new ApiError({ code: '429', message: 'rate limit', status: 429 }))).toBe(false)
    expect(isTerminalAdminRefreshError(new ApiError({ code: '401', message: 'invalid', status: 401 }))).toBe(true)
    expect(isTerminalAdminRefreshError(new ApiError({ code: '400', message: 'revoked', status: 200 }))).toBe(true)
  })

  it('社交登录保留 X-Tenant-Id，公告 CRUD 对接 /system/notice', async () => {
    setTokens({ token: 'tok-1', tenantId: '77' })
    requestMock.mockImplementation((args) => {
      args.success?.({
        statusCode: 200,
        data: { code: '0', success: true, msg: 'ok', timestamp: 1, data: { id: '101' } },
      })
    })

    const admin = createAdminClient({
      baseUrl: '/api',
      clientId: 'client-mobile',
      rsaPublicKey: DEV_PUBLIC_KEY,
      getTenantEnabled: () => true,
    })

    await admin.auth.loginBySocial({ source: 'wechat_mini', code: 'wx-code' })
    expect(requestMock.mock.calls[0]![0].header?.['X-Tenant-Id']).toBe('77')
    expect(requestMock.mock.calls[0]![0].data).toEqual({
      clientId: 'client-mobile',
      authType: 'SOCIAL',
      source: 'wechat_mini',
      code: 'wx-code',
    })

    await admin.notice.createNotice({
      title: '测试公告',
      content: '正文',
      type: '1',
      noticeScope: 1,
      isTiming: false,
      status: 3,
    })
    expect(requestMock.mock.calls[1]![0].url).toBe('/api/system/notice')
    expect(requestMock.mock.calls[1]![0].method).toBe('POST')

    await admin.notice.deleteNotices(['101'])
    expect(requestMock.mock.calls[2]![0].method).toBe('DELETE')
    expect(requestMock.mock.calls[2]![0].data).toEqual({ ids: ['101'] })
  })
})
