// Independent bench. Use constant bilateral locomotor input and inspect
// activity. There is no body position or desired turning response here.
import { LinkedLegs, equalize, footprint } from './mdn.mjs'
import { VisualLegs } from './physiology.mjs'
import { Approach } from './circuit.mjs'
import net from './contacts.json' with { type: 'json' }
import { mean, leg, types } from '../motor/connect.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { abs, max, min } = Math
const r = (x) => {
  assert.ok(Number.isFinite(x))
  const rounded = +x.toFixed(7)
  return rounded === 0 ? 0 : rounded
}
const configs = {
  prior: null,
  both: {},
  noGap: { cut: { MDNgap: true } },
  noInhibitor: { cut: { IN12B003: true } },
  disconnected: { cut: { MDNgap: true, IN12B003: true } },
  half: { gap: 0.5 },
  double: { gap: 2 },
  unit: { rateScale: 1 },
  extensor: { cut: { extensorOnly: true } },
}
const schema =
  'ms mdnLeft mdnRight leftRelay rightRelay t3LExtCurrent t3RExtCurrent t3LExtLoss t3RExtLoss t3LRate t3RRate strideL strideR reverseL reverseR foreL foreR midL midR'.split(
    ' ',
  )
const terms = (pop) => net.groups[pop].map((i) => net.cells[i][2])
const mdn = terms('backward'),
  lc16 = terms('approach')
const s = { foot: 1, bristleL: 0, bristleR: 0 }
const bins = (v) => [0.5 * (v[0] + v[1]), 0.5 * (v[2] + v[3])]
const response = (kind, side, mode) => {
  const opt = configs[mode],
    cut = opt?.cut ?? {}
  const image = new Approach({ edges: true, rapid: true, tripod: true, scale: 1, highpass: 0.75 })
  const b = opt ? new LinkedLegs().addCircuit(opt) : new VisualLegs()
  b.image = image
  const trace = []
  let total = 0,
    asymmetry = 0,
    relief = 0,
    loss = 0,
    stance = 0
  for (let k = 1; k <= 250; k++) {
    const early = k <= 50
    const source = kind === 'LC16' ? lc16 : mdn
    const v = kind === 'LC16' ? image.approach : image.backward
    for (let j = 0; j < v.length; j++) v[j] = +(!early && (side === 0 || source[j] === side))
    if (kind === 'LC16') image.project(0.01, {})
    image.observation = mean(image.backward)
    b.touchDrive(s, cut)
    b.update(0.55, 0, 0, 1, cut)
    const [l, t] = bins(b.mdn)
    const ext = b.atExtensor ?? [0, 0, 0, 0, 0, 0],
      down = b.jointChange ?? [0, 0, 0, 0, 0, 0]
    const q = [
      k * 10,
      l,
      t,
      ...(b.suppression ?? [0, 0]),
      ext[4],
      ext[5],
      down[4],
      down[5],
      b.rate[4],
      b.rate[5],
      b.stride[4],
      b.stride[5],
      b.rev[4],
      b.rev[5],
      b.rate[0],
      b.rate[1],
      b.rate[2],
      b.rate[3],
    ]
    assert.equal(q.length, schema.length)
    assert.ok(q.every(Number.isFinite))
    assert.ok(down[4] <= 1e-8 && down[5] <= 1e-8)
    assert.ok(b.mn.every((x) => x >= -1e-8))
    if (!early && k <= 120) {
      total += l + t
      asymmetry += Math.abs(l - t)
      relief -= ext[4] + ext[5]
      loss -= down[4] + down[5]
      stance += Math.abs(b.rev[4] - b.rev[5])
    }
    if (k % 5 === 0) trace.push(q.map(r))
  }
  return {
    kind,
    side,
    mode,
    activity: r(total / 140),
    bias: r(asymmetry / 70),
    drive: r(relief / 70),
    decrement: r(loss / 70),
    difference: r(stance / 70),
    trace,
  }
}
for (const k of [0, 0.5, 1, 2]) {
  const v = Float64Array.of(0.78, 0.12, 0.1, 0.4)
  const mu = mean(v),
    spread = max(...v) - min(...v)
  equalize(v, k)
  assert.ok(abs(mean(v) - mu) < 1e-12)
  if (k) assert.ok(max(...v) - min(...v) < spread)
  const z = [0.3, 0.3, 0.3, 0.3]
  equalize(z, k)
  assert.deepEqual(z, [0.3, 0.3, 0.3, 0.3])
}
const rows = []
for (const kind of ['MDN', 'LC16'])
  for (const side of [1, 2, 0]) {
    const values = {}
    for (const mode of Object.keys(configs)) {
      const q = response(kind, side, mode)
      if (mode === 'disconnected') assert.deepEqual(q.trace, values.prior.trace)
      rows.push(q)
      values[mode] = q
    }
    for (const mode of ['prior', 'both', 'noGap', 'noInhibitor']) {
      const x = values[mode]
      if (kind === 'MDN') console.log(kind, side, mode, x.activity, x.bias, x.drive, x.decrement)
    }
  }
const doc = { footprint, schema, configs, rows }
const file = new URL('../results/life/electrical.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual(JSON.parse(await readFile(file)), doc)
else await writeFile(file, JSON.stringify(doc) + '\n')
