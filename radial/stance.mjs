// Two T2 tarsi and the mass centre of the same articulated body. Quantities
// are in laboratory coordinates. The force decoder has no sensory input.
import { Constraint, plane, bottom } from './contact.mjs'
import map from './stance.json' with { type: 'json' }
import geo from '../unified/contact_geometry.json' with { type: 'json' }
import { Vector3 } from '../unified/rig_math.mjs'
import { ElevationRoom } from './elevation.mjs'
const { hypot, sign, max, min, cos, sin } = Math
if (geo.nodes.length !== map.names.length || geo.nodes.some((n, i) => n.name !== map.names[i]))
  throw Error('质量节点不对应')
const total = map.massMG.reduce((a, b) => a + b, 0)
if (Math.abs(total - 0.98462147) > 1e-8) throw Error('质量不守恒')
const local = map.localMM.map((q) => new Vector3(...q))
const axes = map.tipJacobian.map((t) => -sign(t[1][0]))
function tip(out, part) {
  if (part.kind !== 3) throw Error('足爪形状有误')
  out.copy(part.center).addScaledVector(part.axis, -sign(part.axis.z))
  out.z -= part.size[0]
}
export class Stance {
  constructor({
    zeroRest = false,
    oldImpulse = false,
    oldLean = false,
    rawPads = false,
    oldLoad = false,
  } = {}) {
    this.base = zeroRest ? [0, 0, 0, 0] : map.rest
    this.override = oldImpulse
    this.fixed = oldLean
    this.rawPads = rawPads
    this.oldLoad = oldLoad || rawPads
    this.contact = [0, 0]
    this.stanceSolver = new Constraint()
    this.toes = [new Vector3(), new Vector3()]
    this.mid = new Vector3()
    this.com = new Vector3()
    this.tmp = new Vector3()
    this.force = new Vector3()
    this.offset = [0, 0]
    this.depth = [0, 0]
    this.impulse = 0
  }
  angles(lean, step, air) {
    const u = max(0, 1 - step) * max(0, 1 - air)
    const q = this.base.map((angle) => u * angle)
    if (!this.fixed) for (let i = 0; i < 2; i++) q[2 * i] += 0.35 * axes[i] * lean[i]
    return q.concat([0, 0, 0, 0])
  }
  constrain(p, a) {
    if (!this.rawPads && p.z - plane(a) < 3) this.stanceSolver.solve(p, plane(a))
  }
  capture(rig, actor) {
    const { com, tmp, toes, mid } = this
    com.set(0, 0, 0)
    for (let i = 0; i < local.length; i++) {
      const node = rig.transforms[i]
      tmp.copy(local[i]).applyQuaternion(node.q).add(node.x)
      com.addScaledVector(tmp, map.massMG[i] / total)
    }
    for (const toe of toes) toe.z = Infinity
    for (const part of rig.pads)
      if ((part.leg === 2 || part.leg === 3) && bottom(part) < toes[part.leg - 2].z)
        tip(toes[part.leg - 2], part)
    const ground = plane(actor)
    for (let i = 0; i < 2; i++) {
      this.depth[i] = toes[i].z - ground
      this.contact[i] = +(Math.abs(this.depth[i]) < 1e-6)
    }
    this.impulse = 0
    this.compute(actor, 1, 1)
  }
  compute(actor, left, right) {
    const { mid, toes, com } = this
    mid
      .set(0, 0, 0)
      .addScaledVector(toes[0], left / (left + right))
      .addScaledVector(toes[1], right / (left + right))
    const x = com.x - mid.x,
      y = com.y - mid.y
    const z = com.z - plane(actor)
    const L = hypot(x, y, z)
    if (!(L > 0 && z > 0)) throw Error('支撑和质心无效')
    this.force.set(x / L, y / L, z / L)
    const u = cos(actor.yaw),
      v = sin(actor.yaw)
    this.offset[0] = x * u + y * v
    this.offset[1] = y * u - x * v
  }
  transmitted(a, spikes, oldLeft, oldRight) {
    const l = spikes[0] - oldLeft,
      r = spikes[1] - oldRight
    if (this.rawPads || this.override) return l + r
    const L = l * this.contact[0],
      R = r * this.contact[1]
    if (L + R) this.compute(a, L, R)
    return L + R
  }
  apply(a, u) {
    this.impulse = u
    a.vz += u * this.force.z
    a.body.vx += u * this.force.x
    a.body.vy += u * this.force.y
  }
}
export class StanceRoom extends ElevationRoom {
  constructor(cfg, options = {}) {
    super(cfg, options)
    for (const a of this.flies) a.mech.stance = new Stance(this.opticSettings)
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.opticSettings) a.mech.stance = new Stance(this.opticSettings)
    return a
  }
}

// TTMn can still depolarize while the legs are unloaded. Ground reaction
// depends on contact, not on whether a muscle pulse was observed elsewhere.
export class FreeMuscleRoom extends StanceRoom {
  constructor(cfg, options = {}) {
    super(cfg, options)
    for (const a of this.flies) a.mech.tdt.unloadedContraction = true
  }
  emerge(initial) {
    const a = super.emerge(initial)
    a.mech.tdt.unloadedContraction = true
    return a
  }
}
