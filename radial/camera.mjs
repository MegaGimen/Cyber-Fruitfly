// A monochrome optical preparation. Head-local FlyBody camera centres,
// field directions registered independently of the controller, and
// nearest opaque surface per facet. Length units are millimetres.
import { anatomy } from './motion.mjs'
import centres from './camera.json' with { type: 'json' }
import geometry from '../unified/contact_geometry.json' with { type: 'json' }
import { Vector3, Quaternion } from '../unified/rig_math.mjs'
import { place } from '../unified/leg_surface.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
const { cos, sin, PI, max, min, exp, acos, sqrt, cbrt } = Math
const { rays, left } = anatomy,
  n = left.length
const [w0, x0, y0, z0] = centres.neutral
const inverse = new Quaternion(-x0, -y0, -z0, w0)
const head = geometry.nodes.findIndex((d) => d.name === 'head')
const eyeCentre = [new Vector3(...centres.right), new Vector3(...centres.left)]
const index = Uint32Array.from(centres.registered, (i) => (i < 0 ? n : i))
const width = (7.7 * PI) / (180 * sqrt(8 * Math.log(2)))
function acceptance() {
  const row = [0],
    ix = [],
    wt = []
  // Spatial integration is restricted to the same eye. This is a numerical
  // approximation of the aperture, not a new synapse between receptors.
  for (let i = 0; i < n; i++) {
    const k = 3 * i
    const start = ix.length
    let sum = 0
    for (let j = 0; j < n; j++) {
      if (left[i] !== left[j]) continue
      const p = 3 * j,
        dot = rays[k] * rays[p] + rays[k + 1] * rays[p + 1] + rays[k + 2] * rays[p + 2]
      if (dot < cos(3 * width)) continue
      const v = exp(-0.5 * (acos(min(1, dot)) / width) ** 2)
      ix.push(j)
      wt.push(v)
      sum += v
    }
    for (let j = start; j < ix.length; j++) wt[j] /= sum
    row.push(ix.length)
  }
  const ptr = Uint32Array.from(row),
    pos = Uint16Array.from(ix),
    coeff = Float64Array.from(wt)
  return (pixels, image) => {
    for (let i = 0; i < n; i++) {
      let v = 0
      for (let j = ptr[i], last = ptr[i + 1]; j < last; j++) v += coeff[j] * pixels[pos[j]]
      image[i] = v - 1
    }
  }
}
export const blur = acceptance()
// A uniform motion rail outside the transparent arena. The body cannot
// touch it. A perfectly elastic turnaround at the ends is a property of
// the rig; it never uses a fly position or state.
export function railPosition(o, t) {
  const L = o.maxX - o.minX
  const u = (((o.x - o.minX + o.vx * t) % (2 * L)) + 2 * L) % (2 * L)
  return o.minX + (u <= L ? u : 2 * L - u)
}
export function sceneAt(rails, t) {
  return rails.map((o) => ({ x: railPosition(o, t), y: o.y, z: o.z, r: o.r, light: o.light }))
}
export function checkRail(o, limits) {
  const keys = ['x', 'minX', 'maxX', 'vx', 'y', 'z', 'r', 'light']
  if (
    !keys.every((k) => Number.isFinite(o[k])) ||
    Object.keys(o).length !== keys.length ||
    o.r <= 0 ||
    o.z < o.r ||
    (Math.abs(o.y) - o.r <= limits.y && o.minX - o.r <= limits.x && o.maxX + o.r >= -limits.x) ||
    o.light < 0 ||
    o.light > 2 ||
    o.minX >= o.maxX ||
    o.x < o.minX ||
    o.x > o.maxX
  )
    throw Error('观察物体不在有效范围内')
}
// A ray can pass over the shield. Return first contact, or infinity.
export function boxDepth(o, dx, dy, dz, b) {
  let lo = 0,
    hi = Infinity
  if (dx === 0) {
    if (o.x < b.left || o.x > b.right) return Infinity
  } else {
    const p = (b.left - o.x) / dx,
      q = (b.right - o.x) / dx
    lo = max(lo, min(p, q))
    hi = min(hi, max(p, q))
  }
  if (dy === 0) {
    if (o.y < b.bottom || o.y > b.top) return Infinity
  } else {
    const p = (b.bottom - o.y) / dy,
      q = (b.top - o.y) / dy
    lo = max(lo, min(p, q))
    hi = min(hi, max(p, q))
  }
  if (dz === 0) {
    if (o.z < 0 || o.z > b.height) return Infinity
  } else {
    const p = -o.z / dz,
      q = (b.height - o.z) / dz
    lo = max(lo, min(p, q))
    hi = min(hi, max(p, q))
  }
  if (hi < lo || hi <= 0) return Infinity
  return lo
}
function lensPose(rig, target) {
  const body = rig.transforms[head]
  target.q.copy(body.q).multiply(inverse)
  target.x.set(1, 0, 0).applyQuaternion(target.q)
  target.y.set(0, 1, 0).applyQuaternion(target.q)
  target.z.set(0, 0, 1).applyQuaternion(target.q)
  for (let j = 0; j < 2; j++) target.eye[j].copy(eyeCentre[j]).applyQuaternion(body.q).add(body.x)
}
function volumes(rig) {
  // Use the collision bodies, not a radius assigned by sex. Restrict the
  // first optical approximation to the head, thorax and abdomen.
  return rig.surfaces
    .filter((q) => /^(head|thorax|abdomen(_[2-7])?)_collision$/.test(q.name))
    .map(({ kind, size, center }) => {
      const [a, b, c] = size
      const r = kind === 2 ? a : kind === 4 ? cbrt(a * b * c) : kind === 5 ? cbrt(1.5 * a * a * b) : a
      return { center, r }
    })
}
export class Camera {
  constructor() {
    this.pixels = new Float64Array(n)
    this.image = new Float64Array(n)
    this.photo = new Float64Array(index.length)
    this.eye = [new Vector3(), new Vector3()]
    this.x = new Vector3()
    this.y = new Vector3()
    this.z = new Vector3()
    this.q = new Quaternion()
    this.albedo = [0, 0]
  }
  pose(body, time, shared) {
    const rig = shared ? body.cuticle : place(skinPose(body), time, this.rig)
    if (this.rig !== rig) this.volumes = volumes(rig)
    this.rig = rig
    lensPose(rig, this)
  }
  capture(w, bodies, objects, blind = false, disks = []) {
    const { x: X, y: Y, z: Z, eye, pixels, image, photo } = this
    if (blind || !w.light) {
      this.albedo.fill(0)
      photo.fill(0)
      image.fill(0)
      pixels.fill(0)
      return image
    }
    const sweeps = objects.slice()
    for (const cam of bodies)
      if (cam !== this) {
        for (const v of cam.volumes) {
          sweeps.push({ x: v.center.x, y: v.center.y, z: v.center.z, r: v.r, light: 0.09 })
        }
      }
    let l = 0,
      r = 0
    for (let i = 0; i < n; i++) {
      const k = 3 * i,
        u = rays[k],
        v = rays[k + 1],
        h = rays[k + 2]
      const dx = X.x * u + Y.x * v + Z.x * h
      const dy = X.y * u + Y.y * v + Z.y * h
      const dz = X.z * u + Y.z * v + Z.z * h
      const o = eye[left[i]]
      // Relative luminance; retain the earlier floor / sky ratio 0.39.
      let depth = Infinity,
        value = 1
      if (dz < 0) {
        value = 0.39
        depth = -o.z / dz
        const x = o.x + dx * depth,
          y = o.y + dy * depth
        for (const patch of w.food) {
          if (patch.amount <= 0 || (x - patch.x) ** 2 + (y - patch.y) ** 2 > patch.r * patch.r) continue
          // Albedo of a flat wet surface. Same value for water and fruit.
          value = 0.22
          break
        }
      }
      for (const b of w.boxes) {
        const t = boxDepth(o, dx, dy, dz, b)
        if (t < depth) {
          depth = t
          value = 0.28
        }
      }
      for (let j = 0; j < sweeps.length; j++) {
        const s = sweeps[j],
          x = s.x - o.x,
          y = s.y - o.y,
          z = s.z - o.z
        const a = x * dx + y * dy + z * dz
        if (a <= 0 || a - s.r > depth) continue
        const h = s.r * s.r - x * x - y * y - z * z + a * a
        if (h < 0) continue
        const t = max(0, a - sqrt(h))
        if (t < depth) {
          depth = t
          value = s.light
        }
      }
      for (let k = 0; k < disks.length; k++) {
        const d = disks[k]
        const dot = d.nx * dx + d.ny * dy + d.nz * dz
        if (dot <= 0) continue
        const t = (d.depth - o.x * d.nx - o.y * d.ny - o.z * d.nz) / dot
        if (t >= depth) continue
        const x = o.x + t * dx - d.depth * d.nx,
          y = o.y + t * dy - d.depth * d.ny,
          z = o.z + t * dz - d.depth * d.nz
        if (x * x + y * y + z * z <= d.r * d.r) {
          depth = t
          value = d.light
        }
      }
      pixels[i] = value
      if (left[i]) l += value
      else r += value
    }
    blur(pixels, image)
    this.albedo[0] = l / 879
    this.albedo[1] = r / 892
    // Same ray field for traceable full-graph receptors. Missing sites
    // cannot receive a stimulus. The scalar model does not distinguish hue.
    for (let i = 0; i < index.length; i++) photo[i] = index[i] === n ? 0 : 1 + image[index[i]]
    return image
  }
}
