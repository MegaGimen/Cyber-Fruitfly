import data from './geometry.json' with { type: 'json' }
const { min, max, hypot, atan2, PI } = Math
const degrees = 180 / PI
// p and q are the axes of the sampled lattice, never the index of a
// steering neuron. Limit extrapolation by intersecting a radial line
// with the convex hull of measured grid positions.
export function axis(p, q) {
  let scale = 1
  const h = data.hull
  for (let i = 0; i < h.length; i++) {
    const [a, b] = h[i],
      [c, d] = h[(i + 1) % h.length]
    const denom = (d - b) * p - (c - a) * q
    if (denom > 0) scale = min(scale, (a * d - b * c) / denom)
  }
  const u = (p * scale) / 18,
    v = (q * scale) / 18
  let x = 0,
    y = 0,
    z = 0,
    index = 0
  for (let k = 0; k <= data.degree; k++)
    for (let j = 0; j <= k; j++) {
      const [a, b, c] = data.coeff[index++]
      const f = u ** j * v ** (k - j)
      x += a * f
      y += b * f
      z += c * f
    }
  return [atan2(y, x) * degrees, atan2(z, hypot(x, y)) * degrees, scale]
}
export function sight(row, old = false, offset = 0, inner = false) {
  const sign = row[2] === 1 ? 1 : -1
  const vertical = row[6] / 2.5
  const width = (sign * row[5] - 75) / 5
  const p = (vertical + width) / 2 + offset - (inner ? 0.5 : 0)
  const q = (vertical - width) / 2 + (inner ? 0.5 : 0)
  const [az, el, scale] = old ? [75 + 5 * (p - q), 2.5 * (p + q), 1] : axis(p, q)
  return [az * sign, el, scale]
}
