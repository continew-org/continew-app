import type { DictOption, PageResult, SessionUser } from '@continew-app/core'

/** ContiNew Admin 后端统一响应壳 R<T> */
export interface AdminApiRes<T> {
  code: string | number
  data: T
  msg: string
  success: boolean
  timestamp: string | number
}

/** ContiNew Admin 分页查询参数 */
export interface AdminPageQuery {
  page: number
  size: number
  sort?: string[]
}

/** ContiNew Admin 分页响应（与 core PageResult<T> 同构） */
export type AdminPageResp<T> = PageResult<T>

/** 认证类型 */
export type AuthType = 'ACCOUNT' | 'PHONE' | 'EMAIL' | 'SOCIAL'

export interface BaseAuthReq {
  clientId?: string
  authType?: AuthType
}

export interface AccountLoginReq extends BaseAuthReq {
  username: string
  password: string
  captcha?: string
  uuid?: string
}

export interface PhoneLoginReq extends BaseAuthReq {
  phone: string
  captcha: string
}

export interface EmailLoginReq extends BaseAuthReq {
  email: string
  captcha: string
}

/** 第三方 / 小程序社交登录请求参数 */
export interface SocialLoginReq extends BaseAuthReq {
  source: string
  code: string
  state?: string
}

/** 第三方授权地址响应 */
export interface SocialAuthAuthorizeResp {
  authorizeUrl: string
}

/** 登录 / 刷新响应 */
export interface LoginResp {
  accessToken: string
  /** 令牌类型（如 Bearer） */
  tokenType: string
  expiresIn: number
  refreshExpiresIn: number
  /** BODY 模式（移动端 / 小程序）返回 */
  refreshToken?: string
  tenantId?: string | number | null
}

/** 当前登录用户信息 */
export interface AdminUserInfo extends SessionUser {
  id: string
  username: string
  nickname: string
  gender: 0 | 1 | 2
  email?: string
  phone?: string
  avatar?: string
  description?: string
  pwdResetTime?: string
  pwdExpired?: boolean
  pwdExpireDays?: number | null
  pwdWarningDays?: number | null
  registrationDate?: string
  deptName?: string
  roles: string[]
  roleNames?: string[]
  permissions: string[]
  loginIp?: string
  loginTime?: string
}

/** 图形验证码响应 */
export interface ImageCaptchaResp {
  uuid: string
  img: string
  expireTime: number
  isEnabled: boolean
}

/** 通用选项 / 字典响应项 */
export type AdminDictItem = DictOption<string | number>

/** 文件上传响应 */
export interface FileUploadResp {
  id: string
  url: string
  thUrl?: string
  metadata?: Record<string, unknown>
}

/** 修改基本资料请求 */
export interface UserBasicInfoUpdateReq {
  nickname: string
  gender: 0 | 1 | 2
}

/** 修改密码请求（调用层传明文，由 adapter 自动 RSA 加密） */
export interface UserPasswordUpdateReq {
  oldPassword?: string
  newPassword: string
}

/** 未读消息数响应 */
export interface MessageUnreadResp {
  total: number
  details?: Array<{
    type: number
    count: number
  }>
}

/** 用户消息查询 */
export interface MessagePageQuery extends AdminPageQuery {
  title?: string
  type?: number
  isRead?: boolean
}

/** 消息列表项 */
export interface MessageResp {
  id: string | number
  title: string
  type: number
  isRead: boolean
  createTime: string
  path?: string
}

/** 消息详情 */
export interface MessageDetailResp extends MessageResp {
  content: string
  scope?: number
}

/** 用户公告查询 */
export interface NoticePageQuery extends AdminPageQuery {
  title?: string
  type?: string
}

/** 公告列表项 */
export interface NoticeResp {
  id: string | number
  title: string
  type: string
  isRead?: boolean
  isTop?: boolean
  publishTime?: string
  createTime: string
  createUserString?: string
}

/** 公告详情 */
export interface NoticeDetailResp extends NoticeResp {
  content: string
  noticeScope?: 1 | 2
  noticeUsers?: string[]
  noticeMethods?: number[]
  isTiming?: boolean
  status?: 1 | 2 | 3
}

/** 公告新增 / 修改请求参数（对接 /system/notice） */
export interface NoticeReq {
  title: string
  content: string
  type: string
  noticeScope: 1 | 2
  noticeUsers?: string[]
  noticeMethods?: number[]
  isTiming: boolean
  publishTime?: string
  isTop?: boolean
  status?: 1 | 2 | 3
}
