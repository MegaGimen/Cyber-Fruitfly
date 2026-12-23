import { profile, width, wetCap, lipCap, shape, triangle } from './cap.mjs'
import assert from 'node:assert/strict'
const { PI, cos, sin } = Math
const f = { x: 0, y: 0, amount: 1, drop: { unit: 1, initial: 0.75, pinned: false } }
let checks = 0,
  error = 0
const trial = (ok, ref) => {
  assert.equal(ok, ref)
  checks++
}
for (const pinned of [false, true]) {
  f.drop.pinned = pinned
  for (const a of [0, 1e-6, 0.001, 0.01, 0.04, 0.2, 0.5, 1, 2]) {
    f.amount = a
    const g = shape(f)
    const volume = (PI * g.h * (3 * g.base * g.base + g.h * g.h)) / 6
    error = Math.max(error, Math.abs(a - volume))
    trial(Math.abs(a - volume) < 1e-12, true)
    if (!a) continue
    trial(Math.abs(g.z * g.z + g.base * g.base - g.r * g.r) < 1e-6, true)
    if (!pinned) trial(Math.abs(g.angle - profile(1).angle) < 1e-11, true)
  }
}
f.amount = 1
f.drop.pinned = false
const c = { x: 0, y: 0, ...shape(f) }
for (let step = 0; step < 32; step++) {
  const t = (2 * PI * step) / 32
  const point = (x, y, z) => ({ x: cos(t) * x - sin(t) * y, y: sin(t) * x + cos(t) * y, z })
  for (const [dz, wet] of [
    [0, true],
    [0.00001, false],
    [-0.00001, true],
  ]) {
    const z = c.h + dz
    const a = point(-2, -1, z),
      b = point(2, -1, z),
      d = point(0, 2, z)
    trial(triangle(a, b, d, c), wet)
    trial(lipCap({ points: [a, b, d], low: z }, [[0, 1, 2]], f), wet)
    trial(wetCap({ center: point(0.4, 0, z + 0.02), axis: point(1, 0, 0), size: [0.02] }, f), wet)
    trial(triangle(point(-1, 0, z), point(1, 0, z), point(3, 2, z), c), wet)
  }
  trial(triangle(point(-0.1, 0, -0.1), point(0.2, 0, -0.1), point(0, 0.2, -0.1), c), false)
  trial(triangle(point(-1, 0, -0.1), point(1, 0, -0.1), point(0, 0, 0.2), c), true)
  trial(wetCap({ center: point(0, 0, -0.021), axis: point(0.1, 0, 0), size: [0.02] }, f), false)
  trial(wetCap({ center: point(0, 0, -0.019), axis: point(0.1, 0, 0), size: [0.02] }, f), true)
  trial(
    wetCap({ center: point(0, 0, 0.1), axis: point(0.1, 0, 0), size: [0.02] }, { ...f, amount: 0 }),
    false,
  )
}
console.log(checks, error, profile(1), profile(0.2))
