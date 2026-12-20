// Isolated sensory calibration. Estimate the current scale with no controller,
// body, rewards or navigation task. Compare the same effective vertical speed
// in a textured panorama (16 mm period) and a steady uniform imposed flow.
import { MotionVision, imageBuffer, verticalImage } from '../motor/retina.mjs'
import { WindCircuit } from '../motor/periphery.mjs'
import { project as P, mean, vector } from '../motor/connect.mjs'
import geo from './arista.json' with { type: 'json' }
import { writeFile, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
function assay(v, axis, forward = 0) {
  const f = vector('flow'),
    out = vector('vertical')
  const retina = new MotionVision(),
    pixels = imageBuffer(),
    wind = new WindCircuit()
  const velocity = geo.ensemble.unit.map((row) => row[axis][0] * forward + row[axis][2] * v)
  const samples = []
  for (let step = 0; step < 100; step++) {
    const im = verticalImage(0, pixels, (2 * Math.PI * v * step * 0.01) / (14 * 16))
    retina.update(im, f, {})
    wind.sample(velocity, 1, {})
    P['flow>vertical'](f, out.fill(0), 1 / 238)
    if (step >= 50) samples.push([...out, ...wind.vertical])
  }
  const [l, r, a, b] = samples[0].map((_, i) => mean(samples.map((t) => t[i])))
  return {
    v,
    forward,
    axis: geo.axes[axis],
    retina: [l, r],
    antenna: [a, b],
    optic: (l + r) * 0.5,
    mechanical: (a + b) * 0.5,
  }
}
const all = [],
  gains = []
for (let k = 0; k < 3; k++) {
  const base = assay(0, k)
  const vals = []
  for (const v of [-140, -70, -35, -20, -10, -5, 0, 5, 10, 20, 35, 70, 140]) {
    const entry = assay(v, k)
    entry.delta = entry.optic - base.optic
    entry.scale = entry.mechanical ? entry.delta / entry.mechanical : null
    all.push(entry, assay(v, k, 35))
    if (Math.abs(v) >= 5 && Math.abs(v) <= 35) vals.push(entry.scale)
    if ([0, 20, -20].includes(v)) console.log(entry.axis, v, entry.delta, entry.mechanical, entry.scale)
  }
  vals.sort((x, y) => x - y)
  gains.push(0.5 * (vals[3] + vals[4]))
}
console.log('Median signed match', gains)
const dst = new URL('../results/night/currents.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual({ all, gains }, JSON.parse(await readFile(dst)))
else await writeFile(dst, JSON.stringify({ all, gains }) + '\n')
