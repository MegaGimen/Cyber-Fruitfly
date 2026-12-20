// A reduced ground-effect sensitivity study. No contact, flight-state,
// clearance or outcome is passed to a descending neuron. The pressure
// on the body is kept separate from the force on the two wings.
import table from './geometry.json' with { type: 'json' }
import { Mechanics } from '../habitat/mechanics.mjs'
import { opponent } from '../night/model/opponent.mjs'
const { min, max, hypot, cos, sin, atan2, sqrt, exp, expm1, abs, PI } = Math
const { reference: ref, secondary, effectiveMM: R, COMproxyMM } = table
const area = PI * R * R
const clamp = (x) => max(0, min(1, x))
// Point-source spreading and a finite-disk alternative are interpolants
// only. Clamp within the two independently published P1 height limits.
const profile = (height, disk) => (disk ? 1 / (1 + height * height) : 1 / (height * height))
export function influence(h, disk = false) {
  const lower = profile(ref.far, disk)
  const upper = profile(ref.near, disk)
  return clamp((profile(max(ref.near, h), disk) - lower) / (upper - lower))
}
// Mechanical distances and relative advection enter this field only.
export class GroundFlow {
  constructor(p = {}) {
    const point = p.secondary ? secondary : ref
    this.body = p.removeBody ? 0 : point.total - point.wing
    this.wing = p.removeWing ? 0 : point.wing - 1
    this.limit = 0
    this.disk = !!p.disk
    this.cycles = p.cycles ?? ref.settled / 3
    this.wake = 0
    this.wingForce = this.bodyForce = this.applied = 0
    this.workNJ = this.returnedNJ = this.lostNJ = this.maxExtra = this.seconds = 0
    this.saturations = 0
  }
  step(a, env, dt, cut) {
    const body = a.body,
      t = a.thorax
    const F = t.force
    this.wingForce = this.applied = F
    this.bodyForce = 0
    const relative = (a.z + COMproxyMM) / R
    const envelope = influence(relative, this.disk)
    if (!envelope && !this.wake) return
    // Advection out of the wing disk, in inverse seconds. Model the
    // floor only. Raised surfaces and finite edges are not infinite planes.
    const adv = hypot(body.vx - env.windX, body.vy - env.windY, a.vz - (env.windZ ?? 0)) / R
    const active = F > 0 && body.frequency > 0
    const rate = active ? body.frequency / this.cycles : 0
    const total = rate + adv + (active ? 0 : ref.frequency / ref.settled)
    const steady = rate > 0 ? (envelope * rate) / total : 0
    this.wake += -expm1(-dt * total) * (steady - this.wake)
    if (this.wake < 1e-12) this.wake = 0
    if (cut.noGroundFlow || !active || !this.wake) return
    const z = F * cos(0.057 - body.pitch)
    const delta = this.wake * z * this.wing
    let support = this.wake * z * this.body
    // With a positive vertical speed, bound the recovered mechanical
    // power by the isolated disk's induced-power scale F sqrt(F/2 rho A).
    // µN, mm^2 and kg/m^3 give m/s under the square root.
    const induced = 1000 * sqrt(z / (2 * env.rho * area))
    let power = (delta + support) * a.vz
    if (power > z * induced) {
      support = max(0, (z * induced) / a.vz - delta)
      power = (delta + support) * a.vz
      this.saturations++
    }
    this.wingForce = F * (1 + this.wake * this.wing)
    this.bodyForce = support
    this.workNJ += dt * power
    this.returnedNJ += dt * max(0, power)
    this.lostNJ += dt * max(0, -power)
    this.maxExtra = max(this.maxExtra, support + delta)
    if (this.wake > 1e-5) this.seconds += dt
  }
}
// The old free-body integrator accepts one resultant with its tilt.
// Supply a virtual *force frame* during this call. The animal's actual
// pitch is never set. Only this local view exposes a different tilt.
class OverFloor extends Mechanics {
  integrate(a, drive, env, limits, boxes, dt) {
    const t = a.thorax,
      p = a.body,
      q = this.floorField
    q.step(a, env, dt, this.tdt.cut)
    if (!q.bodyForce && q.wingForce === t.force) return super.integrate(a, drive, env, limits, boxes, dt)
    const angle = 0.057 - p.pitch
    const axial = sin(angle) * t.force
    const up = cos(angle) * q.wingForce + q.bodyForce
    const tilt = 0.057 - atan2(axial, up),
      total = hypot(axial, up)
    q.applied = total
    const body = new Proxy(p, { get: (v, k) => (k === 'pitch' ? tilt : v[k]) })
    const thorax = new Proxy(t, { get: (v, k) => (k === 'force' ? total : v[k]) })
    const frame = new Proxy(a, { get: (v, k) => (k === 'body' ? body : k === 'thorax' ? thorax : v[k]) })
    super.integrate(frame, drive, env, limits, boxes, dt)
    if (abs(this.wingForce - up) > 1e-7) throw Error('ground force resolution error')
    // Only the load borne by the wings reaches the wing-root signal.
    t.force = q.wingForce
  }
}
export function install(w, params = {}) {
  const { field = {}, neural = { multiplier: 0.5 } } = params
  opponent(w, neural)
  for (const a of w.flies) {
    Object.setPrototypeOf(a.mech, OverFloor.prototype)
    a.mech.floorField = new GroundFlow(field)
  }
  return w
}
