import type { AdminHttpClient, AdminHttpOptions } from './client'
import { createAuthApi } from './apis/auth'
import { createCaptchaApi } from './apis/captcha'
import { createCommonApi } from './apis/common'
import { createSystemNoticeApi } from './apis/system-notice'
import { createUserMessageApi } from './apis/user-message'
import { createUserProfileApi } from './apis/user-profile'
import { createAdminHttp } from './client'

export { createAuthApi } from './apis/auth'
export type { AuthApiOptions, LoginExtraOptions } from './apis/auth'
export { createCaptchaApi } from './apis/captcha'
export { createCommonApi } from './apis/common'
export type { UploadFileOptions } from './apis/common'
export { createSystemNoticeApi } from './apis/system-notice'
export { createUserMessageApi } from './apis/user-message'
export { createUserProfileApi } from './apis/user-profile'
export type { UserProfileApiOptions } from './apis/user-profile'

export { createAdminHttp } from './client'
export type { AdminHttpClient, AdminHttpOptions } from './client'

export {
  ADMIN_PWD_EXPIRED_CODE,
  continewResponseAdapter,
  isAdminAuthEndpoint,
  isTenantIndependentAuthRequest,
  isTerminalAdminRefreshError,
} from './envelope'

export type {
  AccountLoginReq,
  AdminApiRes,
  AdminDictItem,
  AdminPageQuery,
  AdminPageResp,
  AdminUserInfo,
  AuthType,
  BaseAuthReq,
  EmailLoginReq,
  FileUploadResp,
  ImageCaptchaResp,
  LoginResp,
  MessageDetailResp,
  MessagePageQuery,
  MessageResp,
  MessageUnreadResp,
  NoticeDetailResp,
  NoticePageQuery,
  NoticeReq,
  NoticeResp,
  PhoneLoginReq,
  SocialAuthAuthorizeResp,
  SocialLoginReq,
  UserBasicInfoUpdateReq,
  UserPasswordUpdateReq,
} from './types'

export interface AdminClientOptions extends AdminHttpOptions {
  /** ContiNew Admin 移动端客户端 ID */
  clientId: string
  /** ContiNew Admin RSA 公钥 */
  rsaPublicKey: string
}

export interface AdminClient extends AdminHttpClient {
  auth: ReturnType<typeof createAuthApi>
  captcha: ReturnType<typeof createCaptchaApi>
  common: ReturnType<typeof createCommonApi>
  notice: ReturnType<typeof createSystemNoticeApi>
  userProfile: ReturnType<typeof createUserProfileApi>
  userMessage: ReturnType<typeof createUserMessageApi>
}

/**
 * 一键创建完整 ContiNew Admin 客户端实例：
 * 包含统一请求器、单飞 BODY 刷新、多租户头注入与标准业务 API 模块。
 */
export function createAdminClient(options: AdminClientOptions): AdminClient {
  const client = createAdminHttp(options)
  return {
    ...client,
    auth: createAuthApi(client, {
      clientId: options.clientId,
      rsaPublicKey: options.rsaPublicKey,
      getRefreshToken: options.getRefreshToken,
    }),
    captcha: createCaptchaApi(client),
    common: createCommonApi(client),
    notice: createSystemNoticeApi(client),
    userProfile: createUserProfileApi(client, {
      rsaPublicKey: options.rsaPublicKey,
    }),
    userMessage: createUserMessageApi(client),
  }
}
