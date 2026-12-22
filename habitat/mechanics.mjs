import { JumpMuscle } from '../motor/jump.mjs'
// Cycle-averaged actuator transfer. Input is bilateral descending activity.
// No source position or behavioral state enters the free-body mechanics.
import leg from './gait.json' with { type: 'json' }
import wing from './wing.json' with { type: 'json' }
const { min, max, abs, exp, sin, cos, atan2, hypot, tanh, ceil } = Math
const clip = (x, l = 0, h = 1) => min(h, max(l, x))
const mass = 0.98462147,
  gravity = 9810
export const radius = 0.86
function locate(xs, x) {
  let i = 0
  while (i < xs.length - 2 && x > xs[i + 1]) i++
  return i
}
function interpolate(out, x, y, xs, ys, table) {
  const i = locate(xs, x),
    j = locate(ys, y)
  const u = clip((x - xs[i]) / (xs[i + 1] - xs[i])),
    v = clip((y - ys[j]) / (ys[j + 1] - ys[j]))
  const l = table[i],
    r = table[i + 1]
  for (let k = 0; k < out.length; k++) {
    out[k] = (1 - u) * ((1 - v) * l[j][k] + v * l[j + 1][k]) + u * ((1 - v) * r[j][k] + v * r[j + 1][k])
  }
}
export class Mechanics {
  constructor(cut = {}) {
    this.tdt = new JumpMuscle(cut)
    this.limb = new Float64Array(5)
    this.air = new Float64Array(6)
    this.tension = this.energy = this.swing = this.strike = this.wallHits = 0
    this.closing = this.foot = this.hind = this.turnVelocity = 0
    this.tip = 0
    this.side = 0
    this.travel = 0
    this.timeAir = 0
    this.wingForce = 0
    this.lastImpact = 0
    this.hits = 0
    this.clearance = Infinity
    this.loaded = 1
  }
  integrate(a, drive, env, limits, boxes, dt) {
    const p = a.body,
      { limb, air } = this
    const contact = a.thorax ? this.foot : clip(1 - this.clearance / 0.15)
    const turn = tanh(drive.left - drive.right)
    interpolate(limb, drive.gait, turn, leg.advance, leg.steering, leg.data)
    // Quasi-static leg strength is separated from the instantaneous stance phase.
    const strength = drive.capacity
    const vx = (limb[0] + limb[1]) * 0.5 * strength * (1 - 2 * clip(3 * (drive.reverse ?? 0)))
    const moment = ((limb[1] - limb[0]) / 1.84) * strength
    this.swing = (this.swing + 2 * Math.PI * limb[3] * dt) % (2 * Math.PI)
    p.legWork = clip(((abs(limb[0]) + abs(limb[1])) * 3 * contact) / 75)
    const muscle = this.tdt
    let impulse = 0
    // Afferents come from actual wing motion and averaged loaded stance.
    // Resolve the fast pulse only when descending excitation or Ca remains.
    if (drive.leg > 1e-6 || this.tension > 1e-6 || muscle.activation[0] + muscle.activation[1] > 1e-5) {
      for (let i = 0; i < 2; i++) {
        muscle.angular[i] = clip((p.frequency * 5 * (i ? p.right : p.left) - 30) / 600)
        muscle.angle[i] = contact
        muscle.joint[i] = clip(limb[3] / 25)
        muscle.pads[i] = this.stance && !this.stance.oldLoad ? contact * this.stance.contact[i] : contact
      }
      muscle.project(drive.raise)
      const oldLeft = muscle.spikes[0], oldRight = muscle.spikes[1]
      for (let i = 0; i < Math.round(dt * 1000); i++) muscle.contract(drive.twitch)
      const fired = this.stance
        ? this.stance.transmitted(a, muscle.spikes, oldLeft, oldRight)
        : muscle.spikes[0] + muscle.spikes[1] - oldLeft - oldRight
      impulse = 400 * Math.sqrt(min(1, fired / 2)) * (0.7 + 0.3 * drive.leg) * contact * strength
    } else {
      for (let i = 0; i < 2; i++) {
        muscle.ready[i] = 1 - (1 - muscle.ready[i]) * exp(-dt / 0.2)
        muscle.pads[i] = this.stance && !this.stance.oldLoad ? contact * this.stance.contact[i] : contact
      }
      const load = this.stance && !this.stance.oldLoad ? Math.sqrt(muscle.pads[0] * muscle.pads[1]) : contact
      muscle.support = load + (muscle.support - load) * exp(-dt / 0.01)
    }
    this.tension = drive.leg
    if (this.stance && !this.stance.override) this.stance.apply(a, impulse)
    else {
      a.vz += 0.95 * impulse
      p.vx += 0.31 * impulse * cos(a.yaw)
      p.vy += 0.31 * impulse * sin(a.yaw)
    }
    // Motion contrast and bilateral steering select a neighborhood of the
    // isolated thorax preparations. Envelope dynamics still run in real seconds.
    const t = a.thorax
    const density = env.rho / 1.28
    let fwd, yawMoment
    if (t) {
      this.wingForce = t.force * cos(0.057 - p.pitch)
      fwd = (Math.tan(0.057 - p.pitch) * this.wingForce * 1000) / mass
      yawMoment = 116 * t.moment
    } else {
      interpolate(air, drive.flow, turn, wing.flow, wing.turn, wing.data)
      const power = drive.lift * strength
      this.energy += (power - this.energy) * -Math.expm1(-dt / (power > this.energy ? 0.012 : 0.105))

      const amplitude = air[1] * this.energy
      p.stroke = amplitude
      p.left = amplitude - 0.5 * this.energy * air[2]
      p.right = amplitude + 0.5 * this.energy * air[2]
      p.frequency = air[3] * a.thermal.wbf
      this.wingForce = air[0] * this.energy ** 2 * density * a.thermal.wbf ** 2
      fwd = (0.135 * this.wingForce * 1000) / mass
      yawMoment = 116 * this.wingForce * air[2]
    }
    const amplitude = p.stroke
    const ca = cos(a.yaw),
      sa = sin(a.yaw)
    const drag = 16 * density * clip(amplitude)
    const tread = 33 * contact
    const resistance = 1 + dt * (drag + tread)
    p.vx = (p.vx + dt * (ca * (fwd + tread * vx) + drag * env.windX)) / resistance
    p.vy = (p.vy + dt * (sa * (fwd + tread * vx) + drag * env.windY)) / resistance

    p.rot = (p.rot + dt * (tread * moment + yawMoment)) / (1 + dt * (tread + 19 * density * amplitude))
    a.yaw = atan2(sin(a.yaw + dt * p.rot), cos(a.yaw + dt * p.rot))
    a.turn = p.rot
    const n = max(
      1,
      ceil((dt * max(hypot(p.vx, p.vy), abs(a.vz))) / 0.45),
      ceil(dt / (this.clearance > 0 || a.vz > 0 ? 0.001 : 0.01)),
    )
    const ds = dt / n
    // Distal pad reach is a consequence of the landing motor pool.
    // A compliant spring-damper acts only within the measured clearance.
    const span = t && !this.tdt.cut.stiffLanding ? 0.46 * t.flex : 0
    let compression = 0,
      padLoad = 0
    this.firstImpact = null
    this.side = this.tip = 0
    this.lastImpact = 0
    const airDrag = density * (t ? 14 + 54 * amplitude : 2 + 1.5 * amplitude)
    let collided = false
    for (let j = 0; j < n; j++) {
      const x = a.x,
        y = a.y,
        z = a.z
      a.x += ds * p.vx
      a.y += ds * p.vy
      a.vz = (a.vz + ds * ((this.wingForce * 1000) / mass - gravity)) / (1 + ds * airDrag)
      a.z += ds * a.vz
      let floor = 0
      if (abs(a.x) > limits.x - radius) {
        const normal = -Math.sign(a.x)
        a.x = -normal * (limits.x - radius)
        this.impact(a, normal, 0)
        collided = true
      }
      if (abs(a.y) > limits.y - radius) {
        const normal = -Math.sign(a.y)
        a.y = -normal * (limits.y - radius)
        this.impact(a, 0, normal)
        collided = true
      }
      for (const b of boxes) {
        const left = b.left - radius,
          right = b.right + radius,
          lo = b.bottom - radius,
          hi = b.top + radius
        if (a.x <= left || a.x >= right || a.y <= lo || a.y >= hi) continue
        if (z >= b.height - 1e-8) {
          floor = max(floor, b.height)
          continue
        }
        if (a.z >= b.height) continue
        if (x <= left) {
          a.x = left
          this.impact(a, -1, 0)
        } else if (x >= right) {
          a.x = right
          this.impact(a, 1, 0)
        } else if (y <= lo) {
          a.y = lo
          this.impact(a, 0, -1)
        } else if (y >= hi) {
          a.y = hi
          this.impact(a, 0, 1)
        } else throw Error('solid overlap')
        collided = true
      }
      compression = max(0, floor + span - a.z)
      padLoad = 0
      if (compression > 0 && span > 1e-5 && ds <= 0.0011) {
        this.firstImpact ??= max(0, -a.vz)
        // 0.08 N/m summed stiffness, damping ratio about 0.8.
        const reaction = max(0, 81000 * compression - 450 * a.vz)
        padLoad = clip(reaction / gravity)
        a.vz += ds * reaction
      }
      if (a.z <= floor) {
        this.firstImpact ??= max(0, -a.vz)
        padLoad = 1
        if (z > floor) this.lastImpact = max(this.lastImpact, -a.vz)
        a.z = floor
        a.vz = max(0, a.vz)
      } else if (a.z >= limits.z) {
        if (t) t.ceilingHits++
        a.z = limits.z
        a.vz = min(a.vz, 0)
        collided = true
      }
      this.clearance = a.z - floor
      this.travel += hypot(a.x - x, a.y - y)
      if (this.clearance > 0.25) this.timeAir += ds
    }
    this.wallHits += +collided
    this.hits += +(collided && !this.strike)
    this.strike = +collided
    a.speed = hypot(p.vx, p.vy)
    a.physical.support = t ? +(this.clearance < 1e-7 || padLoad > 0) : +(this.clearance < 0.1)
    this.foot = t ? padLoad : clip(1 - this.clearance / 0.15)
  }
  impact(a, nx, ny) {
    const p = a.body
    const approach = min(0, p.vx * nx + p.vy * ny)
    p.vx -= nx * approach
    p.vy -= ny * approach
    // The anterior bristle field only touches surfaces in front of the
    // head. A contact on the abdomen must not recruit a retreat into it.
    const front = clip(-2.5 * (nx * cos(a.yaw) + ny * sin(a.yaw)))
    const strength = this.tdt.cut.uniformTouch ? 1 : front
    if (strength > this.tip || this.tdt.cut.uniformTouch) {
      this.tip = strength
      this.side = sin(a.yaw) * nx - cos(a.yaw) * ny
    }
  }
}
