import type { Ref } from 'vue'
import { onMounted, ref } from 'vue'

/** 字典项结构（兼容后端 LabelValueState / DictItem） */
export interface DictOption<V extends string | number = string | number> {
  label: string
  value: V
  extra?: string
  disabled?: boolean
}

export interface DictManager {
  /** 获取已缓存字典项（未加载时返回空数组） */
  getDict: (code: string) => DictOption[]
  /** 加载单个字典（内置缓存与并发请求去重） */
  loadDict: (code: string, force?: boolean) => Promise<DictOption[]>
  /** 批量加载多个字典 */
  loadDicts: (codes: readonly string[], force?: boolean) => Promise<Record<string, DictOption[]>>
  /** 根据值查找字典项（字符串宽松比对，兼容后端数字/字符串混用） */
  getItem: (code: string, value: string | number | undefined | null) => DictOption | undefined
  /** 根据值查找展示文案 */
  getLabel: (code: string, value: string | number | undefined | null, fallback?: string) => string
  /** 清除指定或全部字典缓存 */
  clearDict: (code?: string) => void
}

/**
 * 创建带内存缓存与并发去重的字典管理器。
 * 同一页面多处请求同一字典 code 时，仅发起一次网络请求。
 */
export function createDictManager(
  fetcher: (code: string) => Promise<DictOption[]>,
): DictManager {
  const cache = new Map<string, DictOption[]>()
  const inflight = new Map<string, Promise<DictOption[]>>()

  function getDict(code: string): DictOption[] {
    return cache.get(code) ?? []
  }

  function loadDict(code: string, force = false): Promise<DictOption[]> {
    if (!code)
      return Promise.resolve([])

    if (!force) {
      const cached = cache.get(code)
      if (cached)
        return Promise.resolve(cached)
      const pending = inflight.get(code)
      if (pending)
        return pending
    }

    const promise = fetcher(code)
      .then((items) => {
        cache.set(code, items)
        return items
      })
      .finally(() => {
        inflight.delete(code)
      })

    inflight.set(code, promise)
    return promise
  }

  async function loadDicts(
    codes: readonly string[],
    force = false,
  ): Promise<Record<string, DictOption[]>> {
    const uniqueCodes = [...new Set(codes.filter(Boolean))]
    const entries = await Promise.all(
      uniqueCodes.map(async code => [code, await loadDict(code, force)] as const),
    )
    return Object.fromEntries(entries)
  }

  function getItem(code: string, value: string | number | undefined | null): DictOption | undefined {
    if (value === undefined || value === null)
      return undefined
    const target = String(value)
    return getDict(code).find(item => String(item.value) === target)
  }

  function getLabel(
    code: string,
    value: string | number | undefined | null,
    fallback = '',
  ): string {
    return getItem(code, value)?.label ?? fallback
  }

  function clearDict(code?: string): void {
    if (code) {
      cache.delete(code)
      inflight.delete(code)
    }
    else {
      cache.clear()
      inflight.clear()
    }
  }

  return { getDict, loadDict, loadDicts, getItem, getLabel, clearDict }
}

export interface UseDictOptions {
  /** 是否在组件挂载时自动拉取，默认 true */
  immediate?: boolean
}

export interface UseDictReturn<K extends string> {
  dicts: Record<K, Ref<DictOption[]>>
  loading: Ref<boolean>
  refresh: (force?: boolean) => Promise<void>
}

/** 在页面中声明式加载一组字典，自动复用管理器缓存与并发去重 */
export function useDict<K extends string>(
  manager: DictManager,
  codes: readonly K[],
  options: UseDictOptions = {},
): UseDictReturn<K> {
  const { immediate = true } = options
  const loading = ref(false)
  const dicts = {} as Record<K, Ref<DictOption[]>>

  for (const code of codes) {
    dicts[code] = ref<DictOption[]>(manager.getDict(code))
  }

  async function refresh(force = false) {
    loading.value = true
    try {
      const result = await manager.loadDicts(codes, force)
      for (const code of codes) {
        dicts[code].value = result[code] ?? []
      }
    }
    finally {
      loading.value = false
    }
  }

  if (immediate) {
    onMounted(() => {
      void refresh(false)
    })
  }

  return { dicts, loading, refresh }
}
