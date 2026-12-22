// Read-only, shared anatomical projection data. One state vector per animal.
// Input: 1,771 local contrast samples. No optic-flow direction, position,
// object label, size, velocity, time to impact, or movement command.
import packed from './columns.json' with { type: 'json' }
const { max, expm1 } = Math
const vec = (n) => new Float64Array(n)
export function decode(packed) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(packed.data)
  // Standalone worker, including JS engines without atob.
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const lookup = new Int16Array(128).fill(-1)
  for (let j = 0; j < table.length; j++) lookup[table.charCodeAt(j)] = j
  const result = new Uint8Array(packed.bytes)
  let cursor = 0,
    value = 0,
    bits = 0
  for (let j = 0; j < packed.data.length; j++) {
    const p = packed.data.charCodeAt(j)
    if (p === 61) break
    if (p >= 128 || lookup[p] < 0) throw Error('复眼数据编码无效')
    value = (value << 6) | lookup[p]
    bits += 6
    if (bits >= 8) {
      bits -= 8
      result[cursor++] = (value >> bits) & 255
    }
  }
  if (cursor !== result.length) throw Error('复眼数据长度不符')
  return result
}
const data = decode(packed)
if (data.length !== packed.bytes || new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1)
  throw Error('需小端复眼数据')
const format = { u1: Uint8Array, u2: Uint16Array, u4: Uint32Array, f8: Float64Array }
const read = (name) => {
  const [key, start, n] = packed.layout[name]
  return new format[key](data.buffer, data.byteOffset + start, n)
}
export const anatomy = {
  rays: read('rays'),
  left: read('left'),
  on: read('on'),
  LPi43: read('LPi43'),
  map: read('lplc'),
  centres: read('centres'),
  leftTarget: read('leftTarget'),
  source: read('sourceIds'),
  body: read('bodyIds'),
  hash: packed.sha256,
}
const nT = anatomy.on.length,
  nI = anatomy.LPi43.length,
  nL = anatomy.map.length
if (nT !== 13580 || nI !== 751 || nL !== 185 || anatomy.left.length !== 1771) throw Error('视叶细胞数不符')
function operator(name) {
  const row = read(name + 'Rows'),
    index = read(name + 'Indices'),
    contacts = read(name + 'Contacts'),
    total = read(name + 'Total')
  const { n, terms, sources } = packed.tables[name]
  const weights = vec(terms)
  if (row[n] !== terms || contacts.length !== terms || index.length !== terms)
    throw Error('视叶数据表长度不符')
  let sum = 0
  for (let j = 0; j < n; j++) {
    let u = 0
    for (let k = row[j]; k < row[j + 1]; k++) {
      if (index[k] >= sources || !contacts[k] || !total[j]) throw Error('视叶接触异常')
      weights[k] = contacts[k] / total[j]
      u += contacts[k]
    }
    if (u > total[j]) throw Error('视叶输入接触超额')
    sum += u
  }
  if (sum !== packed.tables[name].contacts) throw Error('视叶接触数不符')
  return (x, y) => {
    for (let i = 0; i < n; i++) {
      let s = 0
      for (let k = row[i], end = row[i + 1]; k < end; k++) s += x[index[k]] * weights[k]
      y[i] = s
    }
  }
}
if (anatomy.centres.length !== 3 * nL || anatomy.rays.length !== 3 * anatomy.left.length)
  throw Error('视轴数量不符')
for (const list of [anatomy.rays, anatomy.centres]) {
  for (let i = 0; i < list.length; i += 3)
    if (Math.abs(1 - Math.hypot(list[i], list[i + 1], list[i + 2])) > 1e-8) throw Error('视轴坐标不符')
}
const trailing = operator('trailing'),
  central = operator('central'),
  leading = operator('leading'),
  toInter = operator('T_LPi'),
  toVisual = operator('LPi_T'),
  recurrent = operator('LPi_LPi'),
  excite = operator('TFields'),
  inhibit = operator('LPiFields')
const a = -expm1(-0.01 / 0.05),
  b = -expm1(-0.01 / 0.25),
  alpha = -expm1(-0.01 / 0.02)
const sign = Float64Array.from(anatomy.on, (t) => (t ? 1 : -1))
export function integrate(dst, e, h, gain, mode) {
  for (let i = 0; i < nL; i++) {
    const k = i * 4
    const u = e[k] - gain * h[k],
      v = e[k + 1] - gain * h[k + 1],
      w = e[k + 2] - gain * h[k + 2],
      z = e[k + 3] - gain * h[k + 3]
    const A = max(0, u),
      B = max(0, v),
      C = max(0, w),
      D = max(0, z)
    let r
    if (mode === 'product') r = 256 * A * B * C * D
    else if (mode === 'pairs') r = (8 / 3) * (A * B + A * C + A * D + B * C + B * D + C * D)
    else if (mode === 'net') r = max(0, u + v + w + z)
    else if (mode === 'rectified') r = A + B + C + D
    else if (mode === 'square') r = (A + B + C + D) ** 2
    else throw Error('未知树突整合方式')
    dst[i] += alpha * (r - dst[i])
  }
  return dst
}
export class Motion {
  constructor({ gain = 1, mode = 'product' } = {}) {
    for (const key of ['p', 'q', 'r', 'source', 'mid', 'end', 'drive', 'T', 'brake']) this[key] = vec(nT)
    this.LPi = vec(nI)
    this.feed = vec(nI)
    this.cross = vec(nI)
    this.ex = vec(4 * nL)
    this.inh = vec(4 * nL)
    this.out = vec(nL)
    this.gain = gain
    this.mode = mode
  }
  prime(image) {
    if (image.length !== anatomy.left.length) throw Error('视柱数不符')
    trailing(image, this.p)
    central(image, this.q)
    leading(image, this.r)
    for (let i = 0; i < nT; i++) {
      this.p[i] *= sign[i]
      this.q[i] *= sign[i]
      this.r[i] *= sign[i]
    }
  }
  step(image, cut = {}) {
    if (image.length !== anatomy.left.length) throw Error('视柱数不符')
    const { p, q, r, source, mid, end, drive, T, brake, LPi, feed, cross, ex, inh } = this
    trailing(image, source)
    central(image, mid)
    leading(image, end)
    toVisual(LPi, brake)
    toInter(T, feed)
    recurrent(LPi, cross)
    for (let i = 0; i < nT; i++) {
      const s = sign[i]
      const h = mid[i] * s
      p[i] += a * (source[i] * s - p[i])
      q[i] += b * (h - q[i])
      r[i] += a * (end[i] * s - r[i])
      // Ammer et al. (2023). The trailing, central and leading inputs
      // differ in their actual retinal sites. No a/b/c/d direction lookup.
      const raw = (max(0, p[i]) * max(0, h - q[i])) / (0.02 + max(0, r[i]))
      drive[i] = raw
      const y = max(0, raw - 0.5 * brake[i])
      T[i] = (s > 0 && cut.T4) || (s < 0 && cut.T5) ? 0 : T[i] + alpha * (y - T[i])
    }
    for (let i = 0; i < nI; i++) {
      const z = max(0, feed[i] - cross[i])
      LPi[i] = cut.LPi || (cut.LPi43 && anatomy.LPi43[i]) ? 0 : LPi[i] + alpha * (z - LPi[i])
    }
    excite(T, ex)
    inhibit(LPi, inh)
    return cut.LPLC2 ? this.out.fill(0) : integrate(this.out, ex, inh, this.gain, this.mode)
  }
}
