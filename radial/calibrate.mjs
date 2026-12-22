// Independent one-disk calibration. No body states or motor output.
import { anatomy, Motion } from './motion.mjs'
import { Local, boundary } from './terminal.mjs'
import { normal, locations, apertureSigma } from './stimulus.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { PI, tan, atan2, max } = Math
export function reference(rv = 40, az = -45) {
  const q = rv / 1000,
    end = q / tan((31.5 * PI) / 180),
    duration = q / tan((5 * PI) / 180) - end
  const dist = locations(az, 0, anatomy.rays)
  return Array.from({ length: Math.ceil((duration + 1) * 100) }, (_, j) => {
    const a = (atan2(q, end + max(0, duration - j * 0.01)) * 180) / PI
    return Float64Array.from(dist, (r, i) =>
      anatomy.rays[3 * i] < 0 ? 0 : normal((-a - r) / apertureSigma) - normal((a - r) / apertureSigma),
    )
  })
}
const frames = reference()
function calibrate() {
  let t = 0,
    l = 0
  let m = new Motion()
  for (const x of frames) {
    m.step(x)
    for (let i = 0; i < m.T.length; i++) if (!anatomy.on[i]) t = max(t, m.T[i])
    for (const value of m.out) l = max(l, value)
  }
  const result = { t, l, lc4: 0, raw: 0, alone: 0 }
  m = new Motion()
  const aff = new Local()
  const out = new Float64Array(126)
  for (const x of frames) {
    m.step(x)
    aff.step(x, m)
    aff.read(out, { t, l })
    result.lc4 = max(result.lc4, ...out)
    aff.read(out, { t: 1, l: 1 })
    result.raw = max(result.raw, ...out)
    result.alone = max(result.alone, ...aff.v)
  }
  for (const k in result) {
    assert.ok(result[k] > 0)
    result[k] = +result[k].toPrecision(12)
  }
  return result
}
const dest = new URL('./measure.json', import.meta.url)
const q = calibrate()
if (process.argv.includes('--check')) assert.deepEqual(JSON.parse(readFileSync(dest)), q)
else writeFileSync(dest, JSON.stringify(q) + '\n')
console.log(q)
