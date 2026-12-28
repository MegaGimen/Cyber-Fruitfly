// Rigid labellar contact of either lobe with an existing patch.
// A leg, body centre or proximity alone can never supply fluid.
import { EmergenceRoom } from '../emergence/room.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { build, placeMouth } from './placement.mjs'
import { contacts, sensorLevel } from './wet.mjs'
import posture from './body.json' with { type: 'json' }
const { max, min } = Math
export function mechanical(x, j) {
  const t = min(1, max(0, x)) * (posture.rows.length - 1)
  const i = min(posture.rows.length - 2, Math.floor(t))
  const l = posture.rows[i][j]
  return l + (posture.rows[i + 1][j] - l) * (t - i)
}
class MouthSurface {
  constructor(scheme) {
    this.scheme = scheme
    this.rig = build()
    this.last = null
  }
  orient(p, a) {
    const load = this.scheme === 'outline' ? 0 : min(1, max(0, a.mech.foot))
    // Differential displacement of the thorax under foreleg loading.
    // No world, food coordinates or target height enter this calculation.
    p.settle = load * mechanical(p.hinge, 0)
    p.nod = load * mechanical(p.hinge, 1)
    if (this.scheme === 'servo') {
      p.oralAngles = {
        head: mechanical(p.pump, 2),
        head_abduct: 0.018 * p.turn,
        rostrum: mechanical(p.pump, 3),
        haustellum: mechanical(p.hinge, 4) - 0.11 * p.bolus + 0.085 * p.gulp,
        labrum_left: mechanical(p.labL, 5),
        labrum_right: mechanical(p.labR, 6),
      }
    }
  }
  inlet(w, a, liquid) {
    if (!liquid) return null
    const before = this.last
    if (!before || before.index < 0 || w.food[before.index] !== liquid || before.at !== w.ms - 10)
      throw Error('取液采样源不对应')
    const pose = skinPose(a)
    pose.wingRatio = a.deployment?.r ?? 1
    const tissue = placeMouth(pose, this.rig)
    const hit = contacts(tissue, w.food, sensorLevel)
    const after = { at: w.ms, hit, low: tissue.low, pose }
    before.valve = after
    return permeable(before, after) ? liquid : null
  }
  sample(w, a, s) {
    s.lipTouch.fill(0)
    s.waterLips.fill(0)
    s.sweet = 0
    if (a.thirstCandidate?.circuit?.gustation) {
      ;(s.sweetLips ??= new Float64Array(2)).fill(0)
      ;(s.sweetLipsMM ??= new Float64Array(2)).fill(0)
    }
    this.last = null
    // Cheap broad phase. The reach bound follows from the sum of the
    // anatomical link lengths plus the radius of the distal mesh.
    if (!w.food.some((v) => v.amount > 0 && (a.x - v.x) ** 2 + (a.y - v.y) ** 2 <= (v.r + 3) ** 2))
      return null
    const p = skinPose(a)
    placeMouth(p, this.rig)
    const hit = contacts(this.rig, w.food, sensorLevel)
    let liquid = null
    for (let i = 0; i < 2; i++) {
      if (hit[i] < 0) continue
      const f = w.food[hit[i]]
      s.lipTouch[i] = 1
      s.waterLips[i] = f.aqueous
      if (s.sweetLips) {
        s.sweetLips[i] = f.sweetness
        s.sweetLipsMM[i] = f.sucroseMM
      }
      s.sweet = max(s.sweet, f.sweetness)
      if (!f.dry) liquid = f
    }
    // One pre-movement snapshot, so the camera can show precisely which
    // tissue points were used. Keep the measured source separate from the
    // accounting of material transferred later during this same step.
    p.wingRatio = a.deployment?.r ?? 1
    const index = liquid ? w.food.indexOf(liquid) : -1
    this.last = {
      hit,
      low: this.rig.low,
      direction: this.rig.direction,
      at: w.ms - 10,
      pose: p,
      index,
      before: index < 0 ? 0 : a.stats.intakeBySource[index],
    }
    return liquid
  }
}
export class LipRoom extends EmergenceRoom {
  constructor(cfg, { scheme = 'support' } = {}) {
    super(cfg)
    if (!['support', 'outline', 'servo'].includes(scheme)) throw Error('未知口器配置')
    this.mouthModel = scheme
    for (const a of this.flies) a.jaw = new MouthSurface(scheme)
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.mouthModel) a.jaw = new MouthSurface(this.mouthModel)
    return a
  }
}

// At both ends of the step, one and the same wetted lobe must connect
// the liquid to the aperture. Downstream flow remains pressure driven.
export function permeable(before, after) {
  const k = before.index,
    p = after.pose
  if (k < 0 || !(p.hinge > 0)) return false
  return before.hit.some((v, i) => v === k && after.hit[i] === k && (i ? p.labR : p.labL) > 0)
}
export class ContactRoom extends LipRoom {
  constructor(cfg) {
    super(cfg)
    this.checkInlet = true
  }
}
