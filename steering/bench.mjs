import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { VisualDrive, uniform, angles, reference } from './field.mjs'
const round = (x) => +x.toFixed(8) || 0
export const modes = {
  full: {},
  noLT: { cut: { LT51: true } },
  noLC: { cut: { LC33: true } },
  noMotion: { cut: { LLPC1: true } },
  noFast: { cut: { DNa02: true } },
  noSlow: { cut: { DNa01: true } },
  noDirect: { cut: { noDirect: true } },
  noRelay: { cut: { noRelay: true } },
  reversed: { params: { positiveGlut: true } },
  signed: { params: { signed: true } },
  feedback: { params: { feedback: true } },
  disconnected: { cut: { disconnect: true } },
}
export const scenes = {
  blank: () => angles.map(() => 0),
  left: () => uniform(1),
  right: () => uniform(-1),
  both: () => uniform(0),
  front: () => angles.map((v) => +(v === 0)),
  outwardL: (t) => bar(1, t),
  outwardR: (t) => bar(-1, t),
  inwardL: (t) => bar(1, 0.6 - t),
  inwardR: (t) => bar(-1, 0.6 - t),
}
function bar(side, t) {
  return angles.map((x) => Math.exp(-(((x - side * t * 2.25) / 0.28) ** 2)))
}
const rows = []
for (const [name, m] of Object.entries(modes)) {
  for (const [scene, stimulus] of Object.entries(scenes)) {
    const f = new VisualDrive(m.params)
    const trace = []
    for (let k = -39; k <= 85; k++) {
      const eye = k <= 0 || k > 60 ? scenes.blank() : stimulus(k * 0.01)
      const output = f.signal(eye, 0.01, m.cut)
      if (k <= 0 || scene === 'blank' || name === 'disconnected') assert.equal(output, 0)
      const z = [k * 10, f.low, f.high, f.delta, f.current, output, ...f.output, ...f.relay]
      assert.ok(z.every(Number.isFinite))
      if (k >= 0) trace.push(z.map(round))
    }
    rows.push({ name, scene, trace })
    if (scene === 'left' || scene === 'right')
      console.log(
        name,
        scene,
        trace[15]
          .slice(1, 6)
          .map((x) => x.toFixed(3))
          .join(' '),
        trace[45][5].toFixed(3),
      )
  }
}
const data = {
  modes,
  reference,
  angles,
  columns: 'ms delta01 delta02 transient current signal dn0 dn1 dn2 dn3 relay0 relay1 relay2 relay3'.split(
    ' ',
  ),
  rows,
}
const name = new URL('../results/life/visual-steer.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual(data, JSON.parse(await readFile(name)))
else await writeFile(name, JSON.stringify(data) + '\n')
console.log('reference', reference)
