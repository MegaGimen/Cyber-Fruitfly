import { RelayRoom } from '../sap/direct.mjs'
import { WaterTaste } from '../motor/water.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
import { shape } from './cap.mjs'
import { Vector3 } from '../unified/rig_math.mjs'
// Drop-water tests deliver taste only to LB3a after actual lip contact.
// Water at the tarsi is still sensed and can influence the locomotor system.
class LipWater extends WaterTaste {
  sample(s, cut) {
    return super.sample(s, { ...cut, tarsus: true })
  }
}
export class DropRoom extends RelayRoom {
  constructor(cfg, settings = {}) {
    const key = cfg.seed ?? 4119
    super(cfg, { map: key % 8, phase: key / 2 ** 32, replaceFeet: true, ...settings })
    for (const [i, f] of this.food.entries()) {
      const kind = cfg.food[i].profile
      if (!kind) continue
      if (!['pinned', 'similar'].includes(kind)) throw Error('液面形态无效')
      f.drop = { unit: mealNL / 1000, pinned: kind === 'pinned', initial: f.r }
      f.r = shape(f).base
    }
  }
  emerge(initial) {
    const a = super.emerge(initial)
    a.brain.water = new LipWater()
    return a
  }
  step() {
    super.step()
    for (const f of this.food) if (f.drop) f.r = shape(f).base
  }
}
export { configuration } from './scenes.mjs'
// Minimum distance from the centre of a spherical liquid surface to a
// solid non-mouth ellipsoid. Including the below-floor sphere is conservative.
export function gap(part, f) {
  const cap = shape(f)
  const v = new Vector3(f.x, f.y, cap.z).sub(part.center).applyQuaternion(part.inverse)
  const coord = [v.x, v.y, v.z],
    r2 = part.size.map((v) => v * v)
  const eq = (t) => r2.reduce((s, v, i) => s + (v * coord[i] ** 2) / (t + v) ** 2, 0)
  if (eq(0) <= 1) return -cap.r
  let lo = 0,
    hi = 1
  while (eq(hi) > 1) hi *= 2
  for (let i = 0; i < 35; i++) {
    const mid = (lo + hi) * 0.5
    if (eq(mid) > 1) lo = mid
    else hi = mid
  }
  return Math.hypot(...coord.map((z, i) => (z * hi) / (hi + r2[i]))) - cap.r
}
