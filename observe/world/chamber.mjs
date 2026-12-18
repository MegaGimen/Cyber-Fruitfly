// Optional free-flight chamber. The floor, ceiling and every wall are
// physical. Pattern coordinates stay in the world frame, not the animal's.
// No target altitude or numerical velocity reaches the visual network.
export const cube = Object.freeze({ x: 180, y: 180, roof: 360 })
export const period = 80
export const isCube = (habitat) => habitat === 'cube' || habitat === 'bands'
export const permitsCube = (scene) => scene === 4 || scene === 18
const { sin, cos, min, max, PI, tan } = Math

export function rangeToSide(x, y, az) {
  const dx = cos(az),
    dy = sin(az)
  return max(
    0.001,
    min((Math.sign(dx || 1) * cube.x - x) / (dx || 1e-9), (Math.sign(dy || 1) * cube.y - y) / (dy || 1e-9)),
  )
}
export function contrast(z, pattern) {
  if (z <= 0) return -1
  if (z >= cube.roof) return 1
  return pattern ? -cos(z * ((2 * PI) / period)) : 0
}
const azimuth = Float64Array.from({ length: 180 }, (_, i) => ((2 * i - 179) * PI) / 180)
const slopes = Float64Array.from({ length: 8 }, (_, i) => tan(((i - 3.5) * PI) / 56))
export class ChamberImage {
  constructor(habitat, eye) {
    this.pattern = habitat === 'bands'
    this.range = new Float64Array(180)
    this.light = new Float32Array(eye.length)
    this.direction = Uint8Array.from(eye, ([, col]) => col)
    this.tangent = Float64Array.from(eye, ([, , el]) => tan((el * PI) / 180))
  }
  sense(a, s) {
    const z = a.physical.thZ
    const { x, y, yaw } = a
    // Approximate a stabilized head. Sample a ray in each of eight
    // azimuthal sectors for the existing T4/T5 correlation detector.
    for (let k = 0; k < 8; k++) {
      const d = rangeToSide(x, y, yaw + ((k + 0.5) * PI) / 4)
      for (let j = 0; j < 8; j++) s.panorama[k * 8 + j] = contrast(z + d * slopes[j], this.pattern)
    }
    // Feed the very same scene to individual mapped eye positions in
    // the full nerve cord. Sample once per sensor update, no raster history.
    if (!this.light.length) return
    for (let k = 0; k < 180; k++) this.range[k] = rangeToSide(x, y, yaw + azimuth[k])
    for (let j = 0; j < this.light.length; j++) {
      const h = z + this.range[this.direction[j]] * this.tangent[j]
      this.light[j] = 0.55 + 0.45 * contrast(h, this.pattern)
    }
    s.chamberLight = this.light
  }
}
