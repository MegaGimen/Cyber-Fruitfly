// Differential luminance responses in four measured cell classes. Brightness
// carries no directional label. Only the wiring can split the two sides.
import map from './facets.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { id as native } from '../motor/connect.mjs'
import { addCurrent } from './lamp.mjs'
import assert from 'node:assert/strict'
const { exp, expm1, tanh, max, abs, E } = Math
const { vec, groups, cells, P } = projectors(map)
assert.deepEqual(groups.steerMN, native.steerMN)
export const responses = {
  Mi1: [1, -0.11, 71],
  Tm3: [1, -0.366, 53],
  Tm1: [-0.261, 1, 56],
  Tm2: [-0.177, 1, 43],
}
export const variants = {
  intact: {},
  on: { skipOff: true },
  off: { skipOn: true },
  blank: { skipOn: true, skipOff: true },
  rectified: { positive: true },
  direct: { noRelay: true },
  relay: { noDirect: true },
  fast: { scale: 0.5 },
  slow: { scale: 2 },
}
const channels = Object.keys(responses)
const constants = Object.values(responses)
const index = groups.medulla.map((i) => channels.indexOf(cells[i][1]))
assert.ok(index.every((i) => i >= 0))
// Count all inputs together, even when the comparison will block a pathway.
const layers = ['detectors', 'visual', 'dn', 'vnc']
const inputs = {},
  norm = {}
export const medians = {}
for (const name of layers) {
  const v = vec(name)
  inputs[name] = Object.keys(map.edges).filter((k) => k.split('>')[1] === name)
  for (const key of inputs[name]) {
    const e = map.edges[key]
    for (let i = 0; i < e.length; i += 3) v[e[i]] += e[i + 2]
  }
  const positive = Array.from(v)
    .filter((x) => x > 0)
    .sort((a, b) => a - b)
  const mid = (medians[name] = positive[positive.length >> 1])
  assert.ok(mid > 0)
  norm[name] = v.map((x) => 1 / max(x, mid))
}
export class Photometry {
  constructor(options = {}) {
    this.options = options
    this.light = null
    this.first = new Float64Array(4)
    this.second = new Float64Array(4)
    this.signal = new Float64Array(4)
  }
  step(level, ms) {
    assert.ok(Number.isFinite(level) && ms >= 0)
    const change = level - (this.light ?? level)
    this.light = level
    const p = this.options
    let peak = 0
    for (let i = 0; i < 4; i++) {
      const [on, off, peakMs] = constants[i]
      const impulse = change > 0 ? change * on : -change * off
      const x = ms / (peakMs * (p.scale ?? 1))
      const decay = exp(-x)
      // Exact cascade update. At one time constant a unit input is unity.
      const u = this.first[i] + impulse
      this.second[i] = (this.second[i] + x * u) * decay
      this.first[i] = u * decay
      const y = (i < 2 ? p.skipOn : p.skipOff) ? 0 : E * this.second[i]
      this.signal[i] = p.positive ? max(0, y) : y
      peak = max(peak, abs(this.signal[i]))
    }
    return peak
  }
}
export class Compound {
  constructor(options = {}) {
    this.options = options
    this.photo = new Photometry(options)
    this.time = null
    this.vigor = this.transient = 0
    this.state = { medulla: vec('medulla') }
    this.sums = {}
    for (const k of layers) {
      this.state[k] = vec(k)
      this.sums[k] = vec(k)
    }
    this.result = vec('steerMN')
  }
  sample(light, ms) {
    const dt = ms - (this.time ?? ms)
    this.time = ms
    const p = this.options
    this.transient = this.photo.step(light, dt)
    const state = this.state
    if (max(this.transient, this.vigor) < 1e-11) {
      if (this.vigor) {
        for (const v of Object.values(state)) v.fill(0)
        this.result.fill(0)
      }
      this.vigor = 0
      return
    }
    for (let i = 0; i < index.length; i++) state.medulla[i] = this.photo.signal[index[i]]
    const alpha = -expm1(-dt / 12)
    let peak = 0
    for (const name of layers) {
      const v = state[name],
        x = this.sums[name].fill(0)
      for (const key of inputs[name]) P[key](state[key.split('>')[0]], x)
      const scale = norm[name]
      for (let i = 0; i < v.length; i++) {
        const drive = tanh(x[i] * scale[i])
        v[i] += alpha * ((p.positive ? max(0, drive) : drive) - v[i])
        peak = max(peak, abs(v[i]))
      }
    }
    const y = this.result.fill(0)
    if (!p.noDirect) P['dn>steerMN'](state.dn, y)
    if (!p.noRelay) P['vnc>steerMN'](state.vnc, y)
    this.vigor = peak
  }
}
export function attachCompound(w, options = {}) {
  for (const a of w.flies) {
    const u = (a.compound = new Compound(options))
    const t = a.thorax,
      f = a.brain.wings
    const feedback = t.feedback.bind(t),
      activate = f.thoracic.bind(f)
    t.feedback = (b, s, cut) => {
      feedback(b, s, cut)
      u.sample(w.light ?? 1, w.ms)
    }
    f.thoracic = (cut) => {
      activate(cut)
      if (!cut.compoundMotor) addCurrent(u, f, cut)
    }
  }
  return w
}
