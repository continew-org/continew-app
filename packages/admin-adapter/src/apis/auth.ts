import type { AdminHttpClient } from '../client'
import type {
  AccountLoginReq,
  AdminUserInfo,
  EmailLoginReq,
  LoginResp,
  PhoneLoginReq,
  SocialAuthAuthorizeResp,
  SocialLoginReq,
} from '../types'
import { encryptByRsa, getRefreshToken } from '@continew-app/core'

export interface AuthApiOptions {
  /** 移动端客户端 ID（对应后端 sys_client.client_id） */
  clientId: string
  /** RSA 公钥，用于加密登录密码 */
  rsaPublicKey: string
  /** 读取当前 refreshToken，登出时用于撤销服务端刷新会话 */
  getRefreshToken?: () => string | undefined
}

export interface LoginExtraOptions {
  /** 多租户开启且未绑定域名时显式传入租户编码 */
  tenantCode?: string
  /** 是否跳过默认 toast（登录页通常自行展示表单错误，默认 true） */
  silent?: boolean
}

function buildTenantHeader(tenantCode?: string): Record<string, string> | undefined {
  const trimmed = tenantCode?.trim()
  return trimmed ? { 'X-Tenant-Code': trimmed } : undefined
}

export function createAuthApi(client: AdminHttpClient, options: AuthApiOptions) {
  const { clientId, rsaPublicKey, getRefreshToken: readRefreshToken = getRefreshToken } = options

  /** 账号密码登录（自动使用 RSA 公钥加密密码并附带 clientId 与 authType） */
  function loginByAccount(
    req: Omit<AccountLoginReq, 'authType' | 'clientId'> & { clientId?: string },
    extra: LoginExtraOptions = {},
  ) {
    const payload: AccountLoginReq = {
      ...req,
      clientId: req.clientId ?? clientId,
      authType: 'ACCOUNT',
      password: encryptByRsa(req.password, rsaPublicKey),
    }
    return client.plainHttp.post<LoginResp>('/auth/login', payload, {
      header: buildTenantHeader(extra.tenantCode),
      silent: extra.silent ?? true,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  }

  /** 手机号验证码登录 */
  function loginByPhone(
    req: Omit<PhoneLoginReq, 'authType' | 'clientId'> & { clientId?: string },
    extra: LoginExtraOptions = {},
  ) {
    const payload: PhoneLoginReq = {
      ...req,
      clientId: req.clientId ?? clientId,
      authType: 'PHONE',
    }
    return client.plainHttp.post<LoginResp>('/auth/login', payload, {
      header: buildTenantHeader(extra.tenantCode),
      silent: extra.silent ?? true,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  }

  /** 邮箱验证码登录 */
  function loginByEmail(
    req: Omit<EmailLoginReq, 'authType' | 'clientId'> & { clientId?: string },
    extra: LoginExtraOptions = {},
  ) {
    const payload: EmailLoginReq = {
      ...req,
      clientId: req.clientId ?? clientId,
      authType: 'EMAIL',
    }
    return client.plainHttp.post<LoginResp>('/auth/login', payload, {
      header: buildTenantHeader(extra.tenantCode),
      silent: extra.silent ?? true,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  }

  /** 第三方 / 小程序社交登录（保留当前选中的 X-Tenant-Id 上下文） */
  function loginBySocial(
    req: Omit<SocialLoginReq, 'authType' | 'clientId'> & { clientId?: string },
    extra: Pick<LoginExtraOptions, 'silent'> = {},
  ) {
    const payload: SocialLoginReq = {
      ...req,
      clientId: req.clientId ?? clientId,
      authType: 'SOCIAL',
    }
    return client.http.post<LoginResp>('/auth/login', payload, {
      silent: extra.silent ?? true,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  }

  /** 获取第三方登录授权地址 */
  function getSocialAuthUrl(source: string) {
    return client.plainHttp.get<SocialAuthAuthorizeResp>(`/auth/${encodeURIComponent(source)}`, undefined, {
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  }

  /** BODY 模式刷新令牌 */
  function refresh(refreshToken?: string) {
    const token = refreshToken ?? readRefreshToken()
    return client.plainHttp.post<LoginResp>(
      '/auth/refresh',
      token ? { refreshToken: token } : undefined,
      { silent: true, skipAuth: true, skipUnauthorizedHandler: true },
    )
  }

  /** 注销服务端当前会话（携带 accessToken 头与 BODY 模式 refreshToken） */
  function logout(refreshToken?: string) {
    const token = refreshToken ?? readRefreshToken()
    return client.http.post<unknown>(
      '/auth/logout',
      token ? { refreshToken: token } : undefined,
      { silent: true, skipUnauthorizedHandler: true },
    )
  }

  /** 获取当前登录用户信息（含角色与权限集合） */
  function getUserInfo() {
    return client.http.get<AdminUserInfo>('/auth/user/info')
  }

  return {
    loginByAccount,
    loginByPhone,
    loginByEmail,
    loginBySocial,
    getSocialAuthUrl,
    refresh,
    logout,
    getUserInfo,
  }
}
