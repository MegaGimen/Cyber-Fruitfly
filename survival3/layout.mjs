// Preserve physical distances and perturbation times. The second batch's
// initial fly state, seeds and trajectories are never used in the chamber.
import { createHash } from 'node:crypto'
import { scene as environment } from '../survival2/layout.mjs'
export const tag = 'cyber-adult-survival-V3'
const origins = [
  [-17, -2],
  [5, 5],
  [-1, 0],
]
const draw = (i, j) => createHash('sha256').update([tag, i, j].join('/')).digest()
const perturb = (b, i, lo, hi) => lo + ((hi - lo) * b.readUInt32BE(i * 4)) / 4294967296
export function scene(i, slot, arm = 'normal') {
  const q = environment(i, slot, arm)
  const [x, y] = origins[i - 1]
  const dx = i === 2 ? 1 : -1,
    dy = i === 1 ? 1 : -1
  const mirror = (p) => ({ ...p, x: p.x * dx + 0, y: p.y * dy + 0 })
  const buf = draw(i, slot)
  q.seed = buf.readUInt32BE(0)
  q.flies = q.flies.map((_, j) => {
    const t = j ? draw(i, slot + 100) : buf
    return mirror({
      x: x + (j ? 4.5 : -0.5) + perturb(t, 1, -1.5, 1.5),
      y: y + j * 4.5 + perturb(t, 2, -1.5, 1.5),
      energy: perturb(t, 3, 0.59, 0.72),
      water: perturb(t, 4, 0.67, 0.76),
      yaw: perturb(t, 5, -Math.PI, Math.PI),
    })
  })
  q.food = q.food.map(mirror)
  q.boxes = q.boxes.map((p) => ({
    ...p,
    left: dx < 0 ? -p.right : p.left,
    right: dx < 0 ? -p.left : p.right,
    bottom: dy < 0 ? -p.top : p.bottom,
    top: dy < 0 ? -p.bottom : p.top,
  }))
  q.events = q.events.map((v) => (v.x == null ? v : mirror(v)))
  return q
}
