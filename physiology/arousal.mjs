// Spontaneous PPL1 input to dorsal fan-shaped body candidates. The
// stochastic input stream belongs to the individual, has no access to
// position, survival outcomes, food, locomotor plans or sleep labels.
import map from './ppl.json' with { type: 'json' }
const { exp, tanh, expm1, min, max } = Math
const trace = map.edges['ppl>fan']
const sources = map.groups.ppl,
  dest = map.groups.fan
// Approximate lambda in seconds, Fig 3c of 10.1038/s42003-021-01883-y.
// The paper estimates a behavioral hazard, not dopamine release rates.
export const intervals = { M: [650, 330], F: [830, 220] }
const level = (a, b, x) => a + (b - a) * x
export class Arousal {
  constructor(seed, sex = 'M') {
    this.seed = seed >>> 0
    this.sex = sex
    this.ppl = new Float64Array(sources.length)
    this.fan = new Float64Array(dest.length)
    this.input = 0
    this.pulses = 0
    this.gain = 0
    this.transient = 0
    this.relay = 0
    this.hazard = -Math.log(this.random())
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return (this.seed + 0.5) / 4294967296
  }
  step(seconds, light, cut = {}) {
    // Continuous-time noise. Integrated hazard is partition-invariant.
    // Poisson events excite cells, not motor commands.
    const d = intervals[this.sex]
    const hazard = seconds / level(d[0], d[1], light)
    this.hazard -= hazard
    while (this.hazard <= 0) {
      this.hazard -= Math.log(this.random())
      this.pulses++
      this.transient = 1
    }
    if (cut.tonicPPL) this.transient = 0
    this.transient *= exp(-seconds / 1.5)
    if (this.transient < 1e-12) {
      if (this.transient) {
        this.ppl.fill(0)
        this.fan.fill(0)
      }
      this.transient = 0
      this.gain = this.relay = 0
      return 0
    }
    const r = this.transient
    for (let j = 0; j < sources.length; j++) {
      this.ppl[j] = cut[map.cells[sources[j]][1]] ? 0 : r
    }
    const u = this.fan.fill(0)
    for (let k = 0; k < trace.length; k += 3) u[trace[k]] += trace[k + 2] * this.ppl[trace[k + 1]]
    let signal = 0
    for (let j = 0; j < u.length; j++) {
      u[j] = cut.Dop1R2 ? 0 : tanh(u[j] / 18)
      signal += u[j]
    }
    this.gain = signal / u.length
    this.relay = min(1, 1.25 * this.gain)
    return this.relay
  }
}
