// Forward kinematics for chemical contact only. Nothing here drives the body.
// Same local transforms, joint bounds and stance phases as observe/body.mjs.
import { Vector3, Quaternion } from './rig_math.mjs'
import locators from './antenna_pose.json' with { type: 'json' }
import gait from '../fly-brain/public/body/gait.json' with { type: 'json' }
import geometry from './contact_geometry.json' with { type: 'json' }
import { skinPose } from './skin_pose.mjs'
const { cos, sin, PI, max, min, hypot, abs } = Math
const vector = ([x, y, z]) => new Vector3(x, y, z)
const quat = ([w, x, y, z]) => new Quaternion(x, y, z, w)
const spec = geometry.nodes.map((row) => ({
  ...row,
  pos: vector(row.pos),
  rot: quat(row.quat),
  joints: row.joints.map(([k, axis, limit, rest]) => ({ key: k, axis: vector(axis), limit, rest })),
  shapes: row.shapes.map(([name, kind, size, pos, rot]) => ({
    name,
    kind,
    size,
    pos: vector(pos),
    rot: quat(rot),
  })),
}))
const head = spec.findIndex((s) => s.name === 'head')
const left = vector(locators.left),
  right = vector(locators.right)
const rest = Object.fromEntries(spec.flatMap((b) => b.joints.map((j) => [j.key, j.rest])))
function build() {
  const surfaces = [],
    proximal = [],
    pads = []
  const transforms = spec.map((row) => {
    const shapes = row.shapes.map((s) => {
      const z = {
        ...s,
        center: new Vector3(),
        rotation: new Quaternion(),
        inverse: new Quaternion(),
        leg: row.leg,
        reach: s.kind === 3 ? s.size[0] + s.size[1] : hypot(...s.size),
      }
      surfaces.push(z)
      const fore = /^tarsus([23]?)_T1_(left|right)$/.exec(row.name)
      if (fore) {
        z.axis = new Vector3()
        z.leg = +(fore[2] === 'right')
        z.segment = Number(fore[1] || 1)
        proximal.push(z)
      }
      if (row.leg != null) {
        z.segment = row.name.startsWith('claw') ? 5 : 4
        z.axis = new Vector3()
        pads.push(z)
      }
      return z
    })
    return { shapes, q: new Quaternion(), x: new Vector3() }
  })
  return {
    left: new Vector3(),
    right: new Vector3(),
    abdomen: surfaces.find((s) => s.name === 'abdomen_7_collision'),
    surfaces,
    pads,
    proximal,
    transforms,
    angles: {},
    temp: new Quaternion(),
  }
}
function angles(p, t, a, air) {
  for (let l = 0; l < 6; l++) {
    const sign = l % 2 ? -1 : 1,
      seg = 'T' + (1 + (l >> 1)),
      suffix = '_' + seg + (sign < 0 ? '_right' : '_left')
    const phase = PI * gait.duty - gait.adhPhase,
      phi = p.leg[l],
      reverse = p.leg[26 + l]
    const walk = p.leg[6 + l] * (1 - air),
      extension = p.leg[18 + l]
    for (const j of gait.joints) {
      const [off, a1, p1, a2, p2] = gait.params[seg][j]
      const stride = j === 'coxa' ? p.leg[12 + l] : 1
      const fwd = phase + phi,
        back = phase - phi
      const swing = a1 * cos(fwd + p1) + a2 * cos(2 * fwd + p2)
      const opposed = reverse > 0 ? a1 * cos(back + p1) + a2 * cos(2 * back + p2) : swing
      let v = walk * (off + stride * (swing + reverse * (opposed - swing)))
      v += 0.6 * air * min(1, p.z / 0.32) * (1 - extension) * rest[j + suffix]
      if (j === 'tibia' && seg === 'T2') v += 0.72 * p.jump
      if (j === 'femur') v += 0.68 * air * extension
      if (seg === 'T2' && p.t2) {
        if (j === 'coxa_twist') v += p.t2[sign < 0 ? 2 : 0]
        if (j === 'coxa') v += p.t2[sign < 0 ? 3 : 1]
        if (j === 'femur') v += p.t2[sign < 0 ? 5 : 4]
        if (j === 'tibia') v += p.t2[sign < 0 ? 7 : 6]
      } else if (seg === 'T2' && j === 'coxa') v += p.leg[24 + (sign < 0 ? 1 : 0)] * 0.35
      if (seg === 'T1' && (j === 'coxa' || j === 'tibia')) v += 0.25 * p.hinge
      if (seg === 'T1' && j === 'coxa') v += p.groom * (0.8 + 0.22 * sin(t * 25) * sign)
      if (seg === 'T1' && j === 'tibia') v -= p.groom
      if (p.wipe) v = p.wipe.pads[l] * v + p.wipe.target[7 * l + gait.joints.indexOf(j)]
      a[j + suffix] = v
    }
  }
  for (let j = 1; j <= 7; j++) a[j === 1 ? 'abdomen' : 'abdomen_' + j] = -0.13 * p.flexion
  a.head = p.oralAngles?.head ?? -0.47 * p.pump
  a.head_abduct = 0.018 * p.turn
}
export function place(p, t, rig = build()) {
  const air = min(1, max(p.wingL, p.wingR)) * (p.suspended ?? 1)
  angles(p, t, rig.angles, air)
  for (const [i, row] of spec.entries()) {
    const seg = rig.transforms[i]
    if (row.parent < 0) {
      seg.x.set(p.x, p.y, 1.31 + p.z + (p.settle ?? 0))
      seg.q.fromZYX(-p.turn * 0.023 * air, -(0.48 + p.pitch) * air + (p.nod ?? 0), p.yaw)
    } else {
      const b = rig.transforms[row.parent]
      seg.x.copy(row.pos).applyQuaternion(b.q).add(b.x)
      seg.q.multiplyQuaternions(b.q, row.rot)
      for (const { key, axis, limit } of row.joints) {
        const angle = max(limit[0], min(limit[1], rig.angles[key] ?? 0))
        seg.q.multiply(rig.temp.setFromAxisAngle(axis, angle))
      }
    }
    for (const g of seg.shapes) {
      g.center.copy(g.pos).applyQuaternion(seg.q).add(seg.x)
      g.rotation.multiplyQuaternions(seg.q, g.rot)
      g.inverse.copy(g.rotation).conjugate()
      if (g.axis) g.axis.set(0, 0, g.size[1]).applyQuaternion(g.rotation)
    }
  }
  const h = rig.transforms[head]
  rig.left.copy(left).applyQuaternion(h.q).add(h.x)
  rig.right.copy(right).applyQuaternion(h.q).add(h.x)
  return rig
}
function inside(u, s, rad) {
  const [a, b, c] = s.size
  const x = u.x,
    y = u.y,
    z = abs(u.z)
  if (s.kind === 2) return x * x + y * y + z * z <= (a + rad) ** 2
  if (s.kind === 3) return x * x + y * y + max(z - b, 0) ** 2 <= (a + rad) ** 2
  if (s.kind === 5) return max(hypot(x, y) - a, 0) ** 2 + max(z - b, 0) ** 2 <= rad * rad
  if (s.kind !== 4) throw Error('unexpected surface')
  // Distance between point and ellipsoid, using the normal through the closest point.
  if ((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2 <= 1) return true
  let lo = 0,
    hi = max(a, b, c) * hypot(x, y, z)
  for (let i = 0; i < 32; i++) {
    const v = (lo + hi) * 0.5
    if (((a * x) / (a * a + v)) ** 2 + ((b * y) / (b * b + v)) ** 2 + ((c * z) / (c * c + v)) ** 2 > 1) lo = v
    else hi = v
  }
  return (
    ((hi * x) / (a * a + hi)) ** 2 + ((hi * y) / (b * b + hi)) ** 2 + ((hi * z) / (c * c + hi)) ** 2 <=
    rad ** 2
  )
}
const scratch = new Vector3()
export function overlap(pad, s) {
  if (pad.center.distanceToSquared(s.center) > (pad.reach + s.reach) ** 2) return false
  // Discretize a tarsal capsule axis at <=4 um spacing. Conservative
  // surface samples, at most 2 um of centreline may go unobserved.
  const n = Math.ceil((2 * pad.size[1]) / 0.004)
  for (let i = 0; i <= n; i++) {
    scratch
      .copy(pad.center)
      .addScaledVector(pad.axis, (2 * i) / n - 1)
      .sub(s.center)
      .applyQuaternion(s.inverse)
    if (inside(scratch, s, pad.size[0])) return true
  }
  return false
}
// The two coordinates are already in the same world frame. A sampled
// lip vertex must be inside an actual cuticle primitive. No contact radius
// from the distance to the centre of a fly is used as a substitute.
export function mouthContact(vertices,rig) {
  for (const part of rig.surfaces) {
    for (const vertex of vertices) {
      if (vertex.distanceToSquared(part.center)>part.reach*part.reach) continue
      scratch.copy(vertex).sub(part.center).applyQuaternion(part.inverse)
      if (inside(scratch,part,0)) return true
    }
  }
  return false
}
export function legContact(left, right, out, coating = 1, sites = null) {
  for (const pad of left.pads) {
    if (out[pad.leg] >= coating) continue
    if (right.surfaces.some((s) => overlap(pad, s))) {
      out[pad.leg] = coating
      if (sites && !sites.some((s) => s.leg === pad.leg))
        sites.push({ leg: pad.leg, segment: pad.segment, x: pad.center.x, y: pad.center.y, z: pad.center.z })
    }
  }
}
export function prepareLegs(w) {
  for (const a of w.flies)
    if (a.alive) {
      a.cuticle = place(skinPose(a), w.t - 0.01, a.cuticle)
    }
}
