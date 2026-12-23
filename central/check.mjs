// A live preparation and replay check. The probe cannot post a motor command.
import { graph } from '../unified/native_node.mjs'
import { Observation } from './record.mjs'
import { preparedGraph } from '../unified/rivals.mjs'
import { presets, prepare } from '../meniscus/scenes.mjs'
import { type, indices } from '../sap/domain.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
const pilot = process.argv.includes('--pilot'),
  check = process.argv.includes('--check')
const dest = new URL('../results/unified/central/releases.json', import.meta.url).pathname
const tmp = process.env.CYBER_MANY_SENSES ?? dest + '.partial'
const saved = check
  ? JSON.parse(readFileSync(dest))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const write = (path) => {
  writeFileSync(path + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(path + '.tmp', path)
}
const g = preparedGraph()
assert.notEqual(g, graph)
const hash = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
const context = () => createHash('sha256')
const labels = [
  'LB3a',
  'LB3b',
  'LB3c',
  'LgAG2',
  'GNG175',
  'GNG229',
  'GNG054',
  'GNG089',
  'GNG087',
  'GNG588',
  'MN9',
  'MN7',
  'MN4a',
  'MN4b',
]
const pools = labels.map((k) => type(k).map((i) => indices[i]))
function run(key, ticks) {
  const initial = prepare(key)
  const t = new Observation(key)
  const w = t.w
  const stored = new Map()
  const rows = new Map()
  const original = hash(t.frame)
  const observer = context()
  let ledger = new IntakeLedger(w)
  const register = (a) => {
    if (rows.has(a.id)) return
    const p = a.central.port,
      n = p.cns
    assert.ok(n.graph.ids === g.ids && n.graph.links === g.links && n.graph.sign !== g.sign)
    assert.equal(a.palate.primary.brain, p)
    assert.equal(a.palate.primary.drivesWater, true)
    assert.equal(a.central.shared, a.sex === 'M')
    if (a.central.shared) assert.equal(n, a.rival.core)
    for (const b of w.flies)
      if (b !== a) {
        const peer = b.central.port.cns
        for (const k of ['current', 'spikes', 'last', 'flags', 'v', 'g', 'used', 'emission', 'silent'])
          assert.notEqual(n[k], peer[k])
        assert.notEqual(n.graph.sign, peer.graph.sign)
      }
    rows.set(a.id, {
      id: a.id,
      sex: a.sex,
      shared: a.central.shared,
      steps: 0,
      pulses: 0,
      sensory: 0,
      motor: 0,
      peak: 0,
      seen: 0,
      first: {},
      groups: {},
      drawn: 0,
      food: 0,
      water: 0,
    })
  }
  for (const a of w.flies) register(a)
  for (let i = 0; i < ticks && !t.frame.done; i++) {
    const before = w.flies.map((a) => a.central.port.cns.clock),
      prior = w.ms
    t.next()
    const f = t.frame
    if (w.flies.length !== before.length) ledger = null
    ledger?.tick(w)
    for (let j = 0; j < w.flies.length; j++) {
      const a = w.flies[j]
      register(a)
      const q = rows.get(a.id),
        n = a.central.port.cns,
        p = a.palate.primary
      const row = f.flies[j]
      assert.equal(row.id, a.id)
      assert.equal(n.clock, row.central.clock)
      assert.equal(n.clock, 100 * p.steps)
      if (j >= before.length) {
        assert.equal(n.clock, 0)
        continue
      }
      const step = n.clock - before[j]
      assert.ok(step === 0 || step === 100)
      if (!step) continue
      assert.equal(w.ms - prior, 10)
      assert.equal(n.fired, row.central.fired)
      assert.equal(n.fired, p.total)
      assert.equal(a.palate.waterTone, 0)
      assert.ok(!a.brain.water.input.some(Boolean))
      q.steps++
      q.pulses += n.fired
      q.peak = Math.max(q.peak, n.fired)
      q.sensory += n.afferents
      q.motor += n.efferent
      q.seen = n.distinct
      const mark = (tag, on) => {
        if (on) q.first[tag] ??= w.ms
      }
      const note = (name, count) => {
        mark(name, count > 0)
        q.groups[name] = (q.groups[name] ?? 0) + count
      }
      for (const [key, count] of Object.entries(row.central.cluster)) note(key, count)
      for (const [k, ids] of pools.entries()) {
        const name = labels[k],
          z = ids.reduce((s, i) => s + n.spikes[i], 0)
        assert.equal(z, p.counts[name])
        if (row.feedback) assert.equal(z, row.feedback.taste.count[name])
        note(name, z)
      }
      mark(
        'lip',
        a.jaw.last?.hit.some((x) => x >= 0),
      )
      mark('sugar', a.palate.lips.some(Boolean))
      mark('water', a.stimulus.waterLips.some(Boolean))
      mark('flow', row.feedback?.jaw?.amount > 0)
      mark('swallow', a.stats.foodNL + a.stats.waterNL > 0)
      q.drawn += row.feedback?.jaw?.amount ?? 0
      q.food = a.stats.foodNL
      q.water = a.stats.waterNL
      assert.equal(p.rank.length, p.sensory.length)
      if (row.feedback) assert.equal(row.feedback.taste.water, p.counts.LB3a)
    }
    observer.update(JSON.stringify(f))
    if (i === 0 || i === ticks - 1 || i % 25 === 0) stored.set(t.current, hash(f))
  }
  assert.equal(t.end, t.current)
  const ending = hash(t.frame)
  const time = w.ms,
    clocks = w.flies.map((a) => a.central.port.cns.clock)
  t.seek(0)
  assert.equal(hash(t.frame), original)
  for (const [i, digest] of stored) {
    t.seek(i)
    assert.equal(hash(t.frame), digest)
  }
  t.seek(0)
  while (t.current < t.end) t.next()
  assert.equal(hash(t.frame), ending)
  assert.deepEqual(
    clocks,
    w.flies.map((a) => a.central.port.cns.clock),
  )
  assert.equal(w.ms, time)
  assert.deepEqual(initial, prepare(key))
  assert.ok(w.maxError < 1e-5)
  return {
    key,
    ticks: t.end,
    ms: time,
    initial: hash(initial),
    original,
    ending,
    events: hash(t.log),
    frames: observer.digest('hex'),
    rows: Array.from(rows.values()),
    balance: ledger?.finish() ?? null,
  }
}
let i = 0
for (const [key] of presets) {
  if (pilot && !['dropHalf', 'dropSip', 'orchard', 'nursery'].includes(key)) continue
  const ticks = pilot
    ? key === 'dropHalf'
      ? 60
      : 4
    : ['dropHalf', 'dropSip', 'dropTaste', 'fruit', 'pool', 'open', 'rivals', 'orchard'].includes(key)
      ? 80
      : 4
  let record = saved[i]
  if (!record || (check && (process.argv.includes('--all') || ['dropHalf', 'orchard'].includes(key)))) {
    const now = run(key, ticks)
    if (check) assert.deepEqual(now, record)
    else {
      record = now
      saved.push(now)
      if (!pilot) write(tmp)
    }
  }
  assert.equal(record.key, key)
  console.log(
    i++,
    key,
    record.ticks,
    record.ms,
    record.rows
      .map((x) =>
        [
          x.sex,
          x.steps,
          x.pulses,
          x.groups.LB3a,
          x.groups.LB3b,
          x.groups.MN9,
          x.groups.MN7,
          x.food,
          x.water,
        ].join('/'),
      )
      .join(' '),
  )
  globalThis.gc?.()
}
assert.equal(saved.length, i)
if (!pilot) assert.equal(i, 49)
if (!pilot && !check) write(dest)
