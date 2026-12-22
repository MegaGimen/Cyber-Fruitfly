// Unilateral contact for the middle legs. Correct only penetration. A
// moving swing leg above the substrate is never pulled onto the ground.
import { place } from '../unified/leg_surface.mjs'
import { Vector3 } from '../unified/rig_math.mjs'
import geometry from '../unified/contact_geometry.json' with { type: 'json' }
const { abs, cos, sin, atan2, acos, hypot, min, max, PI } = Math
const nodes = geometry.nodes
const limbs = ['left', 'right'].map((s, i) => {
  const suffix = '_T2_' + s,
    rotors = ['coxa', 'femur', 'tibia'].map((part, j) => {
      const name = part + suffix,
        idx = nodes.findIndex((n) => n.name === name)
      const [key, axis, limit] = nodes[idx].joints.at(-1)
      if (key !== name) throw Error('转轴次序错误')
      return { key, idx, axis: new Vector3(...axis), limit, slot: [1 + 2 * i, 4 + i, 6 + i][j] }
    })
  return { rotors, leg: i + 2 }
})
export const plane = (a) => (Number.isFinite(a.mech.clearance) ? a.z - a.mech.clearance : 0)
const wrap = (t) => t - 2 * PI * Math.round(t / (2 * PI))
function limit(value, [lo, hi]) {
  return min(hi, max(lo, value))
}
export function bottom(s) {
  return s.center.z - abs(s.axis.z) - s.size[0]
}
export class Constraint {
  constructor() {
    this.normal = new Vector3()
    this.pairs = [[], []]
    this.coords = new Float64Array(12)
  }
  prepare(pose) {
    if (!this.rig) {
      this.rig = place(pose, 0)
      for (const p of this.rig.pads) if (p.leg === 2 || p.leg === 3) this.pairs[p.leg - 2].push(p)
      if (this.pairs.some((v) => v.length !== 2)) throw Error('足垫缺失')
    } else place(pose, 0, this.rig)
  }
  // The vertical coordinate of a point rotated around a hinge is
  // a*cos(angle)+b*sin(angle)+c. Each capsule supplies two inequalities.
  evaluate(rotor, pads, ground, best) {
    const { rig, normal, coords } = this
    const joint = rig.transforms[rotor.idx],
      o = joint.x,
      n = normal.copy(rotor.axis).applyQuaternion(joint.q)
    const raw = rig.angles[rotor.key],
      base = limit(raw, rotor.limit)
    let j = 0
    for (const p of pads)
      for (const sign of [-1, 1]) {
        const x = p.center.x + sign * p.axis.x - o.x,
          y = p.center.y + sign * p.axis.y - o.y,
          z = p.center.z + sign * p.axis.z - o.z
        const k = (x * n.x + y * n.y + z * n.z) * n.z
        coords[j++] = z - k
        coords[j++] = n.x * y - n.y * x
        coords[j++] = o.z - ground - p.size[0] + k
      }
    for (let i = 0; i < 12; i += 3) {
      const a = coords[i],
        b = coords[i + 1],
        c = coords[i + 2],
        R = hypot(a, b)
      if (R < abs(c) || R === 0) continue
      const phi = atan2(b, a),
        h = acos(-c / R)
      for (const sign of [-1, 1]) {
        const d = wrap(phi + sign * h)
        if (abs(d) >= best.size || base + d < rotor.limit[0] - 1e-10 || base + d > rotor.limit[1] + 1e-10)
          continue
        const v = cos(d),
          u = sin(d)
        let valid = true
        for (let j = 0; j < 12; j += 3)
          if (coords[j] * v + coords[j + 1] * u + coords[j + 2] < -1e-8) {
            valid = false
            break
          }
        if (valid) {
          best.size = abs(d)
          best.slot = rotor.slot
          best.change = base + d - raw
        }
      }
    }
  }
  solve(pose, ground) {
    this.prepare(pose)
    for (const [i, { rotors }] of limbs.entries()) {
      const pads = this.pairs[i]
      if (min(bottom(pads[0]), bottom(pads[1])) >= ground - 1e-9) continue
      const best = { size: Infinity }
      for (const v of rotors) this.evaluate(v, pads, ground, best)
      if (Number.isFinite(best.size)) pose.t2[best.slot] += best.change
    }
  }
}
