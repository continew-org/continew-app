import type { AdminHttpClient } from '../client'
import type {
  AdminPageResp,
  MessageDetailResp,
  MessagePageQuery,
  MessageResp,
  MessageUnreadResp,
  NoticeDetailResp,
  NoticePageQuery,
  NoticeResp,
} from '../types'

export function createUserMessageApi(client: AdminHttpClient) {
  const BASE = '/user/message'

  /** 查询未读消息数 */
  function getUnreadMessageCount() {
    return client.http.get<MessageUnreadResp>(`${BASE}/unread`, undefined, { silent: true })
  }

  /** 分页查询站内消息 */
  function listMessages(query: MessagePageQuery) {
    return client.http.get<AdminPageResp<MessageResp>>(BASE, { ...query }, { silent: true })
  }

  /** 查询站内消息详情 */
  function getMessageDetail(id: string | number) {
    return client.http.get<MessageDetailResp>(`${BASE}/${id}`, undefined, { silent: true })
  }

  /** 批量标记消息已读 */
  function readMessages(ids: Array<string | number>) {
    return client.http.patch<void>(`${BASE}/read`, { ids: ids.map(String) })
  }

  /** 全部标记已读 */
  function readAllMessages() {
    return client.http.patch<void>(`${BASE}/readAll`)
  }

  /** 批量删除消息 */
  function deleteMessages(ids: Array<string | number>) {
    return client.http.del<void>(BASE, { body: { ids: ids.map(String) } })
  }

  /** 查询未读公告数 */
  function getUnreadNoticeCount() {
    return client.http.get<MessageUnreadResp>(`${BASE}/notice/unread`, undefined, { silent: true })
  }

  /** 分页查询用户公告 */
  function listNotices(query: NoticePageQuery) {
    return client.http.get<AdminPageResp<NoticeResp>>(`${BASE}/notice`, { ...query }, { silent: true })
  }

  /** 查询公告详情 */
  function getNoticeDetail(id: string | number) {
    return client.http.get<NoticeDetailResp>(`${BASE}/notice/${id}`, undefined, { silent: true })
  }

  return {
    getUnreadMessageCount,
    listMessages,
    getMessageDetail,
    readMessages,
    readAllMessages,
    deleteMessages,
    getUnreadNoticeCount,
    listNotices,
    getNoticeDetail,
  }
}
