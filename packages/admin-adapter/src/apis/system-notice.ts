import type { AdminHttpClient } from '../client'
import type {
  AdminPageResp,
  NoticeDetailResp,
  NoticePageQuery,
  NoticeReq,
  NoticeResp,
} from '../types'

export function createSystemNoticeApi(client: AdminHttpClient) {
  const BASE = '/system/notice'

  /** 分页查询系统公告管理列表 */
  function listNotices(query: NoticePageQuery) {
    return client.http.get<AdminPageResp<NoticeResp>>(BASE, { ...query }, { silent: true })
  }

  /** 查询公告管理详情 */
  function getNotice(id: string | number) {
    return client.http.get<NoticeDetailResp>(`${BASE}/${id}`, undefined, { silent: true })
  }

  /** 新增公告 */
  function createNotice(req: NoticeReq) {
    return client.http.post<{ id: string | number }>(BASE, req)
  }

  /** 修改公告 */
  function updateNotice(id: string | number, req: NoticeReq) {
    return client.http.put<void>(`${BASE}/${id}`, req)
  }

  /** 批量删除公告 */
  function deleteNotices(ids: Array<string | number>) {
    return client.http.del<void>(BASE, { body: { ids: ids.map(String) } })
  }

  return {
    listNotices,
    getNotice,
    createNotice,
    updateNotice,
    deleteNotices,
  }
}
