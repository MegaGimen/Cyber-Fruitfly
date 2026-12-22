// Optical testing only. Geometry and stimulus parameters never enter motion.mjs.
import { anatomy } from './motion.mjs'
const { sin, cos, acos, atan, PI, abs, exp, sqrt, min, max } = Math
const rad = PI / 180
export const apertureSigma = 7.7 / sqrt(8 * Math.log(2))
// Taylor evaluation of the normal CDF in the central region. Endpoints
// beyond 8.5 SD round to zero or one in double precision.
export function normal(x) {
  if (x > 8.5) return 1
  if (x < -8.5) return 0
  let term = x,
    sum = x
  for (let j = 3; j < 401; j += 2) {
    term *= (x * x) / j
    if (sum === sum + term) break
    sum += term
  }
  return max(0, min(1, 0.5 + (sum * exp(-0.5 * x * x)) / sqrt(2 * PI)))
}
export function locations(az, el, axes) {
  const a = az * rad,
    b = el * rad,
    u = cos(a) * cos(b),
    v = sin(a) * cos(b),
    w = sin(b)
  return Float64Array.from(
    { length: axes.length / 3 },
    (_, i) => acos(min(1, max(-1, axes[3 * i] * u + axes[3 * i + 1] * v + axes[3 * i + 2] * w))) / rad,
  )
}
export function slide({ az = -35, el = 0, kind = 'dark', rv = 40, extent = 45 }) {
  const r = locations(az, el, anatomy.rays)
  const x = new Float64Array(r.length)
  const active = anatomy.left.map((k) => +(k === +(az > 0)))
  const sigma = 7.7 / 2.35482
  const normalCutoff = 8.5 * sigma
  const end = rv ? 200 : 300
  const next = (time) => {
    const t = min(1, max(0, time / end))
    const size = rv
      ? atan((rv * 0.001) / ((1 - t) * end * 0.01 + (rv * 0.001) / Math.tan(extent * rad))) / rad
      : extent * t
    const angular = kind === 'recede' ? extent - size : size
    const contrast = kind === 'bright' ? 1 : -1
    for (let j = 0; j < x.length; j++) {
      if (!active[j] || kind === 'flat' || kind === 'occluded') x[j] = 0
      else if (kind === 'dim') x[j] = -min(1, (size / 30) ** 2)
      else
        x[j] =
          r[j] > angular + normalCutoff
            ? 0
            : contrast * (normal((angular - r[j]) / sigma) - normal((-angular - r[j]) / sigma))
    }
    return x
  }
  return { end, next }
}
