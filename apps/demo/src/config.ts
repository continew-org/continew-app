/** 全局应用配置（环境相关值从 import.meta.env 读取） */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

/** ContiNew Admin 移动端客户端 ID（对应后台 sys_client 中 BODY 刷新模式客户端） */
export const CLIENT_ID = import.meta.env.VITE_CLIENT_ID || 'a9c4e7f2b8d140369e5a2c7f1b4d8e60'

/** ContiNew Admin 登录/改密 RSA 公钥（默认值为后端 application-dev.yml 示例公钥，生产务必通过环境变量覆盖） */
export const RSA_PUBLIC_KEY
  = import.meta.env.VITE_RSA_PUBLIC_KEY
    || 'MFwwDQYJKoZIhvcNAQEBBQADSwAwSAJBAM51dgYtMyF+tTQt80sfFOpSV27a7t9uaUVeFrdGiVxscuizE7H8SMntYqfn9lp8a5GH5P1/GGehVjUD2gF/4kcCAwEAAQ=='
