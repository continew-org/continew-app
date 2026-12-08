import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearSession,
  createSingleFlightRefresher,
  getAuthGeneration,
  getRefreshToken,
  getTenantId,
  getToken,
  setTokens,
} from '../src/auth/session'
import { createDictManager } from '../src/composables/use-dict'
import { useList } from '../src/composables/use-list'
import { usePermission } from '../src/composables/use-permission'

describe('session & createSingleFlightRefresher', () => {
  let store: Map<string, unknown>

  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('uni', {
      getStorageSync: (key: string) => store.get(key) ?? '',
      setStorageSync: (key: string, val: unknown) => store.set(key, val),
      removeStorageSync: (key: string) => store.delete(key),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('并发刷新只触发一次请求，并同步更新令牌、租户 ID 与认证代次', async () => {
    setTokens({ token: 'old', refreshToken: 'rt-1', tenantId: '10' })
    const genBefore = getAuthGeneration()

    const refreshFn = vi.fn(async (rt: string) => {
      expect(rt).toBe('rt-1')
      await new Promise(resolve => setTimeout(resolve, 10))
      return { token: 'new', refreshToken: 'rt-2', tenantId: '20' }
    })

    const runRefresh = createSingleFlightRefresher(refreshFn)
    const [r1, r2, r3] = await Promise.all([runRefresh(), runRefresh(), runRefresh()])

    expect(refreshFn).toHaveBeenCalledTimes(1)
    expect(r1.status).toBe('refreshed')
    expect(r2.status).toBe('refreshed')
    expect(r3.status).toBe('refreshed')
    expect(getToken()).toBe('new')
    expect(getRefreshToken()).toBe('rt-2')
    expect(getTenantId()).toBe('20')
    expect(getAuthGeneration()).toBe(genBefore + 1)
  })

  it('区分终态失败与临时故障：临时故障不清理本地会话', async () => {
    setTokens({ token: 'tok', refreshToken: 'rt-1' })

    const transientRefresher = createSingleFlightRefresher(
      async () => {
        throw new Error('network down')
      },
      { isTerminalError: () => false },
    )
    const transientRes = await transientRefresher()
    expect(transientRes.status).toBe('transient')
    expect(getToken()).toBe('tok')
    expect(getRefreshToken()).toBe('rt-1')

    const terminalRefresher = createSingleFlightRefresher(
      async () => {
        throw new Error('401 invalid')
      },
      { isTerminalError: () => true },
    )
    const terminalRes = await terminalRefresher()
    expect(terminalRes.status).toBe('terminal')
    expect(getToken()).toBeUndefined()
    expect(getRefreshToken()).toBeUndefined()

    clearSession()
  })
})

describe('useList', () => {
  it('兼容 PageResult { list, total } 分页返回并准确维护 total / hasMore', async () => {
    const fetcher = vi.fn(async (page: number) => {
      if (page === 1)
        return { list: [{ id: 1 }, { id: 2 }], total: 3 }
      return { list: [{ id: 3 }], total: 3 }
    })

    const state = useList({ fetcher, size: 2, immediate: false })
    await state.refresh()
    expect(state.list.value).toEqual([{ id: 1 }, { id: 2 }])
    expect(state.total.value).toBe(3)
    expect(state.hasMore.value).toBe(true)

    await state.loadMore()
    expect(state.list.value).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }])
    expect(state.finished.value).toBe(true)
    expect(state.hasMore.value).toBe(false)
  })
})

describe('usePermission', () => {
  it('支持普通权限/角色与超级权限通配符', () => {
    let permissions = ['system:user:list', 'system:user:create']
    let roles = ['editor']
    const perm = usePermission(() => ({ permissions, roles }))

    expect(perm.hasPerm('system:user:list')).toBe(true)
    expect(perm.hasPerm('system:user:delete')).toBe(false)
    expect(perm.hasPermOr(['system:user:delete', 'system:user:create'])).toBe(true)
    expect(perm.hasPermAnd(['system:user:list', 'system:user:delete'])).toBe(false)
    expect(perm.hasRole('editor')).toBe(true)
    expect(perm.hasRole('role_admin')).toBe(false)

    permissions = ['*:*:*']
    roles = ['super_admin']
    expect(perm.hasPerm('any:perm:here')).toBe(true)
    expect(perm.hasRole('any_role')).toBe(true)

    roles = ['role_admin']
    expect(perm.hasRole('any_role')).toBe(true)
  })
})

describe('createDictManager', () => {
  it('并发拉取同一字典只发一次请求，并支持宽松值比对', async () => {
    const fetcher = vi.fn(async (code: string) => {
      await new Promise(resolve => setTimeout(resolve, 10))
      return [
        { label: '男', value: 1, extra: 'primary' },
        { label: '女', value: 2, extra: 'danger' },
      ].map(item => ({ ...item, label: `${code}:${item.label}` }))
    })

    const dict = createDictManager(fetcher)
    const [a, b] = await Promise.all([dict.loadDict('gender'), dict.loadDict('gender')])
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(a).toEqual(b)
    expect(dict.getLabel('gender', '1')).toBe('gender:男')
    expect(dict.getItem('gender', 2)?.extra).toBe('danger')

    await dict.loadDict('gender')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})
