// Dark obstacles with a light background. The visual field has no semantic
// labels. An image packet contains only local angular light contrasts.
import { hit } from '../observe/barriers.mjs'
const { PI, cos, sin, abs, floor, ceil, atan2, max, min, exp, sqrt, log } = Math
const unit = PI / 180
export const mesh = 2.5,
  W = 360 / mesh,
  H = 180 / mesh + 1,
  N = H * W
export const phi = (j) => j * mesh - 180,
  theta = (i) => i * mesh - 90
const cosines = Float64Array.from({ length: W }, (_, j) => cos(phi(j) * unit))
const sines = Float64Array.from({ length: W }, (_, j) => sin(phi(j) * unit))
const wrap = (j) => (j < 0 ? j + W : j >= W ? j - W : j)
const stats = new Map()
function response(fullWidth) {
  if (stats.has(fullWidth)) return stats.get(fullWidth)
  const sigma = fullWidth / sqrt(8 * log(2))
  // Gaussian angular acceptance. Integrate between the upper/lower
  // silhouette edges. Build the univariate CDF to 0.025 degree steps.
  const precision = 40
  const bins = ceil(6 * sigma * precision)
  const cdf = new Float64Array(2 * bins + 1)
  for (let i = 1; i < cdf.length; i++)
    cdf[i] = cdf[i - 1] + exp(-0.5 * ((i - bins - 0.5) / (precision * sigma)) ** 2)
  const last = cdf.at(-1)
  for (let i = 1; i < cdf.length; i++) cdf[i] /= last
  const blur = []
  for (let i = 0; i < H; i++) {
    // On the sphere a degree in azimuth is shorter near the pole.
    const s = sigma / mesh / max(0.087, cos(theta(i) * unit))
    const reach = min(ceil(3.5 * s), W / 2 - 1)
    const weights = Float64Array.from({ length: reach + 1 }, (_, j) => exp(-0.5 * (j / s) ** 2))
    const total = weights.reduce((a, b) => a + 2 * b, 0) - 1
    for (let j = 0; j <= reach; j++) weights[j] /= total
    blur.push(weights)
  }
  const data = { sigma, blur, cdf, bins, precision }
  stats.set(fullWidth, data)
  return data
}
export class ImagePlane {
  constructor(fwhm = 7.7) {
    this.profile = response(fwhm)
    this.upper = new Float64Array(W)
    this.lower = new Float64Array(W)
    this.pixel = new Float64Array(N)
    this.row = new Float64Array(W)
    this.active = false
  }
  blank() {
    this.upper.fill(-90)
    this.lower.fill(-90)
    this.active = false
  }
  screen(w, a, covered = false) {
    this.blank()
    if (covered || w.cut.blind || w.light === 0 || !w.boxes.length) return this.expose()
    const co = cos(a.yaw),
      si = sin(a.yaw),
      eye = a.z + 1.32
    for (let j = 0; j < W; j++) {
      const dx = cosines[j] * co - sines[j] * si,
        dy = cosines[j] * si + sines[j] * co
      let nearest = Infinity,
        top = 0
      for (const b of w.boxes) {
        const d = hit(a.x, a.y, dx, dy, b)
        if (d > 0 && d < nearest) {
          nearest = d
          top = b.height
        }
      }
      if (nearest < Infinity) {
        this.active = true
        this.upper[j] = atan2(top - eye, nearest) / unit
        this.lower[j] = atan2(-eye, nearest) / unit
      }
    }
    return this.expose()
  }
  rectangle(center, width, height) {
    this.blank()
    for (let j = 0; j < W; j++) {
      const gap = abs(((phi(j) - center + 540) % 360) - 180)
      if (gap < width / 2) {
        this.active = true
        this.lower[j] = -height / 2
        this.upper[j] = height / 2
      }
    }
    return this.expose()
  }
  expose() {
    const { pixel, row, profile, upper, lower } = this
    if (!this.active) return pixel.fill(0)
    const { blur, cdf, bins, precision } = profile
    for (let i = 0; i < H; i++) {
      const el = theta(i)
      const weights = blur[i]
      const off = i * W
      let seen = 0
      for (let j = 0; j < W; j++) {
        const top = min(bins * 2, max(0, Math.round((upper[j] - el) * precision) + bins))
        const bottom = min(bins * 2, max(0, Math.round((lower[j] - el) * precision) + bins))
        row[j] = cdf[top] - cdf[bottom]
        seen += row[j]
      }
      if (!seen) {
        pixel.fill(0, off, off + W)
        continue
      }
      for (let j = 0; j < W; j++) {
        let sum = row[j] * weights[0]
        for (let k = 1; k < weights.length; k++) sum += (row[wrap(j + k)] + row[wrap(j - k)]) * weights[k]
        pixel[off + j] = sum
      }
    }
    return pixel
  }
}
export class Locations {
  constructor(positions) {
    this.n = positions.length
    this.a = new Uint32Array(this.n)
    this.b = new Uint32Array(this.n)
    this.dx = new Float64Array(this.n)
    this.dy = new Float64Array(this.n)
    for (let i = 0; i < this.n; i++) {
      const [az, el] = positions[i]
      const x = (az + 180) / mesh,
        y = max(0, min(H - 1, (el + 90) / mesh))
      const j = wrap(floor(x)),
        k = min(H - 2, floor(y))
      this.a[i] = j + W * k
      this.b[i] = wrap(j + 1) + W * k
      this.dx[i] = x - floor(x)
      this.dy[i] = y - k
    }
  }
  measure(image, v) {
    for (let i = 0; i < this.n; i++) {
      const a = this.a[i],
        b = this.b[i],
        dx = this.dx[i],
        dy = this.dy[i]
      const l = image[a] + dx * (image[b] - image[a])
      const h = image[a + W] + dx * (image[b + W] - image[a + W])
      v[i] = l + dy * (h - l)
    }
  }
}
