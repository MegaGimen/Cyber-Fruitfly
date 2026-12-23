import { lipCap } from '../meniscus/cap.mjs'
// A closed liquid cylinder clipped against the triangulated lower lobes.
// Distance in mm. The angular pose is identical to the chamber renderer.
import { ends } from './placement.mjs'
const { min, max } = Math
export const sensorLevel = 0.25,
  oldDisplay = 0.058 + 0.105 * 0.5
const dst = (v, x, y) => (v.x - x) ** 2 + (v.y - y) ** 2
function atPlane(a, b, h) {
  const f = (h - a.z) / (b.z - a.z)
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: h }
}
function over(a, b, x, y) {
  const u = b.x - a.x,
    v = b.y - a.y
  const k = min(1, max(0, ((x - a.x) * u + (y - a.y) * v) / (u * u + v * v || 1)))
  return (x - a.x - k * u) ** 2 + (y - a.y - k * v) ** 2
}
function area(vertices, x, y, w, h) {
  const a = []
  for (let i = 0; i < 3; i++) {
    const p = vertices[i],
      q = vertices[(i + 1) % 3]
    if (p.z <= h) a.push(p)
    if (p.z <= h !== q.z <= h) a.push(atPlane(p, q, h))
  }
  let right = false,
    left = false
  for (let j = 0; j < a.length; j++) {
    const p = a[j],
      q = a[(j + 1) % a.length]
    if (over(p, q, x, y) <= w) return true
    const cross = (p.x - x) * (q.y - y) - (q.x - x) * (p.y - y)
    if (cross > 0) left = true
    if (cross < 0) right = true
  }
  return a.length >= 3 && left !== right
}
export function meets(side, index, patch, level = sensorLevel) {
  if (patch.drop) return lipCap(side, ends[index].triangles, patch)
  if (!patch.amount || side.low > level) return false
  const { x, y, r } = patch,
    w = r * r
  if (dst(side.point, x, y) <= w) return true
  const pts = side.points
  for (const p of pts) if (p.z <= level && dst(p, x, y) <= w) return true
  let top = -Infinity,
    bottom = Infinity,
    start = Infinity,
    end = -Infinity
  for (const p of pts) {
    top = max(top, p.y)
    bottom = min(bottom, p.y)
    start = min(start, p.x)
    end = max(end, p.x)
  }
  if (max(0, x - end, start - x) ** 2 + max(0, y - top, bottom - y) ** 2 > w) return false
  for (const [a, b, c] of ends[index].triangles) {
    if (min(pts[a].z, pts[b].z, pts[c].z) > level) continue
    if (area([pts[a], pts[b], pts[c]], x, y, w, level)) return true
  }
  return false
}
export function contacts(m, food, h = sensorLevel) {
  return m.sides.map((part, j) => food.findIndex((f) => meets(part, j, f, h)))
}
