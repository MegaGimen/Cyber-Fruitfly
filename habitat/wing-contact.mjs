// Sagittal and transverse clearances at the hinge. This code belongs to
// the physical plant. The CNS only receives the resulting wing activity.
import envelope from './envelope.json' with { type: 'json' }
import { hit } from '../observe/barriers.mjs'
const { min, max, cos, sin, hypot, exp } = Math
const clip = (x) => min(1, max(0, x))
const limits = envelope.extentMM[envelope.quantiles.indexOf(0.95)]
// Integrate the obstructed *fraction of the sweep* over the empirical
// envelope. Using the maximal span throughout the cycle overestimated
// wing-tip interference and caused excessively fast descents by walls.
const quadrature = envelope.quantiles.map((q, i, t) => {
  const lo = i ? 0.5 * (q + t[i - 1]) : 0,
    hi = i < t.length - 1 ? 0.5 * (q + t[i + 1]) : 1
  return hi - lo
})
function blocked(d, k) {
  if (d > envelope.extentMM.at(-1)[k]) return 0
  let overlap = 0
  for (let i = 0; i < quadrature.length; i++) {
    const span = envelope.extentMM[i][k]
    if (span > d) overlap += quadrature[i] * (1 - d / span)
  }
  return overlap
}
const directions = [
  [1, 0, 0],
  [-1, 0, 3],
  [0, 1, 1],
  [0, -1, 4],
]
function free(w, a, dx, dy) {
  const rad = (x, f, l) => (x > 0 ? (l - f) / x : x < 0 ? (-l - f) / x : Infinity)
  let d = min(rad(dx, a.x, w.limits.x), rad(dy, a.y, w.limits.y))
  for (const box of w.boxes) if (box.height > a.z + 0.45) d = min(d, hit(a.x, a.y, dx, dy, box))
  return max(0, d)
}
export function collision(w, a, dt, cut) {
  const t = a.thorax,
    p = a.body
  t.obstruction = 0
  t.loss *= exp(-dt / 0.04)
  const strength = clip(p.stroke)
  if (cut.freeSweep || strength < 0.05) return
  // The root is conventionally 1.32 mm above the resting feet. The
  // chamber limit on the root reserves the final 0.68 mm for the cuticle.
  const cap = w.limits.z - a.z + 0.68
  const roof = blocked(cap / strength, 2)
  const c = cos(a.yaw),
    s = sin(a.yaw)
  let side = 0
  for (const [f, l, i] of directions) {
    const x = f * c - l * s,
      y = f * s + l * c
    const wall = free(w, a, x, y)
    side = max(side, blocked(wall / strength, i))
  }
  // Calibrated geometry, estimated inelastic hinge loss. A wall on
  // one side interferes with only one wing. Neither signal has a timer.
  t.obstruction = max(roof, side * 0.5)
  if (roof > 0) t.roofSeconds += dt
  if (side > 0) t.wallSeconds += dt
  const lost = 1 - (1 - t.obstruction) ** 2
  t.loss += (1 - t.loss) * lost * -Math.expm1(-dt * p.frequency)
}
