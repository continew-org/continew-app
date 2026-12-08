import { createRouteGuard, getToken, usePermission } from '@continew-app/core'
import { useUserStore } from '@/stores/user'

/** 应用级权限校验助手（与 Pinia userStore 响应式同步） */
export const appPermission = usePermission(() => {
  const userStore = useUserStore()
  return {
    permissions: userStore.permissions,
    roles: userStore.roles,
  }
})

/** 应用级三端路由守卫：保护业务页面，未登录统一带回跳地址进入登录页 */
export const routeGuard = createRouteGuard({
  isAuthenticated: () => Boolean(getToken()),
  loginUrl: '/pages/login/index',
  whitelist: [
    '/pages/login/index',
    '/pages/components/index',
  ],
})
