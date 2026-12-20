// A 2 degree panorama. The renderer is the only part of this experiment
// with access to the positions of opaque surfaces. CCW is positive.
import { hit } from '../observe/barriers.mjs'
const { PI, hypot, atan2, min, max, cos, sin, abs } = Math
export const rad = PI / 180
export const columns = 180
export const azimuth = (j) => 2 * j - 179
const x = Float64Array.from({ length: columns }, (_, j) => cos(azimuth(j) * rad))
const y = Float64Array.from({ length: columns }, (_, j) => sin(azimuth(j) * rad))
export class Panorama {
  constructor() {
    this.upper = new Float64Array(columns)
    this.lower = new Float64Array(columns)
    this.dark = new Float64Array(columns)
  }
  blank() {
    this.upper.fill(0)
    this.lower.fill(0)
    this.dark.fill(0)
  }
  // For artificial screen tests only. No extra cue reaches the circuit.
  square(center, width, height, elevation = 0) {
    this.blank()
    for (let i = 0; i < columns; i++) {
      const overlap = max(0, min(2, width / 2 + 1 - abs(azimuth(i) - center)))
      if (!overlap) continue
      this.dark[i] = overlap * 0.5
      this.upper[i] = elevation + height * 0.5
      this.lower[i] = elevation - height * 0.5
    }
  }
  render(w, a) {
    this.blank()
    const horizontal = cos(a.yaw),
      vertical = sin(a.yaw)
    const cx = a.x,
      cy = a.y
    const eye = a.physical.thZ
    if (w.cut.blind) return
    const walls = w.variant === 'touch' || w.variant === 'passive' ? [] : w.boxes
    for (let i = 0; i < columns; i++) {
      const dx = x[i] * horizontal - y[i] * vertical,
        dy = x[i] * vertical + y[i] * horizontal
      let depth = Infinity,
        top = 0,
        bottom = 0
      for (const b of walls) {
        const d = hit(cx, cy, dx, dy, b)
        if (d < depth && d > 0) {
          depth = d
          top = b.height
          bottom = 0
        }
      }
      // Project other thoraces as opaque bodies with a circular section.
      // The cup and back wall are neutral grey. The outer room edges still
      // reach the existing motion, polarization and contrast sensors.
      for (const b of w.flies) {
        if (b === a) continue
        const u = b.x - cx,
          v = b.y - cy
        const d = u * dx + v * dy,
          tangent = u * dy - v * dx
        if (d <= 0 || d >= depth || abs(tangent) > 0.85) continue
        depth = d
        const h = Math.sqrt(0.85 ** 2 - tangent ** 2)
        top = b.physical.thZ + h
        bottom = b.physical.thZ - h
      }
      if (Number.isFinite(depth)) {
        this.dark[i] = 1
        this.upper[i] = atan2(top - eye, depth) / rad
        this.lower[i] = atan2(bottom - eye, depth) / rad
      }
    }
  }
}
