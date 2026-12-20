// Hypothesis: a fraction of pressure recovery is accompanied by a
// perturbation of the air sampled by the antennae. This never passes a
// distance to the fly. The identity of the substrate is not a stimulus.
import { RelativeFlow } from '../night/model/wind.mjs'
import geom from './geometry.json' with { type: 'json' }
import { install } from './field.mjs'
const { sqrt, PI, max, expm1 } = Math
const area = PI * geom.effectiveMM ** 2
export function induced(wing, body, rho) {
  if (!(wing > 0 && body > 0 && rho > 0)) return 0
  // Velocity change equivalent to the recovered pressure drop on a disk.
  // The absolute velocity field at a fly's arista is not known.
  return (1000 * (sqrt(wing + body) - sqrt(wing))) / sqrt(2 * rho * area)
}
class GustSensor extends RelativeFlow {
  sense(a, env, s, cut) {
    const field = a.mech.floorField
    const p = this.reflection
    const rise = induced(field.wingForce, field.bodyForce, env.rho)
    const dt = s.epochSeconds
    const delta = rise - (p.adapt ? this.average : 0)
    this.average += -expm1(-dt / 0.5) * (rise - this.average)
    const up = cut.surfaceWind ? 0 : (p.gain ?? 1) * delta
    this.perturbation = up
    this.peak = max(this.peak, up)
    if (!up) return super.sense(a, env, s, cut)
    const local = Object.create(env)
    local.windZ = (env.windZ ?? 0) + up
    super.sense(a, local, s, cut)
  }
}
export function couple(w, params = {}) {
  install(w, params)
  for (const a of w.flies) {
    const o = a.thorax.airflow
    Object.assign(Object.setPrototypeOf(o, GustSensor.prototype), {
      reflection: params.reflection ?? {},
      average: 0,
      peak: 0,
      perturbation: 0,
    })
  }
  return w
}
