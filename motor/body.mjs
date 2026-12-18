// Mechanical plant. All lengths in mm, time in s, forces in µN, mass in mg.
// It receives tarsal strokes, jump-muscle innervation and IFM spikes.
// It has no access to sensory values, scene names, behaviour labels or targets.
import { clip, vec, positive } from './connect.mjs'
import { family, hingeSynergy } from './flight.mjs'
const { sin, cos, atan2, PI, exp, hypot, sqrt, abs, max, min, tanh } = Math
const mass = 0.98462147,
  g = 9810,
  airDensity = 1.28
// FlyBody wing-fluid ellipse (cm converted to mm), and FlySuite reference stroke.
const area = PI * 0.551 * 1.14
const moment2 = 0.263 ** 2 + 1.48 ** 2 + 0.289 ** 2 + 1.14 ** 2 / 4
const amplitude = 2.247772 / 2
const liftCoefficient = 1.23 // effective, includes unmodelled wing rotation
const liftFactor = 0.25 * airDensity * area * moment2 * (2 * PI * 0.001 * amplitude) ** 2 * liftCoefficient
const tauCa = 0.155,
  dc = exp(-0.001 / tauCa)
const spikeKeys = Array.from({ length: 10 }, (_, i) => 'spike' + i)
const feet = ['t1L', 't1R', 't2L', 't2R', 't3L', 't3R']
const count = [5, 7, 5, 7]
export class Thorax {
  constructor() {
    this.calcium = vec(24)
    this.groups = vec(4)
    this.x = 0
    this.v = 0
    this.stroke = 0
    this.frequency = 0
    this.left = 0
    this.right = 0
    this.fl = 0
    this.fr = 0
    this.beats = 0
    this.spring = 1
    this.tension = 0
    this.lift = 0
    this.moment = 0
    this.vx = 0
    this.vy = 0
    this.rot = 0
    this.pitch = 0
    this.legWork = 0
    this.forward = 0
    this.strain = 0
    this.impact = 0
  }
  millisecond(mask, u, rho, cut, thermalFrequency = 1) {
    const { calcium, groups } = this
    groups.fill(0)
    for (let i = 0; i < 24; i++) {
      calcium[i] = calcium[i] * dc + ((mask >> i) & 1)
      groups[family[i]] += calcium[i]
    }
    for (let k = 0; k < 4; k++) groups[k] /= count[k]
    const dlm = 0.5 * (groups[0] + groups[2]),
      dvm = 0.5 * (groups[1] + groups[3])
    // Coactivation permits a stretch-activated resonant cycle. This reduced
    // negative-damping oscillator is not a molecular muscle model. A DLM/DVM
    // imbalance perturbs the thorax, without prescribing phase or wing strokes.
    const active = cut.stretch ? 0 : sqrt(dlm * dvm)
    // Effective transmission of contractile work to the thoracic oscillation.
    // Contact-related damping changes the amplitude, never the root pose.
    const readiness = (1 - exp(-3.1 * active)) * exp(-6 * (u.wingBrake || 0))
    // Bilateral pleurosternal recruitment stiffens the thorax in this
    // approximation. Both the sign and magnitude of this gain are hypotheses.
    const stiffness = 0.5 * ((u.ps1L || 0) + (u.ps1R || 0)) - 0.55
    const natural = (187 + (32 + stiffness * 54) * readiness) * thermalFrequency
    const angle = 2 * PI * natural * 0.001
    const co = cos(angle),
      si = sin(angle)
    // Exact rotation for the passive oscillator, split from active damping.
    const e = this.x * this.x + this.v * this.v
    const v = this.v * exp(0.29 * (1.34 * readiness - 0.18 - e)) + 0.022 * tanh((dlm - dvm) * 3)
    const x = this.x
    this.x = co * x + si * v
    this.v = co * v - si * x
    const stroke = hypot(this.x, this.v)
    this.stroke = stroke
    this.frequency = stroke > 0.01 ? natural : 0
    this.beats += this.frequency * 0.001
    const l = this.modulation(u, 0),
      r = this.modulation(u, 1)
    this.left = stroke * l
    this.right = stroke * r
    const k = liftFactor * natural * natural * rho
    this.fl = k * this.left ** 2
    this.fr = k * this.right ** 2
  }
  modulation(u, i) {
    const side = i ? 'R' : 'L'
    const b1 = u['b1' + side] || 0,
      b2 = u['b2' + side] || 0,
      b3 = u['b3' + side] || 0
    const i1 = u['i1' + side] || 0,
      i2 = u['i2' + side] || 0
    const ps = u['ps1' + side] || 0,
      tp = u['tp2' + side] || 0
    // Effective wing-hinge synergy. The muscle coefficients are estimates.
    return clip(hingeSynergy(1.265, b1, b2, b3, i1, i2, ps, tp), 0.45, 1.36)
  }
  step(a, u, cut, wind = 0, floor = 0, windY = 0) {
    let l = 0,
      r = 0,
      effort = 0
    for (let j = 0; j < 6; j++) {
      const pressure = u[feet[j]] || 0
      effort += abs(pressure)
      if (j % 2) r += pressure / 3
      else l += pressure / 3
    }
    this.legWork = clip(effort / 75)
    this.forward = (l + r) * 0.5
    const radius = 0.92
    const contactMoment = (r - l) / (2 * radius)
    const density = cut.noAir ? 0 : 1
    const tension = 0.5 * ((u.ttmL || 0) + (u.ttmR || 0))
    let impulse = 0,
      total = 0,
      diff = 0
    this.impact = 0
    for (let t = 0; t < 10; t++) {
      const onFloor = a.z <= floor + 1e-7
      // A loaded middle leg can release extension work once, then must re-load.
      // No repeated jumps from constant depolarization. Impulse is not wing lift.
      const rise = positive(tension - this.tension)
      this.tension += 0.25 * (tension - this.tension)
      const loaded = clip(1 - (a.z - floor) / 0.46)
      const extension = min(this.spring, rise * 0.37) * loaded
      if (onFloor) this.spring += 0.006 * (1 - tension - this.spring)
      this.spring = max(0, this.spring - extension)
      impulse += extension
      a.vz += extension * 218
      this.millisecond(u[spikeKeys[t]] || 0, u, density, cut)
      const vertical = (this.fl + this.fr) * cos(0.057 - this.pitch)
      total += vertical
      diff += this.fr - this.fl
      const acc = (vertical * 1000) / mass - g
      // Linearized aerodynamic drag for this small arena, implicit Euler.
      a.vz = (a.vz + acc * 0.001) / (1 + 0.001 * density * (14 + 54 * this.stroke))
      a.z += a.vz * 0.001
      if (a.z <= floor) {
        this.impact = max(this.impact, -a.vz)
        a.z = floor
        a.vz = max(0, a.vz)
      }
    }
    this.lift = total * 0.1
    this.moment = diff * 0.1
    const support = clip((floor + 0.12 - a.z) / 0.12)
    // Integrated forward force and yaw couple. Linear damping is an effective
    // substitute for flapping counter-torque and compliant tarsal slip.
    const traction = 33 * support
    const drag = 16 * density * clip(this.stroke)
    // Bilateral stroke-plane change pitches the body up when both steering
    // modules are recruited. Forward acceleration is a component of wing force.
    const fore = 0.5 * ((u.b1L || 0) + (u.b1R || 0)),
      rear = 0.5 * ((u.b2L || 0) + (u.b2R || 0))
    this.pitch += 0.36 * (clip(0.175 * (fore + rear - 1.23), -0.014, 0.072) - this.pitch)
    const force = (Math.tan(0.057 - this.pitch) * this.lift * 1000) / mass
    const vv = 1 / (1 + 0.01 * (traction + drag))
    const ca = cos(a.yaw),
      sa = sin(a.yaw)
    const ax = force + traction * this.forward
    // Coxa orientation at extension sets the horizontal component of the
    // ground impulse. No direct position or speed command enters the plant.
    const leap = impulse * 218 * 0.5 * ((u.coxaL || 0) + (u.coxaR || 0))
    this.vx = (this.vx + ca * leap + 0.01 * (ca * ax + drag * wind)) * vv
    this.vy = (this.vy + sa * leap + 0.01 * (sa * ax + drag * windY)) * vv
    this.rot =
      (this.rot + 0.01 * (traction * contactMoment + 116 * this.moment)) /
      (1 + 0.01 * (traction + 19 * density * this.stroke))
    a.turn = this.rot
    a.yaw = atan2(sin(a.yaw + 0.01 * a.turn), cos(a.yaw + 0.01 * a.turn))
    a.speed = hypot(this.vx, this.vy)
    a.x += this.vx * 0.01
    a.y += this.vy * 0.01
    this.strain = impulse
  }
}
export function tarsal(u, legs) {
  u.coxaL = legs.lean[0]
  u.coxaR = legs.lean[1]
  for (let j = 0; j < 6; j++) u[feet[j]] = legs.impulse[j]
}
