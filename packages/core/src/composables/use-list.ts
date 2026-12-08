import type { ComputedRef, Ref } from 'vue'
import { computed, onMounted, ref, watch } from 'vue'

/** 通用分页结果形状（兼容 ContiNew Admin PageResp<T>：{ list, total }） */
export interface PageResult<T> {
  list: T[]
  total: number
}

export type ListFetchResult<T> = T[] | PageResult<T>

export interface UseListOptions<T, Q = Record<string, unknown>> {
  /** 拉取一页数据；page 从 1 开始，返回数组或 { list, total } */
  fetcher: (page: number, size: number, query: Q) => Promise<ListFetchResult<T>>
  /** 每页条数，默认 20 */
  size?: number
  /** 查询条件（可选 ref；传入后会深度 watch，变化时自动 refresh） */
  query?: Ref<Q>
  /** 挂载时自动加载第一页，默认 true */
  immediate?: boolean
}

export interface UseListReturn<T> {
  list: Ref<T[]>
  loading: Ref<boolean>
  refreshing: Ref<boolean>
  finished: Ref<boolean>
  hasMore: ComputedRef<boolean>
  error: Ref<string | null>
  page: Ref<number>
  total: Ref<number>
  loadMore: () => Promise<void>
  refresh: () => Promise<void>
}

function isPageResult<T>(value: ListFetchResult<T>): value is PageResult<T> {
  return !Array.isArray(value) && typeof value === 'object' && value !== null && Array.isArray(value.list)
}

/** 列表三态 + 分页：加载中 / 错误 / 空态 缺一不可（AGENTS.md 红线） */
export function useList<T, Q = Record<string, unknown>>(options: UseListOptions<T, Q>): UseListReturn<T> {
  const { fetcher, size = 20, query, immediate = true } = options

  const list = ref<T[]>([]) as Ref<T[]>
  const loading = ref(false)
  const refreshing = ref(false)
  const finished = ref(false)
  const error = ref<string | null>(null)
  const page = ref(0)
  const total = ref(0)
  const hasMore = computed(() => !finished.value)

  async function loadMore() {
    if (loading.value || finished.value)
      return
    loading.value = true
    error.value = null
    try {
      const next = page.value + 1
      const result = await fetcher(next, size, query?.value as Q)
      const items = isPageResult(result) ? result.list : result
      list.value = next === 1 ? items : [...list.value, ...items]
      page.value = next
      if (isPageResult(result)) {
        total.value = result.total
        finished.value = list.value.length >= result.total || items.length < size
      }
      else {
        total.value = list.value.length
        finished.value = items.length < size
      }
    }
    catch (err) {
      error.value = err instanceof Error ? err.message : '加载失败'
    }
    finally {
      loading.value = false
    }
  }

  async function refresh() {
    refreshing.value = true
    page.value = 0
    finished.value = false
    try {
      await loadMore()
    }
    finally {
      refreshing.value = false
    }
  }

  if (query) {
    watch(query, refresh, { deep: true })
  }

  if (immediate) {
    onMounted(refresh)
  }

  return { list, loading, refreshing, finished, hasMore, error, page, total, loadMore, refresh }
}
