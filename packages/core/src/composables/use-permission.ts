export interface PermissionSource {
  permissions: readonly string[]
  roles: readonly string[]
}

export interface PermissionOptions {
  /** 超级权限通配符，默认 '*:*:*' */
  superPermission?: string
  /** 超级管理员角色码（支持单个或多个，默认兼容 ContiNew Admin v4/v5 的 'super_admin' 与 'role_admin'） */
  superRole?: string | readonly string[]
}

export interface PermissionHelpers {
  hasPerm: (permission: string) => boolean
  hasPermOr: (permissions: readonly string[]) => boolean
  hasPermAnd: (permissions: readonly string[]) => boolean
  hasRole: (role: string) => boolean
  hasRoleOr: (roles: readonly string[]) => boolean
  hasRoleAnd: (roles: readonly string[]) => boolean
}

const DEFAULT_SUPER_ROLES: readonly string[] = ['super_admin', 'role_admin']

export function checkPermission(
  owned: readonly string[],
  required: string,
  superPermission = '*:*:*',
): boolean {
  if (!required)
    return false
  return owned.includes(superPermission) || owned.includes(required)
}

export function checkRole(
  owned: readonly string[],
  required: string,
  superRole: string | readonly string[] = DEFAULT_SUPER_ROLES,
): boolean {
  if (!required)
    return false
  const superList = typeof superRole === 'string' ? [superRole] : superRole
  return superList.some(code => owned.includes(code)) || owned.includes(required)
}

/**
 * 权限判定原语：支持传入响应式 getter（如从 Pinia userStore 读取），
 * 三端统一以纯函数 / `<CmAuth>` 组件方式使用，避免小程序自定义指令不稳定问题。
 */
export function usePermission(
  getSource: () => PermissionSource,
  options: PermissionOptions = {},
): PermissionHelpers {
  const { superPermission = '*:*:*', superRole = DEFAULT_SUPER_ROLES } = options

  const hasPerm = (permission: string) =>
    checkPermission(getSource().permissions, permission, superPermission)

  const hasRole = (role: string) =>
    checkRole(getSource().roles, role, superRole)

  return {
    hasPerm,
    hasPermOr: permissions => permissions.some(hasPerm),
    hasPermAnd: permissions => permissions.length > 0 && permissions.every(hasPerm),
    hasRole,
    hasRoleOr: roles => roles.some(hasRole),
    hasRoleAnd: roles => roles.length > 0 && roles.every(hasRole),
  }
}
