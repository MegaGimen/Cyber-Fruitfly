// Project recorded *increments* at their actual ORN sites. Neither output cells
// nor intervening cells receive stimulation in this sensory experiment.
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import { receptorCurrent } from '../unified/antenna.mjs'
import cells from './nodes.json' with { type: 'json' }
import profile from '../results/unified/mushroom/vinegar.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const g = withCompartments(graph)
const groups = { ...cells.groups }
for (const d of cells.cells) {
  assert.equal(g.ids[d.index], d.body)
  assert.equal(g.sign[d.index], d.sign)
}
for (const [name, list] of Object.entries(profile.groups))
  groups[name] = list.map(([i, id]) => {
    assert.equal(g.ids[i], id)
    return i
  })
const inputs = []
for (const r of profile.rows) {
  groups[r.glom] = r.ids.map(([i, id]) => {
    assert.equal(g.ids[i], id)
    assert.ok(g.sensory[i] && !g.motor[i])
    inputs.push({ i, id, name: r.glom, hz: r.rates })
    return i
  })
}
const count = inputs.length
assert.equal(count, 362)
assert.equal(new Set(Object.values(groups).flat()).size, Object.values(groups).flat().length)
const tag = Array(g.n)
for (const [k, x] of Object.entries(groups)) for (const i of x) tag[i] = k
const selected = new Set(cells.cells.map((t) => t.index))
const summary = () => ({ n: 0, post: 0, tail: 0, min: 0, max: 0, first: null })
const round = (x) => +x.toFixed(6) + 0
export function trial(spec, network = g, excitability = 1) {
  const { level, cut, offset, seed } = spec
  const n = new NerveCord(network, 0.275, 2000, 0.15)
  if (excitability !== 1) for (const i of groups.MBON11) n.efficacy[i] *= excitability
  for (const i of groups[cut] ?? []) n.silent[i] = 1
  const hash = createHash('sha256')
  const tally = Object.fromEntries(Object.keys(groups).map((a) => [a, summary()]))
  const one = Object.fromEntries(cells.cells.map((q) => [q.body, summary()]))
  const phase = Float64Array.from(
    inputs,
    (v) =>
      createHash('sha256')
        .update('ACV-MaleCNS-001/' + seed + '/' + v.id)
        .digest()
        .readUInt32LE(0) /
      2 ** 32,
  )
  const doses = inputs.map((q) => (level < 0 ? 0 : Math.max(0, q.hz[level] + offset)))
  const output = createHash('sha256')
  const clock = []
  let affected = 0,
    total = 0,
    tail = 0,
    post = 0
  const pulse = receptorCurrent(0.001)
  const stimulusEnd = 100 + profile.window
  for (let ms = 0; ms < 900; ms++) {
    if (ms >= 100 && ms < stimulusEnd) {
      for (let j = 0; j < count; j++) {
        const cell = inputs[j].i
        phase[j] += doses[j] * 0.001
        const go = phase[j] >= 1
        if (go) {
          phase[j]--
          affected++
          hash.update(ms + ',' + cell + '\n')
        }
        n.inject(cell, go ? pulse : 0)
      }
    } else if (ms === stimulusEnd) for (const q of inputs) n.inject(q.i, 0)
    n.advance(10)
    if (ms < 100) assert.equal(n.fired, 0)
    total += n.fired
    if (ms >= stimulusEnd) post += n.fired
    if (ms >= 800) tail += n.fired
    for (let k = 0; k < n.nEmitted; k++) {
      const i = n.emitted[k],
        value = n.spikes[i]
      output.update([ms, i, value].join(',') + '\n')
      if (!tag[i]) continue
      for (const stat of selected.has(i) ? [tally[tag[i]], one[g.ids[i]]] : [tally[tag[i]]]) {
        stat.n += value
        stat.first ??= ms - 100
        if (ms >= stimulusEnd) stat.post += value
        if (ms >= 800) stat.tail += value
      }
    }
    for (const v of cells.cells) {
      const u = membrane(n, v.index) + 52
      for (const x of [one[v.body], tally[v.label]]) {
        x.min = Math.min(x.min, u)
        x.max = Math.max(x.max, u)
      }
    }
    if ((ms + 1) % 50 === 0) clock.push([ms + 1, ...cells.cells.map((d) => round(membrane(n, d.index) + 52))])
  }
  for (const v of [...Object.values(one), ...Object.values(tally)]) {
    v.min = round(v.min)
    v.max = round(v.max)
  }
  if (level < 0) assert.equal(total, 0)
  if (cut) assert.equal(tally[cut].n, 0)
  return {
    spec,
    requested: affected,
    input: hash.digest('hex'),
    total,
    post,
    tail,
    output: output.digest('hex'),
    one,
    tally,
    clock,
  }
}

export { g, groups, profile, inputs }
