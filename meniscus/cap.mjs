// A sessile liquid volume in mm³ = µL. Surface code has no motor outputs.
const { cbrt, hypot, max, min, PI, sinh, asinh, sqrt } = Math
export const width = (volume) => 0.75 * cbrt(volume)
export function profile(volume, base = width(volume)) {
  if (!Number.isFinite(volume + base) || base < 0 || volume < 0) throw Error('无效液量或底径')
  if (!volume) return { volume: 0, base: 0, h: 0, z: 0, r: 0, edge: 0, angle: 0 }
  if (!base) throw Error('液滴底面为零')
  const h = 2 * base * sinh(asinh((3 * volume) / (PI * base ** 3)) / 3)
  const r = (h * h + base * base) / (2 * h)
  return { volume, base, h, z: h - r, r, edge: h > r ? r : base, angle: 2 * Math.atan2(h, base) }
}
export function shape(f) {
  const volume = max(0, f.amount * f.drop.unit)
  return profile(volume, f.drop.pinned ? f.drop.initial : width(volume))
}
export function wetCap(pad, f) {
  const c = shape(f)
  if (!c.volume) return false
  const p = pad.center,
    d = pad.axis,
    a = pad.size[0]
  const x = p.x - f.x,
    y = p.y - f.y
  if (hypot(x, y) > c.edge + a + hypot(d.x, d.y) || p.z - Math.abs(d.z) > c.h + a || p.z + Math.abs(d.z) < -a)
    return false
  // Closest point of a solid spherical cap: interior, sphere or base disk.
  function probe(t) {
    const u = x + d.x * t,
      v = y + d.y * t,
      h = p.z + d.z * t,
      w = h - c.z
    const length = hypot(u, v, w)
    if (h >= 0 && length <= c.r) return 0
    const part = length > c.r ? c.r / length : 1
    let dx, dy, dz
    if (length > c.r && c.z + w * part >= 0) {
      dx = u * (1 - part)
      dy = v * (1 - part)
      dz = w * (1 - part)
    } else {
      const scale = max(0, 1 - c.base / (hypot(u, v) || 1e-15))
      dx = u * scale
      dy = v * scale
      dz = h
    }
    if (dx * dx + dy * dy + dz * dz <= a * a + 1e-15) return 0
    const slope = dx * d.x + dy * d.y + dz * d.z
    return slope < 0 ? -1 : slope > 0 ? 1 : 2
  }
  let lo = -1,
    hi = 1
  const a0 = probe(lo)
  if (a0 >= 0) return !a0
  const a1 = probe(hi)
  if (a1 <= 0 || a1 === 2) return !a1
  for (let i = 0; i < 34; i++) {
    const t = (lo + hi) / 2,
      v = probe(t)
    if (v === 0 || v === 2) return !v
    if (v < 0) lo = t
    else hi = t
  }
  return false
}
function dist(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2
}
function edge(a, b, c) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z
  const t = min(
    1,
    max(0, ((c.x - a.x) * x + (c.y - a.y) * y + (c.z - a.z) * z) / (x * x + y * y + z * z || 1)),
  )
  return (a.x + x * t - c.x) ** 2 + (a.y + y * t - c.y) ** 2 + (a.z + z * t - c.z) ** 2
}
// Projection onto a triangle, falling back to its three segments.
export function pointTriangle(a, b, c, p) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z
  const u = c.x - a.x,
    v = c.y - a.y,
    w = c.z - a.z
  const g = p.x - a.x,
    h = p.y - a.y,
    k = p.z - a.z
  const xx = x * x + y * y + z * z,
    uu = u * u + v * v + w * w,
    xu = x * u + y * v + z * w
  const gx = g * x + h * y + k * z,
    gu = g * u + h * v + k * w
  const den = xx * uu - xu * xu
  if (den > 1e-28) {
    const l = (uu * gx - xu * gu) / den,
      m = (xx * gu - xu * gx) / den
    if (l >= 0 && m >= 0 && l + m <= 1)
      return (g - l * x - m * u) ** 2 + (h - l * y - m * v) ** 2 + (k - l * z - m * w) ** 2
  }
  return min(edge(a, b, p), edge(a, c, p), edge(b, c, p))
}
export function triangle(a, b, c, p) {
  if (max(a.z, b.z, c.z) < 0) return false
  if (min(a.z, b.z, c.z) >= 0) return pointTriangle(a, b, c, p) <= p.r * p.r + 1e-15
  const polygon = [],
    src = [a, b, c]
  for (let i = 0; i < 3; i++) {
    const x = src[i],
      y = src[(i + 1) % 3]
    if (x.z >= 0) polygon.push(x)
    if ((x.z > 0 && y.z < 0) || (x.z < 0 && y.z > 0)) {
      const t = x.z / (x.z - y.z)
      polygon.push({ x: x.x + (y.x - x.x) * t, y: x.y + (y.y - x.y) * t, z: 0 })
    }
  }
  if (polygon.length === 1) return dist(polygon[0], p) <= p.r * p.r + 1e-15
  if (polygon.length === 2) return edge(...polygon, p) <= p.r * p.r + 1e-15
  for (let i = 2; i < polygon.length; i++)
    if (pointTriangle(polygon[0], polygon[i - 1], polygon[i], p) <= p.r * p.r + 1e-15) return true
  return false
}
export function lipCap(side, faces, f) {
  const q = shape(f)
  if (!q.volume || side.low > q.h + 1e-12) return false
  const center = { x: f.x, y: f.y, z: q.z, r: q.r }
  const pts = side.points
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const p of pts) {
    if (p.z >= 0 && dist(p, center) <= q.r * q.r + 1e-15) return true
    x0 = min(x0, p.x)
    x1 = max(x1, p.x)
    y0 = min(y0, p.y)
    y1 = max(y1, p.y)
  }
  if (hypot(max(0, x0 - f.x, f.x - x1), max(0, y0 - f.y, f.y - y1)) > q.edge) return false
  for (const [i, j, k] of faces) if (triangle(pts[i], pts[j], pts[k], center)) return true
  return false
}
