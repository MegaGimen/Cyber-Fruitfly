// Supplement to the original long-duration model. Scene identity, reward,
// altitude, contact success, elapsed time and the grader are not inputs.
import { Flight } from '../motor/flight.mjs'
import { Initiation } from '../motor/initiation.mjs'
import { ThoraxTransfer } from '../habitat/thorax.mjs'
import { mean, clip } from '../motor/connect.mjs'
import { projectors } from '../motor/subgraph.mjs'
import data from './columns.json' with { type: 'json' }
const { min, max, exp, expm1, log, tanh } = Math
const { P, vec } = projectors(data)
// Global illumination is spatially uniform. Pre-project unit L3 drive;
// scaling after this linear summation is exact. Rectify each Tm9 separately.
const coefficients = vec('Tm9')
P['L3>Tm9'](vec('L3').fill(1), coefficients)
const divisor = mean(coefficients)
const response = Float64Array.from({ length: 101 }, (_, j) => {
  let sum = 0
  for (const w of coefficients) sum += max(0, tanh((j * 0.01 * w) / divisor))
  return sum / coefficients.length
})
const maximum = response[100]
const constant = log(15) / 17
class LightSensor {
  constructor(env) {
    this.env = env
    this.stamp = env.ms
    this.l3 = this.tm9 = this.contrastLoss = 0
  }
  sample(cut) {
    const dt = (this.env.ms - this.stamp) / 1000
    this.stamp = this.env.ms
    const light = clip(this.env.light ?? 1)
    const u = cut.L3 ? 0 : 1 - light
    this.l3 += -expm1(-dt / 0.017) * (u - this.l3)
    const x = 100 * this.l3,
      k = Math.min(99, Math.floor(x)),
      t = x - k
    const relay = cut.Tm9 ? 0 : ((1 - t) * response[k] + t * response[k + 1]) / maximum
    this.tm9 += -expm1(-dt / 0.012) * (relay - this.tm9)
    this.contrastLoss = 1 - light
    return this.tm9
  }
}
export class SensorThorax extends ThoraxTransfer {
  feedback(a, s, cut) {
    super.feedback(a, s, cut)
    s.dim = this.brightness.sample(cut)
  }
}
// Effective input to OA recruitment. Its site and gain are hypotheses.
// The existing OA -> takeoff network, leg and wing dynamics stay intact.
class LowLightInitiation extends Initiation {
  afferents(b, s, cut) {
    const saved = this.threshold
    this.threshold += cut.illuminationGate ? 0 : this.dimGain * constant * s.dim
    super.afferents(b, s, cut)
    this.threshold = saved
  }
}
export class LowLightFlight extends Flight {
  afferents(s, legs, cut) {
    super.afferents(s, legs, cut)
    // Candidate net current to the four landing DNs during flight,
    // multiplied by hinge and unloading signals. Not an instruction
    // to move the tarsi; those depend on the downstream projections.
    const signal = clip(this.unloaded * 1.6) * s.dim
    this.dimmer += 0.4 * (signal - this.dimmer)
    const x = cut.landing || cut.duskLeg ? 0 : this.dimLeg * max(0, this.dimmer - 0.18)
    if (x > 0) {
      const g = -expm1(-x)
      for (let j = 0; j < this.land.length; j++) this.land[j] += (1 - this.land[j]) * g
      this.reach = mean(this.land)
    }
  }
  recruit(b, s, cut) {
    // A missing motion signal is not downward retinal slip. Preserve
    // the separate baseline wing-strain feedback.
    super.recruit(b, s, cut.blind && !cut.legacyLift ? this.noContrast : cut)
  }
}
export function attach(w, { gain = 1, leg = 0.5 } = {}) {
  for (const a of w.flies) {
    const f = a.brain
    a.thorax = Object.assign(new SensorThorax(), a.thorax, { brightness: new LightSensor(w) })
    f.environment.flight = Object.assign(new LowLightInitiation(), f.environment.flight, { dimGain: gain })
    f.wings = Object.assign(new LowLightFlight(), f.wings, {
      dimmer: 0,
      dimLeg: leg,
      noContrast: { ...w.dark, flowLift: true },
    })
  }
  return w
}
