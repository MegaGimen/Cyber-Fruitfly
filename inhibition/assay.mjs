// Responses to two sensory channels with an identical timing protocol.
// No interneuron or motor cell receives an injected current.
import { graph } from '../unified/native_node.mjs'
import { preparedGraph } from '../unified/rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import { current } from '../sap/receptor.mjs'
import { bristles, audit, rate } from '../bristle/receiver.mjs'
import { checkInputs, dose, maps, isolate, listed } from './project.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const full = preparedGraph()
assert.equal(full.links, graph.links)
checkInputs(full)
audit(full)
const cases = {
  intact: full,
  selective: isolate(full, 'candidate'),
  others: isolate(full, 'recurrent'),
  presynaptic: isolate(full, 'pre'),
  postsynaptic: isolate(full, 'post'),
  restore: full,
}
assert.equal(cases.selective.removed + cases.others.removed, cases.presynaptic.removed)
const folder = new URL('../results/unified/inhibition/', import.meta.url).pathname
const check = process.argv.includes('--check')
const pilot = process.argv.includes('--pilot')
const output = folder + 'interventions.json'
const tmp = process.env.CYBER_INHIBIT ?? output + '.partial'
const saved = check
  ? JSON.parse(readFileSync(output))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (path) => {
  writeFileSync(path + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(path + '.tmp', path)
}
const controls = [
  ['dry', 0],
  ['bristle', 8],
]
const set = [
  ...controls.map(([arm, delta]) => ({ mapping: 0, stim: 'blank', delta })),
  ...maps.flatMap((_, mapping) =>
    ['CAF', 'DEN'].flatMap((stim) => [0, 8].map((delta) => ({ mapping, stim, delta }))),
  ),
]
const stats = () => ({ n: 0, pre: 0, during: 0, after: 0, peak: 0, trough: 0, first: null })
function record(spec, g) {
  const { mapping, stim, delta } = spec
  const chem = dose(stim, mapping),
    n = new NerveCord(g, 0.275, 2000, 0.15)
  const events = createHash('sha256')
  const groups = Object.fromEntries(Object.keys(listed).map((name) => [name, stats()]))
  const arrays = Object.entries(listed).map(([k, ids]) => [groups[k], ids])
  const issued = []
  let total = 0,
    tail = 0
  // 0 is the beginning of the 500-ms steady chemical test window.
  // The mechanosensory deflection overlaps its middle 200 ms.
  for (let t = -50; t < 700; t++) {
    if (t === 0 || t === 500)
      for (const [i, hz] of chem) {
        const v = t === 0 ? current(hz) : 0
        n.inject(i, v)
        issued.push([i, t, v])
      }
    if (t === 150 || t === 350)
      for (const i of bristles) {
        const v = t === 150 ? current(rate(delta)) : 0
        n.inject(i, v)
        issued.push([i, t, v])
      }
    n.advance(10)
    if (t < 0 || (delta === 0 && stim === 'blank')) assert.equal(n.fired, 0)
    total += n.fired
    if (t >= 600) tail += n.fired
    if (n.fired) {
      events.update(String(t) + ' ')
      events.update(Buffer.from(n.raster().buffer))
    }
    for (const [cell, ids] of arrays)
      for (const i of ids) {
        const count = n.spikes[i]
        cell.n += count
        if (count) cell.first ??= t
        if (t < 150) cell.pre += count
        else if (t < 350) cell.during += count
        else cell.after += count
        if (t >= 150 && t < 350) {
          const v = membrane(n, i) + 52
          cell.peak = Math.max(v, cell.peak)
          cell.trough = Math.min(v, cell.trough)
        }
      }
  }
  for (const q of Object.values(groups)) {
    q.peak = +q.peak.toFixed(7)
    q.trough = +q.trough.toFixed(7) + 0
    assert.equal(q.pre + q.during + q.after, q.n)
  }
  return {
    groups,
    events: events.digest('hex'),
    total,
    tail,
    stimulus: createHash('sha256').update(JSON.stringify(issued)).digest('hex'),
  }
}
let i = 0
for (const condition of set) {
  if (pilot && condition.mapping > 0) continue
  let first
  for (const [arm, g] of Object.entries(cases)) {
    const spec = { ...condition, arm, contacts: g.removed ?? 0, owners: g.owners ?? 0 }
    let item = saved[i]
    if (!item || (check && (process.argv.includes('--all') || [0, 13, 23].includes(spec.mapping)))) {
      const t = record(condition, g)
      if (check) assert.deepEqual(t, item.t)
      else {
        item = { spec, t }
        saved.push(item)
        if (!pilot && i % 6 === 5) save(tmp)
      }
    }
    assert.deepEqual(item.spec, spec)
    const t = item.t
    first ??= t
    assert.equal(t.stimulus, first.stimulus)
    if (arm === 'restore') assert.deepEqual(t, first)
    const z = t.groups
    if (arm !== 'restore')
      console.log(
        i,
        spec.mapping,
        spec.stim,
        spec.delta,
        arm,
        t.total,
        t.tail,
        z.GNG053.n,
        z.GNG054.n,
        z.BM_Taste.during,
        z.MN7.during,
        z.MN7.peak,
      )
    if (++i % 8 === 0) globalThis.gc?.()
  }
}
assert.equal(saved.length, i)
if (!pilot) {
  assert.equal(i, 588)
  if (!check) save(output)
}
