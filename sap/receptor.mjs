import { NerveCord } from '../observe/world/cns.mjs'
import { receptorCurrent } from '../unified/antenna.mjs'
import { view, side, sugar, effectors, type, types } from './domain.mjs'
import { terminal } from './terminal.mjs'
import rates from './rates.json' with { type: 'json' }
import fibers from './fibers.json' with { type: 'json' }
const { min, max, expm1, log, exp } = Math
const clamp = (x) => min(1, max(0, x))
const vTau = 20
const refractoryMs = 2.1
export const current = (hz) => (hz > 0 ? 7 / -expm1(-(1000 / hz - refractoryMs) / vTau) : 0)
export function initialHz(mm) {
  if (!Number.isFinite(mm) || mm < 0 || mm > 1000) throw Error('唇瓣糖浓度超出范围')
  const i = rates.mM.findIndex((x) => x >= mm)
  if (!i) return (mm * rates.rate[0]) / rates.mM[0]
  const r = log(mm / rates.mM[i - 1]) / log(rates.mM[i] / rates.mM[i - 1])
  return rates.rate[i - 1] + (rates.rate[i] - rates.rate[i - 1]) * r
}
export function phasic(mm, u) {
  const f = clamp(log(max(0.001, mm) / 100) / log(5))
  const j = min(6, Math.floor(u))
  return ((1 - f) * rates.phasic[0][j]) / rates.phasic[0][0] + (f * rates.phasic[1][j]) / rates.phasic[1][0]
}
export function ratio(mm, h, state = 'physiology') {
  if (state === 'off' || !mm) return 1
  // Normalize within the same dose to avoid counting the concentration
  // effect twice. No conversion of a calcium amplitude to a spike count.
  const a = terminal('4A-F-fed', mm),
    b = terminal('S6C-F-fed', mm)
  const x = terminal('S6B-F-starved', mm),
    y = terminal('4B-F-starved', mm)
  const sat = clamp(h)
  const mean = 0.5 * (a + b)
  const ref = state === 'DN' ? a : state === 'CA' ? b : mean
  const fed =
    state === 'DN' ? terminal('4A-F-fed', mm, true) : state === 'CA' ? terminal('S6C-F-fed', mm, true) : mean
  const fasting =
    state === 'DN'
      ? terminal('S6B-F-starved', mm, true)
      : state === 'CA'
        ? terminal('4B-F-starved', mm, true)
        : 0.5 * (x + y)
  return (sat * fed + (1 - sat) * fasting) / ref
}
const labels = [
  'LgAG2',
  'LgLG4',
  'LB3b',
  'LB3c',
  'GNG353',
  'GNG468',
  'GNG588',
  'GNG143',
  'GNG108',
  'GNG232',
  'GNG241',
  'MN9',
  'MN4a',
  'MN4b',
  'MN6',
  'MN7',
  'MN8',
]
export class SweetAfferents {
  constructor({
    map = 0,
    phase = 0,
    cuts = [],
    mode = 'current',
    state = 'physiology',
    recovery = 120,
    adapt = true,
    load = false,
    dep = false,
  } = {}) {
    if (!['current', 'events'].includes(mode) || !['physiology', 'off', 'DN', 'CA'].includes(state))
      throw Error('感受器参数')
    this.opts = { mode, state, adapt, recovery }
    const g = view(cuts)
    this.original = g.sign
    this.brain = new NerveCord({ ...g, sign: g.sign.slice() }, 0.275, load ? 2000 : Infinity, dep ? 0.15 : 0)
    this.foot = fibers[map % fibers.length]
    this.rank = new Float64Array(this.foot.length + sugar.length)
    this.sensory = [...this.foot.map((z) => z[0]), ...sugar]
    for (const i of this.sensory) if (!g.sensory[i] || g.motor[i]) throw Error('改变了非受器')
    this.phase = Float64Array.from(this.sensory, (i) => (g.ids[i] * 0.61803398875 + phase) % 1)
    this.exposure = [0, 0]
    this.hz = [0, 0]
    this.weights = [1, 1]
    this.records = labels.map((k) => [k, type(k)])
    this.steps = 0
    this.spikes = new Uint8Array(g.n)
    this.muscle = new Float64Array(effectors.length)
    this.counts = {}
    this.total = 0
  }
  sample(legs, lips, nutritional, cut = {}) {
    const g = this.brain.graph
    const { state, adapt, recovery } = this.opts
    for (let i = 0; i < 2; i++) {
      const mm = cut.taste || cut.labellar ? 0 : lips[i]
      this.hz[i] = initialHz(mm) * (adapt ? phasic(mm, this.exposure[i]) : 1)
      this.weights[i] = ratio(mm, nutritional, state)
      if (mm > 0) this.exposure[i] = min(7, this.exposure[i] + 0.01)
      else this.exposure[i] *= exp((-0.01 * log(20)) / recovery)
    }
    let k = 0
    for (const [i, b, j, hz] of this.foot) {
      const off = cut.tarsus || cut.taste || cut[types[i]] || (types[i] === 'LgAG2' ? cut.atGRN : cut.stGRN)
      this.rank[k++] = off ? 0 : hz * clamp(legs[5 * b + j - 1] / 100)
    }
    for (const i of sugar) {
      const h = side(i) === 'L' ? 0 : 1
      g.sign[i] = this.original[i] * this.weights[h]
      this.rank[k++] = cut[types[i]] ? 0 : this.hz[h]
    }
    if (this.opts.mode === 'events') this.events()
    else this.tonic()
    this.steps++
    for (const [t, group] of this.records) {
      let all = 0
      for (const j of group) all += this.spikes[j]
      this.counts[t] = all
    }
    // Integrate actual efferent spikes over 10 ms with the same 20 ms
    // response time as the older muscle assembly. One impulse per step is
    // the normalization, not a threshold and not a behavioral target.
    for (let i = 0; i < effectors.length; i++) {
      const k = effectors[i]
      const demand = cut[types[k]] ? 0 : clamp(this.spikes[k])
      this.muscle[i] += -expm1(-0.01 / 0.02) * (demand - this.muscle[i])
    }
  }
  tonic() {
    const n = this.brain
    for (let k = 0; k < this.rank.length; k++) n.inject(this.sensory[k], current(this.rank[k]))
    n.advance(100)
    this.spikes.set(n.spikes)
    this.total = n.fired
  }
  events() {
    const n = this.brain
    const amp = receptorCurrent(0.001)
    this.spikes.fill(0)
    this.total = 0
    for (let step = 0; step < 10; step++) {
      for (let k = 0; k < this.rank.length; k++) {
        this.phase[k] += this.rank[k] * 0.001
        const on = this.phase[k] >= 1
        if (on) this.phase[k]--
        n.inject(this.sensory[k], on ? amp : 0)
      }
      this.total += n.advance(10)
      for (let j = 0; j < n.nEmitted; j++) {
        const i = n.emitted[j]
        this.spikes[i] += n.spikes[i]
      }
    }
  }
}
