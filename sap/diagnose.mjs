// Open-loop reproduction of identical tarsal contact waveforms. No measured
// spikes are injected into any relay, motor, or existing chamber.
import { RelayRoom } from './direct.mjs'
import { SweetAfferents } from './receptor.mjs'
import { type, side, indices, types } from './domain.mjs'
import { release } from '../perception/scenes.mjs'
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync, renameSync } from 'node:fs'
const path = new URL('../results/unified/sap/pads.json', import.meta.url).pathname
const check = process.argv.includes('--check'),
  pilot = process.argv.includes('--pilot')
const tmp = process.env.CYBER_EXPOSURE ?? path + '.partial'
const data = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(data) + '\n')
  renameSync(p + '.tmp', p)
}
const kinds = [
  ['intact', {}],
  ['events', { mode: 'events' }],
  ['noReturn', { block: true }],
  ['eventsOutside', { mode: 'events', block: true }],
  ['up', { noLocal: true }],
  ['upEvents', { noLocal: true, mode: 'events' }],
  ['upOutside', { noLocal: true, block: true }],
  ['upOutsideEvents', { noLocal: true, block: true, mode: 'events' }],
  ['quiet', { off: true }],
  ['pair', { steady: true }],
  ['upPair', { steady: true, noLocal: true }],
  ['noReturnPair', { steady: true, block: true }],
  [
    'allInhibit',
    {
      cuts: [
        ['DNg103', 'GNG468'],
        ['DNg103', 'GNG588'],
        ['AN27X021', 'GNG353'],
        ['GNG534', 'GNG143'],
      ],
    },
  ],
  [
    'ganglionReturn',
    {
      cuts: [
        ['DNg103', 'LgAG2'],
        ['DNg103', 'LgLG4'],
      ],
    },
  ],
  ['distal', { wide: true }],
  ['distalPair', { wide: true, noLocal: true }],
  ['restore', {}],
]
function count(d, system, c, t) {
  const n = system.brain
  d.total += system.total
  for (const [k, v] of Object.entries(system.counts)) {
    d.count[k] = (d.count[k] ?? 0) + v
    if (v) d.first[k] ??= t
  }
  for (const i of type('LgAG2')) {
    const body = n.graph.ids[i]
    if (system.spikes[i]) {
      d.site[body] ??= []
      d.site[body].push([t, system.spikes[i]])
    }
  }
  for (const k of ['GNG353', 'GNG468', 'GNG588', 'GNG143', 'GNG108', 'MN9', 'MN4a', 'MN4b']) {
    for (const i of type(k)) {
      // Evaluate the resting offset at the end of the step without changing the integrator.
      let delta = n.clock - 1 - n.last[i]
      const left = Math.max(0, delta - Math.max(0, n.refractory[i] - 1))
      const a = Math.exp(-0.005 * left),
        b = Math.exp(-0.02 * left)
      const v = a * n.v[i] + (1 - a) * n.current[i] + (n.g[i] * (a - b)) / 3
      d.max[k] = Math.max(d.max[k] ?? 0, v)
    }
  }
}
const fresh = () => ({ count: {}, first: {}, site: {}, max: {}, total: 0 })
const draw = (t, h, skin) => [t, h, ...skin]
function sample(seed, id) {
  const c = release(id)
  c.seed = seed
  const opt = { map: seed % 8, phase: seed / 2 ** 32 }
  const w = new RelayRoom(c, opt),
    [a] = w.flies
  const witness = fresh()
  const series = []
  let start = null
  while (w.ms < 4500) {
    w.step()
    const b = a.palate
    count(witness, b.primary, {}, w.ms)
    if (b.legs.some(Boolean)) start ??= w.ms
    series.push(draw(w.ms, a.h.insulin, [...b.legs, ...b.lips]))
  }
  const trials = []
  for (const [name, settings] of kinds) {
    const p = new SweetAfferents({ ...opt, ...settings })
    if (settings.block) for (const [i] of p.foot) p.brain.efficacy[i] = 0
    const recorded = fresh()
    const exposure = {}
    for (const [t, h, ...x] of series) {
      const src = x.slice(0, 10)
      const cue = x.slice(10)
      if (settings.off) {
        src.fill(0)
        cue.fill(0)
      }
      if (settings.wide)
        for (const side of [0, 1]) {
          const v = 5 * side
          src[v + 4] = Math.max(src[v + 4], src[v + 3])
        }
      if (settings.steady && start != null && t >= start) src.fill(100)
      p.sample(src, cue, h, { stGRN: !!settings.noLocal })
      count(recorded, p, settings, t)
      for (const [j, [i]] of p.foot.entries()) {
        if (types[i] !== 'LgAG2') continue
        const body = p.brain.graph.ids[i]
        exposure[body] = (exposure[body] ?? 0) + p.rank[j] / 100
      }
    }
    if (name === 'intact' || name === 'restore') assert.deepEqual(recorded, witness)
    if (name === 'quiet') assert.equal(recorded.total, 0)
    for (const q of [recorded.max, exposure]) for (const k of Object.keys(q)) q[k] = +q[k].toFixed(7)
    trials.push({ name, ...recorded, exposure })
    console.log(
      seed,
      id,
      name,
      recorded.count.LgAG2,
      recorded.count.GNG353,
      recorded.count.GNG468,
      recorded.count.GNG588,
      recorded.count.MN9,
      recorded.count.MN4b,
      recorded.max.GNG468,
    )
  }
  const segments = []
  for (const [t, h, ...y] of series) {
    const z = segments.at(-1)
    if (z && y.every((n, j) => n === z.value[j])) z.until = t
    else segments.push({ from: t - 10, until: t, value: y })
  }
  return { seed, id, start, segments, trials }
}
const grid = [
  ['fruit', 4119],
  ['fruit', 105821],
  ['screen', 891211],
  ['hungrySolo', 271723],
]
for (let i = 0; i < grid.length; i++) {
  if (pilot && i > 0) break
  const [kind, seed] = grid[i]
  if (!data[i] || (check && (!i || process.argv.includes('--all')))) {
    assert.ok(!check || data[i])
    const q = sample(seed, kind)
    if (check) assert.deepEqual(q, data[i])
    else {
      data.push(q)
      if (!pilot) save(tmp)
    }
  }
}
if (!check && !pilot) save(path)
