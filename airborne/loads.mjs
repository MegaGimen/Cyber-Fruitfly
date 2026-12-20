// Read the same interpolated impulses as the mechanical solver. For a
// horizontal force at the nearest point, compute its source independently.
import table from '../night/impulse.json' with { type: 'json' }
import { clip } from '../motor/connect.mjs'
import assert from 'node:assert/strict'
const { hypot, atan2, min, max, abs } = Math
export function monitor(w) {
  const a = w.flies[0],
    c = a.mechanical,
    step = c.step.bind(c)
  const path = []
  c.step = (world, fly, dt, opt, cut) => {
    const p = a.body
    const amp = clip(p.stroke),
      rate = p.frequency / table.train.referenceHz
    const before = c.pulses,
      loss = c.dissipated,
      n = c.clipCount
    let inner = 0
    for (const b of w.boxes) {
      const x = clip(a.x, b.left, b.right) - a.x,
        y = clip(a.y, b.bottom, b.top) - a.y
      const d = hypot(x, y)
      if (
        !cut.freeSweep &&
        amp >= 0.05 &&
        rate > 0 &&
        a.z + 0.45 < b.height &&
        d > 0 &&
        d < table.distanceMM.at(-1) * amp
      )
        inner += max(0, c.sample(atan2(y / d, x / d) - a.yaw, d / amp, false)[0]) * dt * rate
    }
    step(world, fly, dt, opt, cut)
    const other = c.pulses - before - inner
    assert.ok(other >= -1e-10)
    path.push([w.ms, inner, abs(other) < 1e-10 ? 0 : other, c.dissipated - loss, c.clipCount - n])
  }
  return path
}
