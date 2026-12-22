// LC4 lobula dendrites, visual inputs and ipsi-/contralateral central terminals.
// Only anatomical indices, immutable matrices and per-animal voltages here.
import { Lamina, parameters } from './velocity.mjs'
import { anatomy, decode } from './motion.mjs'
import { id, types } from '../motor/connect.mjs'
import net from './merged.json' with { type: 'json' }
const { min, max } = Math
const vec = (n) => new Float64Array(n)
const n = 126
const first = anatomy.source.length - anatomy.map.length
export const indices = new Uint16Array(n)
const checkAxis = (listed, ix, start) =>
  [...new Set(ix)].sort((a, b) => a - b).every((k, j) => anatomy.source[start + k] === listed[j])
if (!checkAxis(net.tids, net.T.indices, 0) || !checkAxis(net.lids, net.L.indices, first))
  throw Error('末梢投射细胞错误')
const groups = net.profile.map((k) => {
  const { start, first, n, ids, channel } = k
  const data = new Float32Array(decode(channel).buffer)
  if (data.length !== ids.length * 2 * n) throw Error('LC4 视柱数据缺失')
  for (let i = 0; i < ids.length; i++) {
    const j = id.loom.indexOf(ids[i])
    if (types.loom[j] !== 'LC4') throw Error('LC4 细胞标记无效')
    indices[first + i] = j
  }
  return { start, first, n, data, count: ids.length }
})
if (new Set(indices).size !== n) throw Error('LC4 重复')
function direct(x) {
  const { ptr, indices, contact } = x
  const i = Uint16Array.from(indices),
    c = Float64Array.from(contact),
    p = Uint32Array.from(ptr)
  if (p.at(-1) !== c.length || i.length !== c.length) throw Error('接触数不符')
  return (v, out) => {
    for (let j = 0; j < p.length - 1; j++) {
      let z = 0
      for (let k = p[j]; k < p[j + 1]; k++) z += v[i[k]] * c[k]
      out[j] = z
    }
  }
}
const lplc = direct(net.L),
  t5 = direct(net.T),
  release = direct(net.direct),
  axon = direct(net.relay),
  back = direct(net.back)
const den = Float64Array.from(net.total),
  zone = Float64Array.from(net.sub),
  outgain = Float64Array.from(net.sign, (x, i) => x / net.midTotal[i])
const names = net.name
export const boundary = groups[1].first
export class Local {
  constructor(track = true) {
    this.track = track
    this.l1 = new Lamina(parameters.L1)
    this.l2 = new Lamina(parameters.L2)
    this.v = vec(n)
    this.a = vec(n)
    this.b = vec(n)
  }
  prime(input) {
    this.l1.prime(input)
    this.l2.prime(input)
  }
  step(input, motion, cut = {}) {
    this.l1.update(input, cut.L1, this.track)
    this.l2.update(input, cut.L2, this.track)
    const C = this.l1.delta,
      D = this.l2.delta
    for (const g of groups) {
      const { n, count, first, data, start } = g
      let a = 0
      for (let j = 0; j < count; j++) {
        let b = 0
        for (let i = 0; i < n; i++) b += C[start + i] * data[a + i] + D[start + i] * data[a + n + i]
        this.v[first + j] = b
        a += 2 * n
      }
    }
    t5(motion.T, this.a)
    lplc(motion.out, this.b)
  }
  read(dest, units, cut = {}) {
    const { v, a, b } = this
    const scaleT = cut.noTlink ? 0 : 1 / units.t
    const scaleL = cut.noLlink ? 0 : 1 / units.l
    for (let j = 0; j < n; j++) dest[j] = v[j] + (a[j] * scaleT + b[j] * scaleL) / den[j]
  }
}
export class TerminalLobe {
  constructor(zoneOnly = false) {
    this.den = zoneOnly ? zone : den
    this.dir = vec(n)
    this.mid = vec(names.length)
    this.indirect = vec(n)
    this.last = vec(n)
    this.older = vec(n)
    this.value = vec(n)
    this.sum = vec(2)
    this.max = vec(2)
  }
  step(raw, unit, cut = {}, delayed = true) {
    const { dir, mid, indirect, last, older, value } = this
    release(value, dir)
    back(mid, indirect)
    axon(value, mid)
    for (let i = 0; i < mid.length; i++) mid[i] *= cut[names[i]] || cut.noBack ? 0 : outgain[i]
    this.sum.fill(0)
    this.max.fill(0)
    for (let j = 0; j < n; j++) {
      const u = delayed ? older[j] * 0.67 + last[j] * 0.33 : raw[j]
      older[j] = last[j]
      last[j] = raw[j]
      const w = ((cut.noSelf ? 0 : dir[j]) + (cut.noBack ? 0 : indirect[j])) / this.den[j]
      const v = cut.LC4 || cut.blind ? 0 : min(1, max(0, u / unit + w))
      value[j] = v
      const k = +(j >= boundary)
      this.sum[k] += v
      this.max[k] = max(this.max[k], v)
    }
    return value
  }
}
