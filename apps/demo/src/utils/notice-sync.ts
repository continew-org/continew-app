/** 公告管理列表脏标记：表单页新增/编辑保存后置位，列表页 onShow 时消费刷新 */
let noticeListDirty = false

export function markNoticeListDirty() {
  noticeListDirty = true
}

export function consumeNoticeListDirty(): boolean {
  const dirty = noticeListDirty
  noticeListDirty = false
  return dirty
}
