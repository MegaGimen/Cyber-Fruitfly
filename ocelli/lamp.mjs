// A small-signal calculation around the state of the existing flight network.
// A common light level excites no directional sensor directly. Differential
// currents can only arise from the traced anatomy and its inferred signs.
import map from './projection.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { types } from '../motor/connect.mjs'
const { P, groups, cells, vec } = projectors(map)
const { max, min, tanh, expm1, abs } = Math
const lookup = (key) => groups[key].map((i) => cells[i])
const dn = lookup('descending').map((q) => q[1])
const src = lookup('ocellar').map((q) => q[1])
const isOcellar = dn.map((k) => k === 'DNp28')
const premotor = lookup('relay')
if (!lookup('steerMN').every((q, i) => q[1] === types.steerMN[i])) throw Error('motor index')
function divisor(path) {
  const [pre, post] = path.split('>')
  const values = vec(post)
  const e = map.edges[path]
  for (let i = 0; i < e.length; i += 3) values[e[i]] += e[i + 2]
  const nonzero = [...values].filter((x) => x > 0).sort((a, b) => a - b)
  const mid = nonzero[nonzero.length >> 1]
  return { local: Float64Array.from(values, (x) => 1 / max(mid, x)), fixed: 1 / mid, mid }
}
export const ol = divisor('ocellar>descending'),
  vnc = divisor('descending>relay')
function drive(x, rectify) {
  const y = tanh(x)
  return rectify ? max(y, 0) : y
}
export class Ocellar {
  constructor(options = {}) {
    this.options = options
    this.darkFast = this.darkSlow = 0
    this.transient = 0
    this.time = null
    this.result = vec('steerMN')
    this.source = vec('ocellar')
    this.desc = vec('descending')
    this.tmp = vec('descending')
    this.relay = vec('relay')
    this.target = vec('relay')
    this.vigor = 0
  }
  sample(light, ms, cut = {}) {
    const value = 1 - light
    if (this.time === null) {
      this.time = ms
      this.darkFast = this.darkSlow = value
      return
    }
    const dt = (ms - this.time) / 1000
    this.time = ms
    const p = this.options
    this.darkFast += -expm1(-dt / (p.fast ?? 0.01)) * (value - this.darkFast)
    this.darkSlow += -expm1(-dt / (p.slow ?? 0.1)) * (value - this.darkSlow)
    // Test transient dimming without a clock relative to light onset.
    // The final held field, whether light or dark, is electrically quiet.
    const delta = max(0, this.darkFast - this.darkSlow)
    const transient = (p.polarity ?? 1) * delta
    this.transient = transient
    const work = max(abs(transient), this.vigor)
    if (work < 1e-11) {
      this.result.fill(0)
      this.desc.fill(0)
      this.source.fill(0)
      this.relay.fill(0)
      this.vigor = 0
      return
    }
    const fixed = p.fixed,
      positive = p.rectify
    for (let i = 0; i < src.length; i++)
      this.source[i] = cut.ocellar || cut.OCG01 || cut[src[i]] ? 0 : transient
    P['ocellar>descending'](this.source, this.tmp.fill(0))
    const alpha = -expm1(-dt / 0.012)
    const a = this.desc
    let peak = 0
    for (let i = 0; i < a.length; i++) {
      let x = this.tmp[i] * (fixed ? ol.fixed : ol.local[i])
      if (isOcellar[i]) x += transient
      if (cut.ocellar || cut[dn[i]]) x = 0
      a[i] += alpha * (drive(x, positive) - a[i])
      peak = max(peak, abs(a[i]))
    }
    P['descending>relay'](a, this.target.fill(0))
    const b = this.relay
    for (let i = 0; i < b.length; i++) {
      let x = this.target[i] * (fixed ? vnc.fixed : vnc.local[i])
      if (cut.ocellarIN || cut[premotor[i][1]]) x = 0
      b[i] += alpha * (drive(x, positive) - b[i])
      peak = max(peak, abs(b[i]))
    }
    this.vigor = peak
    const y = this.result.fill(0)
    if (!cut.ocellarDirect) P['descending>steerMN'](a, y)
    P['relay>steerMN'](b, y)
  }
}
export function response(x) {
  return x > 0 ? tanh(x) : 0
}
export function addCurrent(o, f, cut) {
  if (!o.vigor || !f.unloaded || cut.ocellarMotor || cut.steeringMN) return
  const level = f.unloaded / (o.options.divisor ?? 150)
  const v = f.buf.steerMN
  for (let i = 0; i < v.length; i++) {
    const delta = o.result[i] * level
    f.steerMN[i] += 0.71 * (response(v[i] + delta) - response(v[i]))
    v[i] += delta
  }
}
