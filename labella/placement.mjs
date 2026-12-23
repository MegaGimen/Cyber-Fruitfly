// Mesh coordinates, not contact flags. The common laboratory frame uses mm.
import tissue from './geometry.json' with { type: 'json' }
import { Vector3, Quaternion } from '../unified/rig_math.mjs'
const { max, min, atan2, sin, cos } = Math
const V = (p) => new Vector3(...p)
const bones = Object.entries(tissue.joints).map(([name, [parent, pos, [w, x, y, z], channels]]) => ({
  name,
  lobe: name === 'labrum_left' ? 0 : name === 'labrum_right' ? 1 : -1,
  parent,
  delta: V(pos.map((v) => 10 * v)),
  rot: new Quaternion(x, y, z, w),
  channels: channels.map(([key, id, [lo, hi]]) => ({ key, axis: V(id), lo, hi })),
}))
const axis = new Vector3(1, 0, 0)
export const ends = tissue.ends.map((v) => ({ ...v, points: v.points.map(V) }))
import { decode, rootPose } from './motion.mjs'
export const parameters = decode
export function build() {
  const segment = () => ({ x: new Vector3(), q: new Quaternion() })
  return {
    temp: new Quaternion(),
    thorax: segment(),
    ...Object.fromEntries(bones.map((t) => [t.name, segment()])),
    sides: ends.map((e) => ({ name: e.name, low: Infinity, points: e.points.map(() => new Vector3()) })),
  }
}
export function placeMouth(p, rig = build(), angles = parameters(p)) {
  const root = rootPose(p)
  rig.thorax.x.set(p.x, p.y, root.z)
  rig.thorax.q.fromZYX(root.roll, root.pitch, p.yaw)
  for (const v of bones) {
    const a = rig[v.name],
      b = rig[v.parent]
    a.x.copy(v.delta).applyQuaternion(b.q).add(b.x)
    if (p.lipPitch && v.lobe >= 0) {
      rig.temp.setFromAxisAngle(axis, p.lipPitch[v.lobe])
      a.q.multiplyQuaternions(b.q, rig.temp).multiply(v.rot)
    } else a.q.multiplyQuaternions(b.q, v.rot)
    for (const { key, axis, lo, hi } of v.channels) {
      const r = max(lo, min(hi, angles[key] ?? 0))
      a.q.multiply(rig.temp.setFromAxisAngle(axis, r))
    }
  }
  const s = rig.rostrum.x,
    h = rig.haustellum.x
  rig.direction = atan2((h.x - s.x) * cos(p.yaw) + (h.y - s.y) * sin(p.yaw), s.z - h.z)
  for (let j = 0; j < 2; j++) {
    const a = rig.sides[j],
      b = rig[a.name]
    a.low = Infinity
    for (let k = 0; k < a.points.length; k++) {
      const v = a.points[k].copy(ends[j].points[k]).applyQuaternion(b.q).add(b.x)
      if (v.z < a.low) {
        a.low = v.z
        a.point = v
      }
    }
  }
  rig.low = min(rig.sides[0].low, rig.sides[1].low)
  return rig
}
