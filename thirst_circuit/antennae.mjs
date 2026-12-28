// Use the same DoOR profiles, temporal credit and KC -> MBON plasticity
// as the archived Forager, retaining separate antennae up to the KC dendrites.
// A read returns a KC input vector in m.input. Do not use the old signed
// value as a turn command. Only compartmental activity leaves this layer.
import { Memory } from '../learning/memory.mjs'
import { Forager } from '../learning/forager.mjs'
import db from './direction.json' with { type: 'json' }
const { min, max, abs, exp, expm1 } = Math
const baseline = new Memory()
const fraction = Float64Array.from(db.kcLeft)
function sample(s, dt, cut = {}) {
  const ant = this.antennae,
    mb = this.mb
  this.elapsed += dt
  this.age += dt
  this.decay += dt
  this.rewardIntegral += dt * min(1, max(0, s.ingestedSugar ?? 0))
  if (this.decay >= 5) {
    const factor = exp(-this.decay / 600)
    this.decay = 0
    if (!cut.frozen && !cut.recovery)
      for (const row of mb.g) for (let k = 0; k < row.length; k++) row[k] = 1 - (1 - row[k]) * factor
    this.changed = mb.changes().reduce((sum, r) => sum + r.n, 0)
  }
  if (this.elapsed < 0.05 - 1e-9) return 0
  const step = this.elapsed,
    sugar = this.rewardIntegral / step
  this.elapsed = this.rewardIntegral = 0
  const l = s.odorL,
    r = s.odorR
  const a = cut.smell ? 0 : 0.5 * (l[0] + r[0]),
    b = cut.smell ? 0 : 0.5 * (l[1] + r[1])
  const g = a + b <= 1e-5 ? 0 : min(1, (1.15 * (a + b)) / (0.15 + a + b))
  this.trace = max(g, this.trace * exp(-step / 0.35))
  this.reward = sugar
  if (this.trace < 1e-9 && sugar < 1e-9 && abs(this.feedback) < 1e-9) {
    if (ant.active) {
      ant.common.fill(0)
      this.kc.fill(0)
      ant.generation++
    }
    ant.active = false
    this.feedback = mb.expect = this.value = mb.ppl = mb.pam = 0
    return 0
  }
  ant.active = true
  if (g) {
    Forager.prototype.read.call(this, [a, b])
    ant.common.set(this.input)
    Forager.prototype.read.call(this, l)
    this.kc.set(this.input)
    Forager.prototype.read.call(this, r)
    for (let i = 0; i < this.kc.length; i++)
      this.kc[i] = fraction[i] * this.kc[i] + (1 - fraction[i]) * this.input[i]
  } else {
    ant.common.fill(0)
    this.kc.fill(0)
  }
  ant.generation++
  const expected = mb.read(this.kc).value - baseline.read(this.kc).value
  const error = sugar - (cut.omission ? 0 : this.feedback)
  this.feedback += -expm1(-step / 0.3) * (expected - this.feedback)
  this.value = expected
  mb.tick(this.kc, max(0, error), max(0, -error), step, { ...cut, feedback: true })
  this.writes += +(!cut.frozen && this.trace > 1e-5 && (mb.ppl > 1e-8 || mb.pam > 1e-8))
  return 0
}
export function bindAntennae(m) {
  if (!m) return
  m.antennae ??= { common: new Float64Array(fraction.length), generation: 0, active: false }
  m.sense = sample
}
export function unbindAntennae(m) {
  if (m) delete m.sense
}
