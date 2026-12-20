// Two carrier concentrations are expanded to the 37 measured DoOR
// channels. The codebook contains sensory tuning only, never a value, side,
// reward or choice. All flies own their KC traces and 2,725 efficacies.
import { Memory, encode, receptor, silence, branches } from './memory.mjs'
import { odors } from './experience.mjs'
const { min, max, exp, tanh, round, abs } = Math
const profiles = odors.map(receptor)
const bins = 128,
  cache = new Map()
function profile(a, b) {
  const c = a + b
  if (c <= 1e-5) return [silence, 0]
  // Approximate concentration normalization at the projection neurons.
  // Normalize the blend before the common, saturating intensity gain.
  const i = round((b / c) * bins)
  if (!cache.has(i)) {
    const r = profiles[0].map((x, k) => x * (1 - i / bins) + (profiles[1][k] * i) / bins)
    cache.set(i, encode(r))
  }
  return [cache.get(i), min(1, (1.15 * c) / (0.15 + c))]
}
const baseline = new Memory()
const template = (vector, scale, out) => {
  for (let i = 0; i < out.length; i++) out[i] = vector[i] * scale
}
export class Forager {
  constructor() {
    this.mb = new Memory()
    this.elapsed =
      this.rewardIntegral =
      this.age =
      this.trace =
      this.value =
      this.lateral =
      this.changed =
      this.feedback =
      this.signed =
        0
    this.decay = 0
    this.input = new Float64Array(silence.length)
    this.kc = new Float64Array(silence.length)
    this.reward = this.writes = 0
  }
  read(x, cut = {}) {
    const [v, g] = profile(...x)
    template(v, g, this.input)
    return this.mb.read(this.input, cut).value
  }
  probe(i, cut = {}) {
    return this.read(i === 0 ? [1, 0] : [0, 1], cut)
  }
  sense(s, dt, cut = {}) {
    const mb = this.mb
    const reward = min(1, max(0, s.ingestedSugar ?? 0))
    this.elapsed += dt
    this.age += dt
    this.decay += dt
    this.rewardIntegral += dt * reward
    // A slow component of short-term recovery. The time constant is an
    // extrapolation to appetitive compartments, not a measurement there.
    if (this.decay >= 5) {
      const factor = exp(-this.decay / 600)
      this.decay = 0
      if (!cut.frozen && !cut.recovery) {
        for (const row of mb.g) for (let k = 0; k < row.length; k++) row[k] = 1 - (1 - row[k]) * factor
      }
      this.changed = mb.changes().reduce((a, r) => a + r.n, 0)
    }
    if (this.elapsed < 0.05 - 1e-9) return cut.smell || cut.read ? 0 : this.signed
    const step = this.elapsed
    this.elapsed = 0
    const sugar = this.rewardIntegral / step
    this.rewardIntegral = 0
    const l = s.odorL,
      r = s.odorR
    const a = cut.smell ? 0 : 0.5 * (l[0] + r[0]),
      b = cut.smell ? 0 : 0.5 * (l[1] + r[1])
    const [v, g] = profile(a, b)
    // Last odor can be reinforced even if it has gone. Stop expensive
    // updates only after traces have decayed below numerical relevance.
    this.trace = max(g, this.trace * exp(-step / 0.35))
    const idle = this.trace < 1e-9 && sugar < 1e-9 && abs(this.feedback) < 1e-9
    this.reward = sugar
    if (!idle) {
      template(v, g, this.kc)
      const expected = mb.read(this.kc).value - baseline.read(this.kc).value
      // The comparator is a modeling assumption. Subtract a naive readout
      // so odor without experience cannot condition the fly by itself.
      const error = sugar - (cut.omission ? 0 : this.feedback)
      this.feedback += -Math.expm1(-step / 0.3) * (expected - this.feedback)
      this.value = expected
      mb.tick(this.kc, max(0, error), max(0, -error), step, { ...cut, feedback: true })
      this.writes += +(!cut.frozen && this.trace > 1e-5 && (mb.ppl > 1e-8 || mb.pam > 1e-8))
    } else {
      this.feedback = mb.expect = this.value = mb.ppl = mb.pam = 0
    }
    const contrast = cut.smell || cut.read || !g ? 0 : this.read(l, cut) - this.read(r, cut)
    this.lateral += -Math.expm1(-step / 0.065) * (contrast - this.lateral)
    this.signed = tanh(29 * this.lateral)
    return cut.smell || cut.read ? 0 : this.signed
  }
}
