// Reference peripheral stimulation. No input to interneurons or muscle.
import { receptorCurrent } from '../unified/antenna.mjs'
import wiring from '../results/unified/palate/wiring.json' with { type: 'json' }
import table from '../results/unified/palate/rates.json' with { type: 'json' }
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const reference = table.sensilla.filter((q) => q.leg === 'fore')
const f5v = reference.find((q) => q.site === 'f5v')
const others = reference.filter((q) => q !== f5v)
const active = others.filter((q) => q.sucrose[0] >= 5)
const uniform = others.reduce((s, v) => s + Math.max(0, v.net), 0) / others.length
assert.equal(active.length, 7)
assert.equal(f5v.net, 91.8)
assert.equal(table.ms[1] - table.ms[0], 500)
const order = (salt, key) =>
  createHash('sha256')
    .update('MCNS-T1-v1/' + salt + '/' + key)
    .digest()
    .readUInt32BE(0)
const permute = (arr, seed, key) => [...arr].sort((a, b) => order(seed, key + a) - order(seed, key + b))
export const modes = ['base', 'lg3', 'joint', 'mean', 'raw', 'peak']
export const points = []
for (const k of ['T1L', 'T1R'])
  for (const t of ['LgAG2', 'LgLG4', 'LgLG3']) for (const i of wiring.legs[k][t]) points.push(i)
assert.equal(points.length, new Set(points).size)
export function assignment(seed, mode) {
  assert.ok(modes.includes(mode))
  const rates = []
  for (const [side, leg] of ['T1L', 'T1R'].entries()) {
    const f = wiring.legs[leg]
    const chem = (t) => (mode === 'raw' ? t.sucrose[0] : Math.max(0, t.net))
    assert.equal(f.LgAG2.length, 2)
    const add = (i, hz, site) => rates.push({ side, i, hz, site })
    for (const i of f.LgAG2) add(i, chem(f5v), f5v.site)
    const a = permute(f.LgLG4, seed, leg + 'local')
    const b = permute(f.LgLG3, seed, leg + 'other')
    assert.ok(a.length >= active.length && b.length >= active.length)
    if (mode === 'mean' || mode === 'peak') {
      for (const i of a) add(i, mode === 'mean' ? uniform : chem(f5v), mode)
    } else
      for (const [j, v] of active.entries()) {
        if (mode !== 'lg3') add(a[j], chem(v) * (mode === 'joint' ? 0.5 : 1), v.site)
        if (mode === 'lg3' || mode === 'joint') add(b[j], chem(v) * (mode === 'joint' ? 0.5 : 1), v.site)
      }
  }
  assert.equal(new Set(rates.map((q) => q.i)).size, rates.length)
  assert.ok(rates.every((q) => q.hz >= 0 && q.hz <= 100 && points.includes(q.i)))
  return rates
}
export class Foreleg {
  constructor(params) {
    const { seed, mode, step, cut } = params
    this.cells = assignment(seed, mode)
    this.stimulus = receptorCurrent(step * 0.001)
    this.step = step
    this.phase = Float64Array.from(this.cells, (q) => order(seed, 'phase' + q.i) / 2 ** 32)
    this.delta = Float64Array.from(this.cells, (q) => q.hz * step * 0.001)
    this.events = new Uint32Array(this.cells.length)
    for (const [j, q] of this.cells.entries()) {
      const t = wiring.cells[q.i].type
      if (cut === 'both' || (cut === 'local' && t !== 'LgAG2') || (cut === 'up' && t === 'LgAG2'))
        this.delta[j] = 0
    }
  }
  apply(n, l, r) {
    for (const [j, q] of this.cells.entries()) {
      const x = q.side ? r : l
      const p = this.phase[j] + this.delta[j] * x
      const pulse = +(p >= 1)
      this.phase[j] = p - pulse
      this.events[j] += pulse
      n.inject(q.i, this.stimulus * pulse)
    }
  }
}
