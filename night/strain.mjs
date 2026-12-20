// Small-signal responses relative to nominal symmetric wing load, with
// unchanged contact counts and transmitter estimates from one specimen.
import map from './power.json' with { type: 'json' }
import net from '../motor/projections.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { clip, mean } from '../motor/connect.mjs'
import { fileURLToPath } from 'node:url'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { max, tanh } = Math
const { P, vec } = projectors(map)
const cells = (k) => map.groups[k].map((i) => map.cells[i])
const relay = cells('relay').map((q) => q[1])
const JO = cells('jo')
const sides = cells('campaniform').map((q) => q[2] - 1)
const dng = cells('drive').map((q) => q[1].startsWith('DNg02'))
for (const k of ['drive', 'boost']) assert.deepEqual(map.groups[k], net.groups[k])
// Scale convergence once with intact anatomy. A lesion neither adds
// contacts nor rescales the surviving ones.
function divisor(key) {
  const v = vec(key)
  for (const [name, edges] of Object.entries(map.edges))
    if (name.endsWith('>' + key)) {
      for (let j = 0; j < edges.length; j += 3) v[edges[j]] += edges[j + 2]
    }
  return Float64Array.from(v, (x) => 1 / max(1, x))
}
const denom = divisor('relay'),
  primary = divisor('drive'),
  post = divisor('boost')
const nominal = vec('relay')
P['campaniform>relay'](vec('campaniform').fill(0.5), nominal)
for (let i = 0; i < nominal.length; i++) nominal[i] = tanh(max(0, nominal[i] * denom[i]))
export class PressureRoute {
  constructor() {
    for (const k of Object.keys(map.groups)) this[k] = vec(k)
    this.buf = vec('relay')
    this.change = vec('campaniform')
    this.fraction = 0
  }
  run(jo, L, R, cut = {}) {
    const { campaniform, relay, buf, change, drive, boost } = this
    this.jo.set(jo)
    if (cut.joPower) this.jo.fill(0)
    for (let i = 0; i < sides.length; i++) {
      campaniform[i] = cut.wingPower ? 0.5 : clip(sides[i] ? R : L)
      change[i] = campaniform[i] - 0.5
    }
    P['jo>relay'](this.jo, buf.fill(0))
    P['campaniform>relay'](campaniform, buf)
    for (let i = 0; i < buf.length; i++) {
      const blocked = cut.powerRelay || cut[relayNames[i]]
      relay[i] += 0.54 * ((blocked ? 0 : tanh(max(0, buf[i] * denom[i])) - nominal[i]) - relay[i])
    }
    drive.fill(0)
    boost.fill(0)
    if (!cut.directPower) {
      P['jo>drive'](this.jo, drive)
      P['campaniform>drive'](change, drive)
      P['jo>boost'](this.jo, boost)
      P['campaniform>boost'](change, boost)
    }
    P['relay>drive'](relay, drive)
    P['relay>boost'](relay, boost)
    for (let i = 0; i < drive.length; i++) drive[i] *= primary[i]
    for (let i = 0; i < boost.length; i++) boost[i] *= post[i]
    return this
  }
}
const relayNames = relay
export function responses() {
  const rows = []
  for (const arm of ['intact', 'directPower', 'powerRelay', 'GNG126', 'GNG544', 'wingPower', 'joPower']) {
    for (const [name, air, l, r] of [
      ['zero', 0, 0.5, 0.5],
      ['loss', 0, 0.32, 0.32],
      ['increase', 0, 0.68, 0.68],
      ['loadLeft', 0, 0.68, 0.32],
      ['loadRight', 0, 0.32, 0.68],
      ['JO-C', -0.25, 0.5, 0.5],
      ['JO-E', 0.25, 0.5, 0.5],
      ['mixed', -0.25, 0.32, 0.32],
    ]) {
      const q = new PressureRoute()
      const j = JO.map((v) => max(0, (v[1].startsWith('JO-E') ? 1 : -1) * air))
      for (let k = 0; k < 50; k++) q.run(j, l, r, { [arm]: true })
      const drive = Array.from(q.drive)
      const n = mean(drive.filter((x, i) => dng[i]))
      const b = mean(q.boost)
      if (arm === 'intact' || name === 'loss') console.log(name, arm, +n.toFixed(4), +b.toFixed(4))
      if (name === 'zero') {
        assert.equal(n, 0)
        assert.equal(b, 0)
      }
      rows.push({ name, arm, air, l, r, drive, boost: [...q.boost], n, b })
    }
  }
  return rows
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const f = new URL('../results/night/pressure.json', import.meta.url)
  const rows = responses()
  if (process.argv.includes('--check')) assert.deepEqual(rows, JSON.parse(await readFile(f)))
  else await writeFile(f, JSON.stringify(rows) + '\n')
}
