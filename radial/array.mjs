// Dombrovski et al. Fig. 3 and Extended Data 4a: currents only, no body.
// Four observed azimuths, both eyes, checks for tilt and retinal positions.
import { anatomy, Motion } from './motion.mjs'
import { Velocity } from './velocity.mjs'
import { locations, normal, apertureSigma } from './stimulus.mjs'
import { id, types, side, project as P, vector } from '../motor/connect.mjs'
import unit from './unit.json' with { type: 'json' }
import { writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const file = new URL('../results/unified/radial/array.json', import.meta.url)
const { PI, cos, sin, asin, atan2, max, min } = Math,
  rad = PI / 180
const exposures = [32.5, 45, 57.5, 70]
const round = (x) => +x.toFixed(8)
export function column(az, tilt, elevations = [-30, 0, 30]) {
  return elevations.map((el) => {
    const u = cos(az * rad) * cos(el * rad),
      v = sin(az * rad) * cos(el * rad),
      w = sin(el * rad)
    const x = cos(tilt * rad) * u + sin(tilt * rad) * w,
      z = cos(tilt * rad) * w - sin(tilt * rad) * u
    return locations(atan2(v, x) / rad, asin(z) / rad, anatomy.rays)
  })
}
function run(az, tilt, arm) {
  const motion = new Motion(),
    v = new Velocity(),
    x = new Float64Array(anatomy.left.length)
  const [a, b, c] = column(az, tilt)
  const sums = {},
    peaks = {},
    traces = []
  const current = vector('loom'),
    dn = vector('long'),
    gf = vector('gf')
  const index = az > 0 ? 0 : 1
  let maxLC4 = 0
  for (let j = 0; j <= 15; j++) {
    const radius = min(15, j * 2.5)
    for (let i = 0; i < x.length; i++) {
      const r = min(a[i], b[i], c[i])
      x[i] =
        arm === 'blank' || r > radius + 8.5 * apertureSigma
          ? 0
          : normal((-radius - r) / apertureSigma) - normal((radius - r) / apertureSigma)
    }
    v.step(x)
    motion.step(x)
    current.fill(0)
    if (arm !== 'noLC4') v.project(current)
    if (arm !== 'noLPLC2')
      for (let k = 0; k < anatomy.map.length; k++) current[anatomy.map[k]] = min(1, motion.out[k] / unit.peak)
    maxLC4 = max(maxLC4, v.sum[index])
    P['loom>long'](current, dn.fill(0))
    P['loom>gf'](current, gf.fill(0))
    const values = {}
    for (let i = 0; i < dn.length; i++) if (side.long[i] === index) values[types.long[i]] = dn[i]
    values.GF = gf[side.gf.indexOf(index)]
    if (arm === 'intact') traces.push([j * 10, ...Object.values(values).map(round)])
    for (const [k, w] of Object.entries(values)) {
      sums[k] = (sums[k] ?? 0) + w * (j === 0 || j === 15 ? 5 : 10)
      peaks[k] = max(peaks[k] ?? 0, w)
    }
  }
  for (const k in sums) {
    sums[k] = round(sums[k])
    peaks[k] = round(peaks[k])
  }
  return { az, tilt, arm, sums, peaks, maxLC4: round(maxLC4), traces }
}
const table = []
for (const direction of [-1, 1]) {
  for (const tilt of [20, 0, -20])
    for (const arm of tilt === 20 ? ['intact', 'noLC4', 'noLPLC2', 'blank', 'restore'] : ['intact']) {
      const data = exposures.map((a) => run(a * direction, tilt, arm))
      if (arm === 'restore')
        for (const r of data) {
          const src = table.find((v) => v.az === r.az && v.tilt === tilt && v.arm === 'intact')
          assert.deepEqual(r.sums, src.sums)
        }
      if (arm === 'blank')
        for (const r of data)
          assert.equal(
            Object.values(r.sums).reduce((a, b) => a + b),
            0,
          )
      table.push(...data)
      console.log(
        direction,
        tilt,
        arm,
        ...['DNp02', 'DNp11', 'DNp04', 'GF'].map((k) => data.map((x) => +x.sums[k].toFixed(1)).join('/')),
      )
    }
  for (const a of [15, 30, 60, 90, 105, 120, 130, 150]) table.push(run(a * direction, 20, 'extrapolate'))
}
const out = { columns: ['ms', ...Object.keys(table[0].sums)], table }
if (process.argv.includes('--check')) assert.deepEqual(out, JSON.parse(readFileSync(file)))
else writeFileSync(file, JSON.stringify(out) + '\n')
