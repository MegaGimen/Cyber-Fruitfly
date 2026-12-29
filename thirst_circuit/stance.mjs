import {beginSurface, relativeFlight} from './platform.mjs'
import { registerKick } from './air_readout.mjs'
import { tdtContraction } from './tdt.mjs'
import { advanceGround } from './ground.mjs'
// Live six-leg preparation. The contact, air, force and collision solver
// is kept parallel to habitat/mechanics.mjs plus wake/field.mjs. The frozen
// historical controller and its 273 cycle averages remain reproducible.
// The one live input to longitudinal thrust and yaw is each tarsus' loaded
// motion over two 5-ms neural substeps. No table or synthetic gait phase.
import { radius } from '../habitat/mechanics.mjs'
const { min, max, abs, exp, sin, cos, atan2, hypot, ceil, PI } = Math
const clip = (v, lo = 0, hi = 1) => min(hi, max(lo, v))
const mass = 0.98462147,
  gravity = 9810

export function supportFeedback(a, s) {
  const { pads } = a.thorax
  const legs = a.brain.legs,
    m = a.mech
  for (let j = 0; j < 6; j++) pads[j] = m.foot * legs.load[j]
  if (m.stance && !m.stance.oldLoad) for (let j = 0; j < 2; j++) pads[j + 2] = m.foot * m.stance.contact[j]
  s.pads = pads
}

export function traction(a, limb) {
  const t = a.thirstCandidate,
    l = a.brain.legs
  // Same compliance as the BRK preparation. During backward steps the
  // sign is already present in the flexor/extensor output of each leg.
  const compliance = 1 / (1 + 4 * t.circuit.maintenance.support * clip(a.mech.foot))
  const u = l.impulse
  limb[0] = ((u[0] + u[2] + u[4]) * compliance) / 3
  limb[1] = ((u[1] + u[3] + u[5]) * compliance) / 3
  limb[2] = l.support
  let phaseRate = 0
  for (let j = 0; j < 6; j++) phaseRate += max(0, l.delta[j])
  limb[3] = phaseRate / (6 * 0.005 * 2 * PI)
  limb[4] = l.activity
  return limb
}

function freeBody(a, drive, env, limits, boxes, dt) {
  const p = a.body,
    limb = traction(a, this.limb)
  const contact = this.foot
  const strength = drive.capacity

  this.swing = a.brain.legs.phase[0]
  p.legWork = clip(((abs(limb[0]) + abs(limb[1])) * 3 * contact) / 75)
  const muscle = this.tdt
  let impulse = 0
  const junction = a.thirstCandidate.wingPower.takeoff
  if (!junction.legacy) {
    impulse = tdtContraction(a, this, drive, junction.blockMuscle, dt, mass)
  } else if (drive.leg > 1e-6 || this.tension > 1e-6 || muscle.activation[0] + muscle.activation[1] > 1e-5) {
    for (let i = 0; i < 2; i++) {
      muscle.angular[i] = clip((p.frequency * 5 * (i ? p.right : p.left) - 30) / 600)
      muscle.angle[i] = contact
      muscle.joint[i] = clip(limb[3] / 25)
      muscle.pads[i] = this.stance && !this.stance.oldLoad ? contact * this.stance.contact[i] : contact
    }
    muscle.project(drive.raise)
    const oldLeft = muscle.spikes[0],
      oldRight = muscle.spikes[1]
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
  registerKick(a,impulse)
  this.tension = drive.leg
  if (this.stance && !this.stance.override) this.stance.apply(a, impulse)
  else {
    a.vz += 0.95 * impulse
    p.vx += 0.31 * impulse * cos(a.yaw)
    p.vy += 0.31 * impulse * sin(a.yaw)
  }

  const t = a.thorax
  const density = env.rho / 1.28
  this.wingForce = t.force * cos(0.057 - p.pitch)
  const fwd = (Math.tan(0.057 - p.pitch) * this.wingForce * 1000) / mass
  const yawMoment = 116 * t.moment
  const amplitude = p.stroke
  const drag = 16 * density * clip(amplitude)
  const transfer = strength / (1 + 4 * a.thirstCandidate.circuit.maintenance.support * clip(contact))
  advanceGround(p, a.yaw, a.brain.legs, transfer, contact, fwd, yawMoment, drag, 19 * density * amplitude, env, dt)
  a.yaw = atan2(sin(a.yaw + dt * p.rot), cos(a.yaw + dt * p.rot))
  a.turn = p.rot
  const stage = this.stage
  const moving = !!stage?.velocity
  const surfaceSpeed = stage?.velocity ?? 0
  const n = max(
    1,
    ceil((dt * max(hypot(p.vx, p.vy), abs(a.vz))) / 0.45),
    ceil(dt / (this.clearance > 0 || a.vz > 0 || moving ? 0.001 : 0.01)),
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
    let floor = stage ? (j+1===n ? stage.level : stage.base+(j+1)*(stage.level-stage.base)/n) : 0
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
      this.firstImpact ??= max(0, surfaceSpeed - a.vz)
      // 0.08 N/m summed stiffness, damping ratio about 0.8.
      const reaction = max(0, 81000 * compression - 450 * (a.vz - surfaceSpeed))
      padLoad = clip(reaction / gravity)
      a.vz += ds * reaction
      if(stage)stage.impulse+=ds*reaction
    }
    if (a.z <= floor) {
      this.firstImpact ??= max(0, surfaceSpeed - a.vz)
      padLoad = 1
      if (z > floor || moving) this.lastImpact = max(this.lastImpact, surfaceSpeed - a.vz)
      if (stage)stage.impulse+=max(0,surfaceSpeed-a.vz)
      a.z = floor
      a.vz = max(surfaceSpeed, a.vz)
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
// The over-floor pressure field is the same one as the historical
// controller, including decomposition of the aerodynamic load.
export function integrateLive(a, drive, env, limits, boxes, dt) {
  if(this.stage)beginSurface(this.stage,dt)
  if (!this.floorField) return freeBody.call(this, a, drive, env, limits, boxes, dt)
  const t = a.thorax,
    p = a.body,
    q = this.floorField
  q.step(relativeFlight(a,this.stage), env, dt, this.tdt.cut)
  if (!q.bodyForce && q.wingForce === t.force) return freeBody.call(this, a, drive, env, limits, boxes, dt)
  const angle = 0.057 - p.pitch
  const axial = sin(angle) * t.force
  const up = cos(angle) * q.wingForce + q.bodyForce
  const tilt = 0.057 - atan2(axial, up),
    total = hypot(axial, up)
  q.applied = total
  const body = new Proxy(p, { get: (v, k) => (k === 'pitch' ? tilt : v[k]) })
  const thorax = new Proxy(t, { get: (v, k) => (k === 'force' ? total : v[k]) })
  const frame = new Proxy(a, { get: (v, k) => (k === 'body' ? body : k === 'thorax' ? thorax : v[k]) })
  freeBody.call(this, frame, drive, env, limits, boxes, dt)
  if (abs(this.wingForce - up) > 1e-7) throw Error('ground force resolution error')
  // Only the load borne by the wings reaches the wing-root signal.
  t.force = q.wingForce
}
export function bindStance(a) {
  if (!a.brain.legs || !a.thorax) throw Error('live stance requires the unified body')
  a.thirstCandidate.liveStance = true
  a.mech.integrate = integrateLive
}
export function unbindStance(a) {
  delete a.mech.integrate
}
