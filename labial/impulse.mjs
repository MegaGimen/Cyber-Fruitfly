// A laboratory current clamp on candidate afferents. Keep intervention
// logic out of the observation room. No drive is set on an efferent cell.
import assert from 'node:assert/strict'
import { receptorCurrent } from '../unified/antenna.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import source from '../results/unified/labial/afferents.json' with { type: 'json' }
import endpoint from '../results/unified/palate/wiring.json' with { type: 'json' }
const entries = Object.entries(source.rows)
  .filter(([, r]) => r[1] === 'GNG654')
  .map(([i, r]) => ({ index: +i, id: r[0], nt: r[6], side: r[4], mapping: r[5] }))
assert.deepEqual(
  entries.map((t) => t.id),
  [131272, 238142],
)
assert.deepEqual(
  entries.map((t) => t.side),
  ['R', 'L'],
)
export const monitor = Object.fromEntries(
  ['MN4a', 'MN4b', 'MN6', 'MN7', 'MN8', 'MN9', 'LB3a', 'LB3b', 'LB3c', 'GNG108'].map((k) => [
    k,
    endpoint.groups[k],
  ]),
)
for (const t of entries) monitor['input' + t.side] = [t.index]
const groups = Object.entries(monitor)
const amp = receptorCurrent(0.001)
export function intervene(core, arm) {
  const graph = core.graph
  assert.equal(core.clock, 0)
  const filter = graph.terminalPolarity?.slice() ?? []
  let removed = 0,
    motor = 0,
    other = 0
  for (const [label, ids] of groups)
    if (!label.startsWith('input')) for (const k of ids) assert.equal(graph.ids[k], endpoint.cells[k].bodyId)
  for (const q of entries) {
    const i = q.index
    assert.ok(
      graph.ids[i] === q.id &&
        graph.sign[i] === 1 &&
        graph.sensory[i] &&
        !graph.motor[i] &&
        q.mapping === 'CB4211',
    )
    const start = graph.ptr[i],
      n = graph.ptr[i + 1] - start
    const row = graph.arbors?.[i] ?? graph.links.subarray(start, start + n)
    assert.equal(filter[i], undefined)
    const channel = new Uint8Array(row.length).fill(1)
    for (let z = 0; z < row.length; z++) {
      const dest = row[z] & 262143,
        w = row[z] >>> 18
      const forward = !!graph.motor[dest]
      if (forward) motor += w
      else other += w
      if (arm === 'silent' || (arm === 'noMotor' && forward) || (arm === 'onlyMotor' && !forward)) {
        channel[z] = 0
        removed += w
      }
    }
    if (arm !== 'intact' && arm !== 'restore') filter[i] = channel
  }
  if (removed) core.graph = { ...graph, terminalPolarity: filter }
  assert.ok(motor >= 412 && other > 0)
  return { removed, motor, other }
}
export function stimulus(core, spec) {
  const { pulses, side, arm } = spec
  const times = new Set(Array.from({ length: pulses }, (_, j) => 100 + Math.floor((j * 200) / pulses)))
  assert.equal(times.size, pulses)
  const targets = entries.filter((e) => side === 'both' || e.side === side)
  const effects = intervene(core, arm)
  const counts = {},
    first = {},
    peak = {}
  for (const [name] of groups) {
    counts[name] = 0
    peak[name] = 0
  }
  const requested = []
  let total = 0,
    terminal = 0
  function before(ms) {
    for (const q of targets) {
      const on = times.has(ms)
      if (on) requested.push([ms, q.id])
      const i = q.index
      if (!ms) assert.equal(core.current[i], 0)
      core.inject(i, on ? amp : 0)
    }
  }
  function after(ms) {
    total += core.fired
    if (ms >= 700) terminal += core.fired
    for (const [name, list] of groups)
      for (const i of list) {
        const n = core.spikes[i]
        if (n) first[name] ??= ms + 1
        counts[name] += n
        peak[name] = Math.max(peak[name], membrane(core, i) + 52)
      }
  }
  function record() {
    assert.equal(requested.length, targets.length * pulses)
    for (const k in peak) peak[k] = +peak[k].toFixed(7)
    return { effects, requested, counts, first, peak, total, terminal }
  }
  return { before, after, record }
}
// Recombine the ten 1-ms intervals in original emission order. This affects
// only the timing of reads. A zero current arm is checked against the room.
export function instrument(core, device) {
  const run = core.advance.bind(core)
  const totals = new Uint8Array(core.graph.n),
    merged = new Uint32Array(core.graph.n)
  core.advance = (steps) => {
    assert.equal(steps, 100)
    const start = core.clock / 10
    let count = 0,
      fired = 0,
      afferents = 0,
      efferent = 0,
      visited = 0
    for (let ms = start; ms < start + 10; ms++) {
      device.before(ms)
      fired += run(10)
      device.after(ms)
      afferents += core.afferents
      efferent += core.efferent
      visited += core.visited
      for (let j = 0; j < core.nEmitted; j++) {
        const i = core.emitted[j]
        if (!totals[i]) merged[count++] = i
        totals[i] += core.spikes[i]
      }
    }
    for (let j = 0; j < count; j++) {
      const i = merged[j]
      core.spikes[i] = totals[i]
      totals[i] = 0
      core.emitted[j] = i
    }
    core.nEmitted = count
    core.fired = fired
    core.afferents = afferents
    core.efferent = efferent
    core.visited = visited
    return fired
  }
}
