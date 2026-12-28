// Passive sampling of the pre-movement pose. Each sample tests a receptor
// on the observer against the *other* fly's cuticle. No actor label appears.
import shape from './ir52_shapes.json' with { type: 'json' }
import original from './contact_geometry.json' with { type: 'json' }
import { Quaternion, Vector3 } from './rig_math.mjs'
import { overlap } from './leg_surface.mjs'
const { max, min } = Math
const vector = (p) => new Vector3(...p)
const quat = ([w, x, y, z]) => new Quaternion(x, y, z, w)
const wing = shape.wings.map((v) => ({
  pos: vector(v.pos),
  rot: quat(v.rot),
  joints: v.joints.map(([key, axis, limit, adr, rest]) => ({ key, axis: vector(axis), limit, rest })),
  points: v.sites.map((row) => row.map(vector)),
  surfaces: v.surfaces.map(([name, p, q, size]) => ({
    name,
    pos: vector(p),
    rot: quat(q),
    kind: 4,
    size,
    reach: max(...size),
  })),
}))
const pads = original.nodes.flatMap((row, i) => {
  const m = /^(tarsus[234]?|claw)_T([123])_(left|right)$/.exec(row.name)
  if (!m) return []
  if (row.shapes.length !== 1 || row.shapes[0][1] !== 3) throw Error('跗节几何形状不符')
  return [{ i, leg: 2 * (+m[2] - 1) + Number(m[3] === 'right') }]
})
if (pads.length !== 30 || wing.some((w) => w.points.length !== 40)) throw Error('感受器取样数错误')
const state = (_s) => ({
  x: new Vector3(),
  q: new Quaternion(),
  points: _s.points.map((v) => v.map(() => new Vector3())),
  surfaces: _s.surfaces.map((s) => ({
    ...s,
    size: s.size.slice(),
    center: new Vector3(),
    inverse: new Quaternion(),
    rotation: new Quaternion(),
  })),
})
export function wingFrame(p, rig, prev) {
  const r = prev ?? {
    wings: wing.map(state),
    tmp: new Quaternion(),
    angles: {},
    legs: pads.map(({ i, leg }) => ({ i, leg, axis: new Vector3() })),
  }
  const root = rig.transforms[0]
  const stroke = shape.cycle[Math.floor(p.beat * shape.cycle.length) % shape.cycle.length]
  for (let side = 0; side < 2; side++) {
    const m = wing[side],
      a = r.wings[side]
    a.x.copy(m.pos).applyQuaternion(root.q).add(root.x)
    a.q.multiplyQuaternions(root.q, m.rot)
    const amplitude = side ? p.wingR : p.wingL
    const song = p.displays?.[side] ?? ((side ? -1 : 1) * p.turn > 0 ? p.song : 0)
    for (let i = 0; i < 3; i++) {
      const j = m.joints[i]
      const base = p.hingeWing?.[side*3+i] ?? (j.rest - song * [1.2, 0.4, -1][i])
      const peak = i ? stroke[i] : 0.267 + (stroke[i] - 0.267) * amplitude
      const v = max(j.limit[0], min(j.limit[1], base + (peak - base) * min(1, amplitude * 1.7)))
      r.angles[j.key] = v
      a.q.multiply(r.tmp.setFromAxisAngle(j.axis, v))
    }
    const ratio = p.ratio ?? 1
    if (!(ratio > 0 && ratio <= 1)) throw Error('翅长比例超出范围')
    for (let i = 0; i < m.points.length; i++) {
      for (let k = 0; k < 3; k++) {
        const pt = m.points[i][k]
        a.points[i][k].set(pt.x * ratio, pt.y * ratio, pt.z * ratio).applyQuaternion(a.q).add(a.x)
      }
    }
    for (let i = 0; i < a.surfaces.length; i++) {
      const s = a.surfaces[i],
        u = m.surfaces[i]
      s.reach = u.reach * ratio
      for (let k = 0; k < 3; k++) s.size[k] = u.size[k] * ratio
      s.center.set(s.pos.x * ratio, s.pos.y * ratio, s.pos.z * ratio).applyQuaternion(a.q).add(a.x)
      s.rotation.multiplyQuaternions(a.q, s.rot)
      s.inverse.copy(s.rotation).conjugate()
    }
  }
  if (!prev) {
    r.source = rig
    r.targets = [...rig.surfaces, ...r.wings.flatMap((t) => t.surfaces)]
  }
  if (r.source !== rig) throw Error('跨个体复用接触状态')
  for (const t of r.legs) {
    const pad = rig.transforms[t.i].shapes[0]
    t.center = pad.center
    t.size = pad.size
    t.name = pad.name
    t.reach = pad.reach
    t.axis.set(0, 0, pad.size[1]).applyQuaternion(pad.rotation)
  }
  return r
}
const delta = new Vector3()
export function inside(point, s) {
  if (point.distanceToSquared(s.center) > s.reach ** 2) return false
  const [a, b, c] = s.size
  const { x, y, z } = delta.copy(point).sub(s.center).applyQuaternion(s.inverse)
  const r = x * x + y * y
  switch (s.kind) {
    case 2:
      return r + z * z <= a * a
    case 3:
      return r + max(Math.abs(z) - b, 0) ** 2 <= a * a
    case 4:
      return (x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2 <= 1
    case 5:
      return r <= a * a && Math.abs(z) <= b
    default:
      throw Error('未知接触几何形状')
  }
}
// At most five distinct leg stations or 40 wing stations per side,
// irrespective of the number of crossed donor volumes. Multiple sources
// deposit at a given station only up to the strongest concentration.
export class Exposure {
  constructor() {
    this.load = new Float64Array(110)
    this.cover = new Float64Array(8)
    this.peak = new Float64Array(8)
  }
  reset() {
    this.load.fill(0)
    this.cover.fill(0)
    this.peak.fill(0)
  }
  sample(p, q, coat = 1, which = 0) {
    if (!(coat >= 0 && coat <= 1) || p === q) throw Error('接触条件无效')
    if (!coat) return
    for (let i = 0; i < 30; i++) {
      const a = p.legs[i]
      if (this.load[i] >= coat) continue
      if (q.targets.some((s) => overlap(a, s))) {
        const l = a.leg
        this.cover[l] += (coat - this.load[i]) / 5
        this.load[i] = coat
        this.peak[l] = max(this.peak[l], coat)
      }
    }
    for (let h = 0; h < 2; h++) {
      const sites = p.wings[h].points
      for (let k = 0; k < sites.length; k++) {
        const j = 30 + 40 * h + k
        if (this.load[j] >= coat) continue
        const pt = sites[k][which]
        for (const obj of q.targets) {
          if (!inside(pt, obj)) continue
          this.cover[6 + h] += (coat - this.load[j]) / 40
          this.load[j] = coat
          this.peak[6 + h] = max(this.peak[6 + h], coat)
          break
        }
      }
    }
  }
}
