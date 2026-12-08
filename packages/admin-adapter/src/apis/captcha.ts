import type { AdminHttpClient } from '../client'
import type { ImageCaptchaResp } from '../types'

export function createCaptchaApi(client: AdminHttpClient) {
  /** 获取图形验证码（含 isEnabled 开关，后端关闭时前端可自动隐藏验证码输入） */
  function getImageCaptcha() {
    return client.plainHttp.get<ImageCaptchaResp>('/captcha/image', undefined, {
      silent: true,
      skipAuth: true,
      skipUnauthorizedHandler: true,
    })
  }

  /** 发送短信验证码 */
  function getSmsCaptcha(phone: string, captchaVerification = '') {
    return client.plainHttp.get<boolean>(
      '/captcha/sms',
      { phone, captchaVerification },
      { skipAuth: true, skipUnauthorizedHandler: true },
    )
  }

  /** 发送邮箱验证码 */
  function getEmailCaptcha(email: string, captchaVerification = '') {
    return client.plainHttp.get<boolean>(
      '/captcha/mail',
      { email, captchaVerification },
      { skipAuth: true, skipUnauthorizedHandler: true },
    )
  }

  return {
    getImageCaptcha,
    getSmsCaptcha,
    getEmailCaptcha,
  }
}
