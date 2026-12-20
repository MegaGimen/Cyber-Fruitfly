import { hit } from '../observe/barriers.mjs'
import { mean } from '../motor/connect.mjs'
const { min, max, cos, sin } = Math
const clip = (x) => max(0, min(1, x))
function contact(w, a, x, y, z) {
  let first = 1
  const vx = x > 0 ? (w.limits.x - a.x) / x : x < 0 ? (-w.limits.x - a.x) / x : Infinity
  const vy = y > 0 ? (w.limits.y - a.y) / y : y < 0 ? (-w.limits.y - a.y) / y : Infinity
  first = min(vx, vy)
  for (const b of w.boxes) {
    const t = hit(a.x, a.y, x, y, b)
    if (t > 0 && t <= 1 && a.z + 1.32 + t * (z - 1.32) <= b.height) first = min(first, t)
  }
  return first > 0 && first <= 1 ? first : 0
}
export function probe(w, a, s, options) {
  const c = cos(a.yaw),
    u = sin(a.yaw),
    step = clip(1.25 * a.mech.limb[4]),
    swing = a.mech.swing
  let antenna = false,
    foreleg = false
  for (const side of [1, -1]) {
    const posture = 1 - step + step * clip(0.57 + 1.36 * side * cos(swing))
    for (const leg of [false, true]) {
      if (leg ? options.noLeg : options.noAntenna) continue
      const fore = leg ? 1.1 + 0.28 * side * step * sin(swing) : 0.96
      const transverse = side * (leg ? 0.98 : 0.13)
      const z = leg ? 0.1 + 0.24 * (1 - posture) : 1.15 - 0.5 * a.proboscis
      const t = contact(w, a, c * fore - u * transverse, u * fore + c * transverse, z)
      if (!t || fore * t <= 0.35) continue
      if (leg) foreleg = true
      else antenna = true
      const strength = leg ? 0.58 : 1
      const lateral = transverse * t
      s.bristleL = max(s.bristleL, strength * clip(1 + 2.2 * lateral))
      s.bristleR = max(s.bristleR, strength * clip(1 - 2.2 * lateral))
    }
  }
  return { antenna, foreleg }
}
export function extend(w, options = {}) {
  const a = w.flies[0],
    t = a.thorax,
    feedback = t.feedback.bind(t)
  const measure = { antenna: 0, foreleg: 0, either: 0, changed: 0, tla: 0, mdn: 0 }
  let last = w.ms
  t.feedback = (fly, s, cut) => {
    const ms = w.ms - last
    last = w.ms
    if (!options.disabled && !cut.bristle) {
      const l = s.bristleL,
        r = s.bristleR
      const { antenna, foreleg } = probe(w, fly, s, options)
      if (antenna) measure.antenna += ms
      if (foreleg) measure.foreleg += ms
      if (antenna || foreleg) measure.either += ms
      if (l !== s.bristleL || r !== s.bristleR) measure.changed += ms
    }
    feedback(fly, s, cut)
    measure.tla += ms * mean(fly.brain.legs.tla)
    measure.mdn += ms * mean(fly.brain.legs.mdn)
  }
  return measure
}
