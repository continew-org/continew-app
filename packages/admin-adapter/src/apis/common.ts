import type { UploadProgress } from '@continew-app/core'
import type { AdminHttpClient } from '../client'
import type { AdminDictItem, FileUploadResp } from '../types'

export interface UploadFileOptions {
  /** 服务端目录路径，如 '/' 或 '/avatar' */
  parentPath?: string
  /** 上传进度回调 */
  onProgress?: (progress: UploadProgress) => void
  silent?: boolean
}

export function createCommonApi(client: AdminHttpClient) {
  const BASE = '/system/common'

  /** 查询字典项列表 */
  function listDict(code: string) {
    return client.http.get<AdminDictItem[]>(`${BASE}/dict/${encodeURIComponent(code)}`, undefined, {
      silent: true,
    })
  }

  /** 查询站点配置参数 */
  function listSiteOptions() {
    return client.plainHttp.get<AdminDictItem[]>(`${BASE}/dict/option/site`, undefined, {
      silent: true,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  }

  /** 查询多租户功能是否开启 */
  function getTenantStatus() {
    return client.plainHttp.get<boolean>(`${BASE}/dict/option/tenant`, undefined, {
      silent: true,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  }

  /** 三端通用文件上传（底层走 uni.uploadFile，POST /system/common/file） */
  function uploadFile(filePath: string, options: UploadFileOptions = {}) {
    return client.http.upload<FileUploadResp>(`${BASE}/file`, {
      filePath,
      name: 'file',
      query: options.parentPath ? { parentPath: options.parentPath } : undefined,
      onProgress: options.onProgress,
      silent: options.silent,
    })
  }

  return {
    listDict,
    listSiteOptions,
    getTenantStatus,
    uploadFile,
  }
}
