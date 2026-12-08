import type { AdminHttpClient } from '../client'
import type { UserBasicInfoUpdateReq, UserPasswordUpdateReq } from '../types'
import { encryptByRsa } from '@continew-app/core'

export interface UserProfileApiOptions {
  /** RSA 公钥，用于加密旧密码与新密码 */
  rsaPublicKey: string
}

export function createUserProfileApi(client: AdminHttpClient, options: UserProfileApiOptions) {
  const BASE = '/user/profile'
  const { rsaPublicKey } = options

  /** 修改当前用户基本资料（昵称、性别） */
  function updateBasicInfo(req: UserBasicInfoUpdateReq) {
    return client.http.patch<void>(`${BASE}/basic/info`, req)
  }

  /** 修改当前用户登录密码（自动对旧密码与新密码执行 RSA 加密） */
  function updatePassword(req: UserPasswordUpdateReq) {
    const payload = {
      oldPassword: req.oldPassword ? encryptByRsa(req.oldPassword, rsaPublicKey) : undefined,
      newPassword: encryptByRsa(req.newPassword, rsaPublicKey),
    }
    return client.http.patch<void>(`${BASE}/password`, payload)
  }

  return {
    updateBasicInfo,
    updatePassword,
  }
}
