import { toLoginPage } from '../navigation/safe'

export interface RouteGuardOptions {
  /** 是否已认证（如检查本地 token 或 store 登录态） */
  isAuthenticated: () => boolean
  /** 登录页路径，默认 '/pages/login/index' */
  loginUrl?: string
  /** 无需认证即可访问的白名单页面路径 */
  whitelist?: readonly string[]
}

export interface RouteGuard {
  /** 判断目标路径是否在白名单内 */
  isWhitelisted: (path: string) => boolean
  /** 校验当前页访问权限，未登录时跳转登录页并返回 false */
  ensureAuth: (path?: string) => boolean
  /** 带鉴权拦截的页面跳转 */
  navigate: (url: string, mode?: 'navigateTo' | 'redirectTo' | 'switchTab' | 'reLaunch') => boolean
}

function normalizeRoutePath(url: string): string {
  const pathOnly = url.split('?')[0] ?? ''
  return pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`
}

/** 创建轻量级三端路由守卫（避免依赖仅 H5 生效的路由中间件） */
export function createRouteGuard(options: RouteGuardOptions): RouteGuard {
  const {
    isAuthenticated,
    loginUrl = '/pages/login/index',
    whitelist = [],
  } = options

  const normalizedLogin = normalizeRoutePath(loginUrl)
  const normalizedWhitelist = new Set([
    normalizedLogin,
    ...whitelist.map(normalizeRoutePath),
  ])

  function isWhitelisted(path: string): boolean {
    return normalizedWhitelist.has(normalizeRoutePath(path))
  }

  function ensureAuth(path?: string): boolean {
    const target = path ?? (() => {
      const pages = getCurrentPages()
      const current = pages[pages.length - 1]
      return current?.route ? `/${current.route}` : ''
    })()

    if (target && isWhitelisted(target)) {
      return true
    }
    if (isAuthenticated()) {
      return true
    }
    toLoginPage(normalizedLogin)
    return false
  }

  function navigate(
    url: string,
    mode: 'navigateTo' | 'redirectTo' | 'switchTab' | 'reLaunch' = 'navigateTo',
  ): boolean {
    const normalized = normalizeRoutePath(url)
    if (!isWhitelisted(normalized) && !isAuthenticated()) {
      const redirect = `?redirect=${encodeURIComponent(url)}`
      uni.reLaunch({ url: `${normalizedLogin}${redirect}` })
      return false
    }

    if (mode === 'redirectTo') {
      uni.redirectTo({ url })
    }
    else if (mode === 'switchTab') {
      uni.switchTab({ url })
    }
    else if (mode === 'reLaunch') {
      uni.reLaunch({ url })
    }
    else {
      uni.navigateTo({ url })
    }
    return true
  }

  return { isWhitelisted, ensureAuth, navigate }
}
