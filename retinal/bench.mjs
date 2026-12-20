import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { N, mesh, ImagePlane } from '../aperture/image.mjs'
import { vision, benchMean } from '../aperture/channels.mjs'
import { VisualDrive } from '../steering/field.mjs'
import { Temporal, Contrast, conditions, times, opposite, half } from './adaptation.mjs'
const r = (x) => +x.toFixed(8) || 0
const signal = new Float64Array(N)
const recorded = []
for (const [mode, options] of Object.entries(conditions)) {
  const q = new Temporal(options)
  q.measure(signal.fill(0), 0, 0.01)
  let peak = 0,
    delay = 0
  for (let j = 1; j <= 151; j++) {
    const x = q.measure(signal.fill(1), 0, 0.01)
    const ideal = options.rapid
      ? times.reduce((s, t) => s + ((0.5 * j * 0.01) / t) * Math.exp(1 - (j * 0.01) / t), 0)
      : Math.exp((-(j - 1) * 0.01 * Math.LN2) / half)
    assert.ok(Math.abs(ideal - x[0]) < 1e-11)
    if (x[0] > peak) {
      peak = x[0]
      delay = j * 10
    }
  }
  recorded.push({ mode, maximum: r(peak), delay, valueAt1_5: r(q.signal[0]) })
}
const rows = []
for (const [mode, options] of Object.entries(conditions)) {
  for (const cue of ['still', 'rotateLeft', 'rotateRight', 'expand', 'expandL', 'expandR', 'decay']) {
    const c = new VisualDrive(),
      eye = new ImagePlane()
    const rate = cue === 'rotateLeft' ? 1 : cue === 'rotateRight' ? -1 : 0
    let angular = 0
    const optic = new Contrast(options, () => angular)
    const trace = []
    for (let j = 0; j <= 70; j++) {
      const center = cue === 'expandL' ? 30 : cue === 'expandR' ? -30 : 0
      const grow = cue.startsWith('expand') ? 1 : cue === 'decay' ? -1 : 0
      const radius = grow < 0 ? 90 - j : 20 + grow * j
      const position = center - j * rate * mesh
      angular = (rate * mesh * Math.PI) / 180 / 0.01
      const pixels = eye.rectangle(position, radius, 40)
      const drive = optic.update(pixels, 0.01)
      const x = vision(c, drive, 0.01)
      const z = [j * 10, optic.level, c.current, x, ...benchMean(c)]
      assert.ok(z.every(Number.isFinite))
      trace.push(z.map(r))
    }
    const peak = Math.max(...trace.map((z) => z[1]))
    if (cue === 'still' || (options.align && rate)) assert.ok(peak < 1e-6)
    if (cue.startsWith('expand') || (rate && !options.align)) assert.ok(peak > 0.001)
    rows.push({ mode, cue, trace, peak })
    if (cue === 'rotateLeft' || cue === 'expand') console.log(mode, cue, peak)
  }
}
const file = new URL('../results/life/retinal-bench.json', import.meta.url)
const data = {
  conditions,
  times,
  opposite,
  half,
  recorded,
  rows,
  columns: 'ms peak current output LT51_L LT51_R LC33_L LC33_R LLPC1_L LLPC1_R'.split(' '),
}
if (process.argv.includes('--check')) assert.deepEqual(data, JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(data) + '\n')
