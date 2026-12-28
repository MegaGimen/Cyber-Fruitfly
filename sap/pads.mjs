import { wetCap } from '../meniscus/cap.mjs'
import { place } from '../unified/leg_surface.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { sensorLevel } from '../labella/wet.mjs'
const { abs, min, max, hypot } = Math
// Exact distance to a closed cylindrical volume for each point along a
// capsule axis. The squared distance is convex, so bisection of its derivative
// also covers tangency away from either endpoint, without inflating the patch.
export function onLiquid(pad, liquid) {
  if (liquid.drop) return wetCap(pad, liquid)
  const p = pad.center,
    d = pad.axis,
    a = pad.size[0]
  if (!(liquid.amount > 0) || p.z - abs(d.z) > sensorLevel + a || p.z + abs(d.z) < -a) return false
  const u = p.x - liquid.x,
    v = p.y - liquid.y,
    r = liquid.r
  if (hypot(u, v) > r + a + hypot(d.x, d.y)) return false
  const test = (t) => {
    const x = u + t * d.x,
      y = v + t * d.y,
      z = p.z + t * d.z
    const dz = z > sensorLevel ? z - sensorLevel : min(z, 0)
    const length = hypot(x, y)
    const excess = max(0, length - r)
    if (excess * excess + dz * dz <= a * a + 1e-15) return 0
    const slope = (excess > 0 ? (excess * (d.x * x + d.y * y)) / length : 0) + d.z * dz
    // A zero derivative off the surface is the strictly positive minimum.
    return slope < 0 ? -1 : slope > 0 ? 1 : 2
  }
  const left = test(-1)
  if (left >= 0) return left === 0
  const right = test(1)
  if (right <= 0 || right === 2) return !right
  let start = -1,
    end = 1
  for (let k = 0; k < 33; k++) {
    const t = (start + end) / 2
    const center = test(t)
    if (center === 0 || center === 2) return !center
    if (center > 0) end = t
    else start = t
  }
  return false
}
export class TarsalSurface {
  constructor() {
    this.body = null
  }
  sense(w, a, s, apply) {
    // Sample the same instant as the lip and antennal surfaces.
    const old = [...s.tarsal.slice(0, 2), ...s.waterPads]
    const count = a.thirstCandidate?.circuit?.gustation ? 6 : 2
    const hit = new Array(2 * count).fill(-1),
      depth = new Array(2 * count).fill(null)
    if (w.food.some((f) => f.amount > 0 && hypot(a.x - f.x, a.y - f.y) <= f.r + 5)) {
      this.body = place(skinPose(a), w.t - 0.01, this.body ?? undefined)
      for (const q of this.body.pads) {
        if (q.leg >= count) continue
        const k = 2 * q.leg + (q.segment - 4)
        if (q.kind !== 3 || k < 0 || k >= hit.length) throw Error('足部碰撞体无效')
        depth[k] = q.center.z - abs(q.axis.z) - q.size[0]
        hit[k] = w.food.findIndex((f) => onLiquid(q, f))
      }
    }
    // Per-leg samples for the annotated ProLN, MesoLN and MetaLN.
    // The legacy first four fields still denote only the foreleg pair.
    if (apply && count === 6) {
      // Distal (5th tarsomere) sensilla, not merely a nearby capsule.
      // Keep segment 4 in the generic contact ledger for other afferents.
      s.distalMM ??= new Float64Array(count)
      s.fourthMM ??= new Float64Array(count)
      for (let j = 0; j < count; j++) {
        const f = w.food[hit[j * 2 + 1]]
        s.distalMM[j] = f && f.sweetness > 0 ? f.sucroseMM : 0
        const proximal = w.food[hit[j * 2]]
        s.fourthMM[j] = proximal && proximal.sweetness > 0 ? proximal.sucroseMM : 0
      }
      for (let j = 2; j < count; j++) {
        const x = w.food[hit[2 * j]],
          y = w.food[hit[2 * j + 1]]
        s.tarsal[j] = max(x?.sweetness ?? 0, y?.sweetness ?? 0)
      }
    }
    const current = [0, 0, 0, 0]
    for (let k = 0; k < 4; k++) {
      const f = w.food[hit[k]],
        side = k >> 1
      if (!f) continue
      current[side] = max(current[side], f.sweetness)
      current[side + 2] = max(current[side + 2], f.aqueous)
    }
    if (apply) {
      for (let j = 0; j < 2; j++) {
        s.tarsal[j] = current[j]
        s.waterPads[j] = current[j + 2]
      }
      s.waterFoot = max(...s.waterPads)
    }
    this.last = { old, current, hit, depth, at: w.ms - 10 }
  }
}
export function wirePads(a, apply = true) {
  const surface = new TarsalSurface()
  const sample = a.jaw.sample.bind(a.jaw)
  a.pads = surface
  a.jaw.sample = function (w, b, s) {
    surface.sense(w, b, s, apply)
    return sample(w, b, s)
  }
}
