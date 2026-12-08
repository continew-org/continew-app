const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function decodeBase64(input: string): Uint8Array {
  const cleaned = input.replace(/[^A-Z0-9+/=]/gi, '')
  if (cleaned.length % 4 !== 0) {
    throw new Error('RSA 公钥 Base64 格式无效')
  }
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0
  const byteLength = (cleaned.length / 4) * 3 - padding
  const out = new Uint8Array(byteLength)
  let outIdx = 0

  for (let i = 0; i < cleaned.length; i += 4) {
    const c1 = BASE64_ALPHABET.indexOf(cleaned.charAt(i))
    const c2 = BASE64_ALPHABET.indexOf(cleaned.charAt(i + 1))
    const c3 = cleaned.charAt(i + 2) === '=' ? 0 : BASE64_ALPHABET.indexOf(cleaned.charAt(i + 2))
    const c4 = cleaned.charAt(i + 3) === '=' ? 0 : BASE64_ALPHABET.indexOf(cleaned.charAt(i + 3))

    if (c1 < 0 || c2 < 0 || c3 < 0 || c4 < 0) {
      throw new Error('RSA 公钥包含非法 Base64 字符')
    }

    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4
    if (outIdx < byteLength)
      out[outIdx++] = (triple >> 16) & 0xFF
    if (outIdx < byteLength)
      out[outIdx++] = (triple >> 8) & 0xFF
    if (outIdx < byteLength)
      out[outIdx++] = triple & 0xFF
  }

  return out
}

function encodeBase64(bytes: Uint8Array): string {
  let result = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i] ?? 0
    const hasB2 = i + 1 < bytes.length
    const hasB3 = i + 2 < bytes.length
    const b2 = hasB2 ? (bytes[i + 1] ?? 0) : 0
    const b3 = hasB3 ? (bytes[i + 2] ?? 0) : 0

    const triple = (b1 << 16) | (b2 << 8) | b3
    result += BASE64_ALPHABET.charAt((triple >> 18) & 0x3F)
    result += BASE64_ALPHABET.charAt((triple >> 12) & 0x3F)
    result += hasB2 ? BASE64_ALPHABET.charAt((triple >> 6) & 0x3F) : '='
    result += hasB3 ? BASE64_ALPHABET.charAt(triple & 0x3F) : '='
  }
  return result
}

function encodeUtf8(text: string): Uint8Array {
  const bytes: number[] = []
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i)
    if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
      const low = text.charCodeAt(i + 1)
      if (low >= 0xDC00 && low <= 0xDFFF) {
        code = ((code - 0xD800) << 10) + (low - 0xDC00) + 0x10000
        i++
      }
    }
    if (code < 0x80) {
      bytes.push(code)
    }
    else if (code < 0x800) {
      bytes.push(0xC0 | (code >> 6), 0x80 | (code & 0x3F))
    }
    else if (code < 0x10000) {
      bytes.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 0x3F), 0x80 | (code & 0x3F))
    }
    else {
      bytes.push(
        0xF0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3F),
        0x80 | ((code >> 6) & 0x3F),
        0x80 | (code & 0x3F),
      )
    }
  }
  return new Uint8Array(bytes)
}

interface DerNode {
  tag: number
  value: Uint8Array
  nextOffset: number
}

function readDerNode(bytes: Uint8Array, offset: number): DerNode {
  if (offset + 2 > bytes.length) {
    throw new Error('ASN.1 DER 结构越界')
  }
  const tag = bytes[offset]!
  const lenByte = bytes[offset + 1]!
  let length = 0
  let valueStart = offset + 2

  if ((lenByte & 0x80) === 0) {
    length = lenByte
  }
  else {
    const numOctets = lenByte & 0x7F
    if (numOctets === 0 || numOctets > 4 || offset + 2 + numOctets > bytes.length) {
      throw new Error('ASN.1 DER 长度字段无效')
    }
    for (let i = 0; i < numOctets; i++) {
      length = (length << 8) | bytes[offset + 2 + i]!
    }
    valueStart = offset + 2 + numOctets
  }

  const end = valueStart + length
  if (end > bytes.length) {
    throw new Error('ASN.1 DER 数据长度超出范围')
  }
  return {
    tag,
    value: bytes.subarray(valueStart, end),
    nextOffset: end,
  }
}

const BIGINT_ZERO = BigInt(0)
const BIGINT_ONE = BigInt(1)
const BIGINT_EIGHT = BigInt(8)
const BIGINT_BYTE_MASK = BigInt(0xFF)

function bytesToBigInt(bytes: Uint8Array): bigint {
  let result = BIGINT_ZERO
  for (let i = 0; i < bytes.length; i++) {
    result = (result << BIGINT_EIGHT) | BigInt(bytes[i]!)
  }
  return result
}

function bigIntToFixedBytes(value: bigint, length: number): Uint8Array {
  const out = new Uint8Array(length)
  let remaining = value
  for (let i = length - 1; i >= 0; i--) {
    out[i] = Number(remaining & BIGINT_BYTE_MASK)
    remaining >>= BIGINT_EIGHT
  }
  return out
}

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = BIGINT_ONE
  let curBase = base % modulus
  let exp = exponent
  while (exp > BIGINT_ZERO) {
    if ((exp & BIGINT_ONE) === BIGINT_ONE) {
      result = (result * curBase) % modulus
    }
    exp >>= BIGINT_ONE
    curBase = (curBase * curBase) % modulus
  }
  return result
}

function parseRsaPublicKey(der: Uint8Array): { n: bigint, e: bigint, byteLength: number } {
  const root = readDerNode(der, 0)
  if (root.tag !== 0x30) {
    throw new Error('RSA 公钥根节点不是 ASN.1 SEQUENCE')
  }

  const firstChild = readDerNode(root.value, 0)
  let rsaSeqValue: Uint8Array

  if (firstChild.tag === 0x30) {
    // X.509 SubjectPublicKeyInfo: SEQUENCE { AlgorithmIdentifier, BIT STRING }
    const bitString = readDerNode(root.value, firstChild.nextOffset)
    if (bitString.tag !== 0x03 || bitString.value.length < 2 || bitString.value[0] !== 0x00) {
      throw new Error('RSA SPKI 公钥缺少有效的 BIT STRING')
    }
    const innerSeq = readDerNode(bitString.value.subarray(1), 0)
    if (innerSeq.tag !== 0x30) {
      throw new Error('RSA 公钥内部节点不是 SEQUENCE')
    }
    rsaSeqValue = innerSeq.value
  }
  else if (firstChild.tag === 0x02) {
    // PKCS#1 RSAPublicKey: SEQUENCE { INTEGER n, INTEGER e }
    rsaSeqValue = root.value
  }
  else {
    throw new Error('不支持的 RSA 公钥结构')
  }

  const modulusNode = readDerNode(rsaSeqValue, 0)
  const exponentNode = readDerNode(rsaSeqValue, modulusNode.nextOffset)
  if (modulusNode.tag !== 0x02 || exponentNode.tag !== 0x02) {
    throw new Error('RSA 公钥缺少模数或指数 INTEGER')
  }

  // 去掉 DER INTEGER 正数前导 0x00 符号位
  let nBytes = modulusNode.value
  while (nBytes.length > 1 && nBytes[0] === 0x00) {
    nBytes = nBytes.subarray(1)
  }

  const n = bytesToBigInt(nBytes)
  const e = bytesToBigInt(exponentNode.value)
  if (n <= BIGINT_ZERO || e <= BIGINT_ZERO) {
    throw new Error('RSA 公钥模数或指数无效')
  }

  return { n, e, byteLength: nBytes.length }
}

function fillNonZeroRandomBytes(target: Uint8Array): void {
  const webCrypto = typeof globalThis !== 'undefined'
    ? (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => Uint8Array } }).crypto
    : undefined

  let offset = 0
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    const pool = new Uint8Array(Math.max(target.length * 2, 32))
    while (offset < target.length) {
      webCrypto.getRandomValues(pool)
      for (let i = 0; i < pool.length && offset < target.length; i++) {
        const b = pool[i]!
        if (b !== 0) {
          target[offset++] = b
        }
      }
    }
    return
  }

  while (offset < target.length) {
    target[offset++] = Math.floor(Math.random() * 255) + 1
  }
}

/**
 * 零依赖纯 JS RSA 公钥加密（RSAES-PKCS1-v1_5，返回 Base64）。
 *
 * - 支持裸 Base64 或 PEM 格式的 X.509 SubjectPublicKeyInfo / PKCS#1 公钥；
 * - 不依赖 window / document / Buffer / TextEncoder，H5、微信小程序、App 三端通用。
 */
export function encryptByRsa(plainText: string, publicKey: string): string {
  const strippedKey = publicKey
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '')

  const der = decodeBase64(strippedKey)
  const { n, e, byteLength } = parseRsaPublicKey(der)
  const messageBytes = encodeUtf8(plainText)

  if (messageBytes.length > byteLength - 11) {
    throw new Error(`RSA 明文过长（最多 ${byteLength - 11} 字节）`)
  }

  // RFC 8017 §7.2.1: EM = 0x00 || 0x02 || PS (non-zero random) || 0x00 || M
  const em = new Uint8Array(byteLength)
  const psLength = byteLength - messageBytes.length - 3
  em[0] = 0x00
  em[1] = 0x02
  fillNonZeroRandomBytes(em.subarray(2, 2 + psLength))
  em[2 + psLength] = 0x00
  em.set(messageBytes, 3 + psLength)

  const m = bytesToBigInt(em)
  const c = modPow(m, e, n)
  return encodeBase64(bigIntToFixedBytes(c, byteLength))
}
