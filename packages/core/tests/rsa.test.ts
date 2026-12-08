import { Buffer } from 'node:buffer'
import { constants, generateKeyPairSync, privateDecrypt } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { encryptByRsa } from '../src/crypto/rsa'

// ContiNew Admin application-dev.yml 示例密钥对（仅供本地单测验证加解密兼容性）
const DEV_PUBLIC_KEY
  = 'MFwwDQYJKoZIhvcNAQEBBQADSwAwSAJBAM51dgYtMyF+tTQt80sfFOpSV27a7t9uaUVeFrdGiVxscuizE7H8SMntYqfn9lp8a5GH5P1/GGehVjUD2gF/4kcCAwEAAQ=='
const DEV_PRIVATE_KEY_PEM = [
  '-----BEGIN PRIVATE KEY-----',
  'MIIBVQIBADANBgkqhkiG9w0BAQEFAASCAT8wggE7AgEAAkEAznV2Bi0zIX61NC3z',
  'Sx8U6lJXbtru325pRV4Wt0aJXGxy6LMTsfxIye1ip+f2WnxrkYfk/X8YZ6FWNQPa',
  'AX/iRwIDAQABAkEAk/VcAusrpIqA5Ac2P5Tj0VX3cOuXmyouaVcXonr7f+6y2YTj',
  'LQuAnkcfKKocQI/juIRQBFQIqqW/m1nmz1wGeQIhAO8XaA/KxzOIgU0l/4lm0A2W',
  'ne6RokJ9HLs1YpOzIUmVAiEA3Q9DQrpAlIuiT1yWAGSxA9RxcjUM/1kdVLTkv0av',
  'XWsCIE0X8woEjK7lOSwzMG6RpEx9YHdopjViOj1zPVH61KTxAiBmv/dlhqkJ4rV4',
  '6fIXELZur0pj6WC3N7a4brR8a+CLLQIhAMQyerWl2cPNVtE/8tkziHKbwW3ZUiBX',
  'U24wFxedT9iV',
  '-----END PRIVATE KEY-----',
].join('\n')

function decryptWithNode(cipherBase64: string, privateKeyPem: string): string {
  const plain = privateDecrypt(
    { key: privateKeyPem, padding: constants.RSA_PKCS1_PADDING },
    Buffer.from(cipherBase64, 'base64'),
  )
  return plain.toString('utf8')
}

describe('encryptByRsa', () => {
  it('使用 ContiNew Admin 512 位开发公钥加密后可被后端私钥准确解密', () => {
    const samples = ['admin123', 'P@ssw0rd!2026', '中文密码#123']
    for (const sample of samples) {
      const cipher = encryptByRsa(sample, DEV_PUBLIC_KEY)
      expect(cipher).not.toBe(sample)
      expect(decryptWithNode(cipher, DEV_PRIVATE_KEY_PEM)).toBe(sample)
    }
  })

  it('每次加密产出不同密文（PKCS#1 v1.5 随机填充）', () => {
    const c1 = encryptByRsa('admin123', DEV_PUBLIC_KEY)
    const c2 = encryptByRsa('admin123', DEV_PUBLIC_KEY)
    expect(c1).not.toBe(c2)
    expect(decryptWithNode(c1, DEV_PRIVATE_KEY_PEM)).toBe('admin123')
    expect(decryptWithNode(c2, DEV_PRIVATE_KEY_PEM)).toBe('admin123')
  })

  it('兼容 2048 位 SPKI PEM 与 PKCS#1 PEM 公钥', () => {
    const { publicKey: spkiPem, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    })
    const pkcs1Pair = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'pkcs1', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    })

    const secret = 'ContiNew#2048-密文测试🔐'
    expect(decryptWithNode(encryptByRsa(secret, spkiPem), privateKey)).toBe(secret)
    expect(decryptWithNode(encryptByRsa(secret, pkcs1Pair.publicKey), pkcs1Pair.privateKey)).toBe(secret)
  })

  it('明文超过密钥长度上限或公钥损坏时抛错', () => {
    expect(() => encryptByRsa('a'.repeat(60), DEV_PUBLIC_KEY)).toThrow(/明文过长/)
    expect(() => encryptByRsa('abc', 'invalid-base64!')).toThrow()
  })
})
