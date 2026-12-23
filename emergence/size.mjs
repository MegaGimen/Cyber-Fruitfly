// Empirical dimensions of a developing wing. No stimulus, motor command or
// behavioral label is generated from age. All public lengths are in mm and s.
import source from './curves.json' with { type: 'json' }
import disk from '../wake/geometry.json' with { type: 'json' }
import { sensitivity } from '../physiology/vital.mjs'
export const last = Math.max(...source.minutes) * 60
export const reference = source
// Interpolate the unfolded size from the recorded end-to-end extension.
export function lengthRatio(curve, secondsToEnd) {
  if (secondsToEnd <= 0) return 1
  const t = -secondsToEnd
  let i = 0
  while (curve[i][0] < t) i++
  if (!i) return curve[0][1]
  const [x, y] = curve[i - 1],
    [u, v] = curve[i]
  return y + (v - y) * ((t - x) / (u - x))
}
export function lead(curve, alignment) {
  if (alignment === 'end') return 0
  if (alignment === 'start') return -curve[0][0]
  if (alignment !== 'half') throw Error('未知翅长对时方式')
  const middle = (curve[0][1] + 1) / 2
  const j = curve.findIndex((q) => q[1] >= middle)
  const [x, y] = curve[j - 1],
    [u, v] = curve[j]
  return -(x + ((u - x) * (middle - y)) / (v - y))
}
export class WingExpansion {
  constructor(seed, index, { alignment = 'end', fixedArea = false, record = null, shape = null } = {}) {
    // Use disjoint keyed quantiles. Do not consume life-history or CNS noise.
    this.record = record ?? Math.floor(sensitivity(seed ^ 0x337ab16a, index) * source.minutes.length)
    this.shape = shape ?? Math.floor(sensitivity(seed ^ 0x87b99f03, index) * source.curves.length)
    this.we = source.minutes[this.record] * 60
    const curve = source.curves[this.shape]
    this.end = this.we + lead(curve, alignment)
    this.fixedArea = fixedArea
    this.update(0)
  }
  update(age) {
    const r = lengthRatio(source.curves[this.shape], this.end - age)
    this.r = r
    this.area = this.fixedArea ? 1 : r * r
    this.force = this.area * r * r
    this.torque = this.force * r
  }
  sweep(fn, w, a, dt, cut) {
    this.update(a.age)
    if (this.r === 1) return fn(w, a, dt, cut)
    // Compare distances with the actual radius swept from the hinge.
    const p = a.body
    const amplitude = p.stroke
    p.stroke = Math.min(1, amplitude) * this.r
    try {
      return fn(w, a, dt, cut)
    } finally {
      p.stroke = amplitude
    }
  }
  integrate(a, world, dt) {
    const t = a.thorax
    // Radial speed is linear in r. Aerodynamic force depends on velocity
    // squared and exposed area. The turning moment has an extra lever arm.
    this.fullForce = t.force
    this.fullMoment = t.moment
    t.force *= this.force
    this.isolated = t.force
    t.moment *= this.torque
    const p = a.body
    const amplitude = p.stroke
    // Only the translational, vertical and rotational resistance terms
    // in the mechanical integrator read this effective stroke.
    p.stroke = amplitude * this.area
    try {
      a.mech.integrate(a, a.drive, world.env, world.limits, world.boxes, dt)
    } finally {
      p.stroke = amplitude
    }
  }
}

// GroundFlow's reference disk has a fixed radius R. Transform only its
// height/R, |relative wind|/R and density*area arguments for radius r R.
// Keep the actual vertical velocity in both the power cap and work ledger.
// These local values never reach a weather sensor or the body integrator.
export function deployDisk(field) {
  const step = field.step
  const frame = {},
    relative = {}
  field.step = function (a, env, dt, cut) {
    const r = a.deployment.r
    if (r === 1) return step.call(this, a, env, dt, cut)
    frame.body = a.body
    frame.thorax = a.thorax
    frame.z = (a.z + disk.COMproxyMM) / r - disk.COMproxyMM
    frame.vz = a.vz
    relative.rho = env.rho * r * r
    relative.windX = a.body.vx - (a.body.vx - env.windX) / r
    relative.windY = a.body.vy - (a.body.vy - env.windY) / r
    relative.windZ = a.vz - (a.vz - (env.windZ ?? 0)) / r
    return step.call(this, frame, relative, dt, cut)
  }
}
