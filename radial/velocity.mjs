// L1/L2 voltage responses drive the same 126 LC4 projections as in the
// ascending-layer analysis. Anatomical row order is checked at load time.
import coeff from './velocity.json' with { type: 'json' }
import relay from './relays.json' with { type: 'json' }
import { id, types } from '../motor/connect.mjs'
import { anatomy, decode } from './motion.mjs'
const { min, max } = Math
const count = anatomy.left.length
const vec = (n) => new Float64Array(n)
export const profiles = coeff.profile.map(({ data, n, cells, side, start }) => {
  const loc = cells.map((i) => id.loom.indexOf(i))
  if (loc.some((i) => i < 0 || types.loom[i] !== 'LC4')) throw Error('LC4 编号错误')
  const weight = new Float32Array(decode({ data, bytes: cells.length * 2 * n * 4 }).buffer)
  if (weight.length !== cells.length * 2 * n) throw Error('LC4 投射不完整')
  return { n, side, start, loc: Uint16Array.from(loc), weight }
})
if (new Set(profiles.flatMap((k) => Array.from(k.loc))).size !== 126) throw Error('LC4 数目不符')
const presyn = Uint16Array.from(relay.src, (k) => id.loom.indexOf(k))
if (
  !relay.dst.every((k, i) => k === id.gf[i]) ||
  presyn.some((k) => k >= id.loom.length) ||
  presyn.length !== 311
)
  throw Error('视觉下行投射错误')
const paths = Object.fromEntries(
  Object.entries(relay.map).map(([k, w]) => [k, w.map((v) => Float64Array.from(v))]),
)
export function projection(input, out, cut = {}) {
  const omitted = cut.PVLP151 || cut.AMMCA1 || cut.PVLP122 || cut.DNp11Relay
  for (let j = 0; j < 2; j++) {
    let sum = 0
    for (let i = 0; i < presyn.length; i++) {
      let w = paths.all[j][i]
      if (omitted) {
        if (cut.PVLP151) w -= paths.PVLP151[j][i]
        if (cut.AMMCA1) w -= paths['AMMC-A1'][j][i]
        if (cut.PVLP122) w -= paths.PVLP122[j][i]
        if (cut.DNp11Relay) w -= paths.DNp11[j][i]
      }
      sum += w * input[presyn[i]]
    }
    out[j] = cut.noRelay ? 0 : sum
  }
}
export class ChemicalRelay {
  constructor() {
    this.current = vec(2)
    this.previous = vec(2)
  }
  add(retinal, recipient, cut) {
    // One additional neural tick for an interposed cell. The gain is
    // identical to the direct route in motor/flight. No motor labels.
    for (let i = 0; i < 2; i++) {
      this.previous[i] = cut.noRelay ? 0 : this.current[i]
      recipient[i] += this.previous[i] / 5200
    }
    projection(retinal, this.current, cut)
  }
}
export const parameters = coeff.units
export class Lamina {
  constructor([tv, ty, w, g, dark, bright]) {
    this.v = vec(count)
    this.y = vec(count)
    this.zero = vec(count)
    this.delta = vec(count)
    Object.assign(this, { dv: 0.01 / tv, dy: 0.01 / ty, w, g, dark, bright })
  }
  prime(x) {
    const { v, y, zero, w, g, dark, bright } = this
    for (let i = 0; i < count; i++) {
      const c = x[i],
        gain = c < 0 ? dark : bright,
        scale = c < 0 ? 1 - g : g
      zero[i] = v[i] = (-c * gain) / (1 + w * scale)
      y[i] = v[i] * scale
    }
  }
  update(x, deleted, track = false) {
    const { v, y, delta, zero, dv, dy, w, g, dark, bright } = this
    for (let i = 0; i < count; i++) {
      const c = x[i],
        p = v[i],
        q = y[i]
      v[i] = p - dv * (p + w * q + c * (c < 0 ? dark : bright))
      y[i] = q + dy * (-q + p * (p > 0 ? 1 - g : g))
      // At equilibrium y is the sign-specific multiple of v. Only the
      // adaptation assay uses this slow physiological reference.
      delta[i] = deleted ? 0 : v[i] - (track ? y[i] / (y[i] > 0 ? 1 - g : g) : zero[i])
    }
  }
}
export class Velocity {
  constructor(scale = coeff.scale) {
    this.L1 = new Lamina(coeff.units.L1)
    this.L2 = new Lamina(coeff.units.L2)
    this.scale = scale
    this.raw = vec(126)
    this.last = vec(126)
    this.older = vec(126)
    this.value = vec(126)
    this.max = vec(2)
    this.sum = vec(2)
  }
  prime(x) {
    this.L1.prime(x)
    this.L2.prime(x)
  }
  step(x, cut = {}) {
    this.L1.update(x, cut.L1)
    this.L2.update(x, cut.L2)
    const C = this.L1.delta,
      D = this.L2.delta,
      { raw, last, older, value, scale } = this
    let index = 0
    this.max.fill(0)
    this.sum.fill(0)
    for (const { n, start, loc, weight, side } of profiles) {
      const k = side === 'L' ? 0 : 1
      let a = 0
      for (let j = 0; j < loc.length; j++) {
        let b = 0
        for (let i = 0; i < n; i++) {
          b += C[start + i] * weight[a + i] + D[start + i] * weight[a + n + i]
        }
        a += 2 * n
        raw[index] = max(0, b)
        // Fractional phototransduction delay, 16.7 ms.
        const z = cut.LC4 || cut.blind ? 0 : min(1, (0.67 * older[index] + 0.33 * last[index]) / scale)
        value[index] = z
        older[index] = last[index]
        last[index] = raw[index]
        this.max[k] = max(this.max[k], z)
        this.sum[k] += z
        index++
      }
    }
    return value
  }
  project(out) {
    let i = 0
    for (const { loc } of profiles) for (let k = 0; k < loc.length; k++) out[loc[k]] = this.value[i++]
  }
}
