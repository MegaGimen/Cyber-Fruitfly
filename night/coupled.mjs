// Stateful implementation for long simulations. Extra wing-root feedback
// acts on hinge excursion, downstream of the motor spikes. The oscillator,
// signed contact counts and elementary muscle gains are not re-fitted here.
import { attachBlank } from './model/blank.mjs'
import { WingImpact } from './model/impact.mjs'
import { RelativeFlow } from './model/wind.mjs'
import { SensorThorax, LowLightFlight } from './vision.mjs'
import { PressureRoute } from './model/strain.mjs'
import { powerStep, characteristic } from './model/power.mjs'
import { Thorax } from '../motor/body.mjs'
import { clip } from '../motor/connect.mjs'
import matched from '../results/night/currents.json' with { type: 'json' }
const { sqrt, abs, expm1, min, max } = Math
const weight = 0.98462147 * 9.81
const amplitude = 2.247772 // radians, peak to peak
export const middle = sqrt(matched.gains[2])
// Existing joint preparation uses the same upper limit (relative to
// the nominal wing excursion). Never increase an already excessive stroke.
class LoadedBody extends Thorax {
  modulation(u, i) {
    const baseline = super.modulation(u, i)
    if (this.excursion === 1) return baseline
    const remaining = max(1, 1.34 / max(0.01, this.stroke * baseline))
    return baseline * min(remaining, this.excursion)
  }
}
class FlightSensors extends SensorThorax {
  feedback(a, s, cut) {
    const w = this.brightness.env
    const dt = (s.epochSeconds = 0.001 * (w.ms - this.brightness.stamp))
    super.feedback(a, s, cut)
    this.airflow.sense(a, w.env, s, cut)
    const p = this.options
    if (!p.sweep) return
    const m = a.body
    // Mean absolute angular speed over a cycle of the moving wing.
    const speed = s.sweepSpeed
    speed[0] = abs(2 * amplitude * m.left * m.frequency)
    speed[1] = abs(2 * amplitude * m.right * m.frequency)
    // Hypothetical shared strain estimate at the two wing roots.
    // Input is last cycle's averaged load before body-axis projection,
    // not vertical velocity, altitude or the outside collision history.
    const cue = max(0, this.force / weight)
    this.filtered += -expm1(-dt / p.tau) * (cue - this.filtered)
    s.sweepLoad = max(0.02, this.filtered)
  }
  activate(a, u, dt, cut) {
    const w = this.brightness.env,
      p = this.options
    a.mechanical.step(w, a, dt, p, cut)
    const f = a.brain.wings
    const signal = p.sweep ? (p.global ? 1 : this.brightness.tm9) * clip(f.unloaded) * p.sweep : 0
    const ratio = 1 + signal * (f.sweepGain - 1)
    a.body.excursion = ratio
    a.physical.sweepGain = ratio
    this.maxGain = max(this.maxGain, ratio)
    this.integratedGain += dt * (ratio - 1)
    super.activate(a, u, dt, cut)
  }
}
export class FlightWithSense extends LowLightFlight {
  afferents(s, legs, cut) {
    const light = s.dim
    this.delay += -expm1(-s.epochSeconds / 0.05) * (light - this.delay)
    s.dim = this.delay
    super.afferents(s, legs, cut)
    s.dim = light
  }
  recruit(b, s, cut) {
    super.recruit(b, s, cut)
    if (this.strainRoute) powerStep(this.strainRoute, this, this.source, s, cut)
  }
}
export function coupled(w, input = {}) {
  const params = { gain: 0.5, windGain: middle, sweep: 1, tau: 0.025, ...input }
  if (params.antenna != null || !Number.isFinite(params.tau) || !(params.tau > 0))
    throw Error('invalid sensory preparation')
  attachBlank(w, params)
  for (const a of w.flies) {
    const t = Object.assign(Object.setPrototypeOf(a.thorax, FlightSensors.prototype), {
      airflow: new RelativeFlow(params),
      options: params,
      filtered: 0,
      maxGain: 1,
      integratedGain: 0,
    })
    const f = Object.assign(Object.setPrototypeOf(a.brain.wings, FlightWithSense.prototype), {
      source: t,
      delay: 0,
    })
    a.mechanical = new WingImpact()
    if (params.pressure) {
      const o = (a.strainRoute = f.strainRoute = new PressureRoute())
      o.reference = params.scale ?? characteristic
    }
    if (params.sweep) a.stimulus.sweepSpeed = new Float64Array(2)
    Object.setPrototypeOf(a.body, LoadedBody.prototype)
    a.body.excursion = 1
  }
  return w
}
