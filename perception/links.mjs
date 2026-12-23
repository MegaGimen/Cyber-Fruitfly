// Paired anatomical disconnections. Only the outgoing terminals of the
// specified presynaptic cell(s) onto the indicated target(s) are silenced.
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { readout } from '../unified/rivals.mjs'
import { IrRoom } from '../unified/ir52_room.mjs'
import { treatments } from '../unified/ir52_conditions.mjs'
import { release } from '../radial/scenes.mjs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const root = new URL('../results/unified/', import.meta.url).pathname
const timeline = JSON.parse(readFileSync(root + 'perception/timing.json'))
const passive = process.argv.includes('--cable')
const feedback = process.argv.includes('--parallel')
const delayed = process.argv.includes('--delayed')
const long = process.argv.includes('--long'),
  check = process.argv.includes('--check')
assert.ok(+passive + +feedback + +delayed <= 1)
const prefix = passive ? 'gain' : feedback ? 'parallel' : delayed ? 'delayed' : 'links'
const out = root + 'perception/' + prefix + (long ? '_long' : '') + '.json',
  tmp = process.env.CYBER_CONNECTIONS ?? out + '.partial'
const g = withCompartments(graph)
const sets = new Map()
const types = []
for (const [i, line] of readFileSync(new URL('../native_fly/graph/nodes.csv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .entries()) {
  const q = line.trim().split(',')
  assert.equal(g.ids[i], +q[1])
  const name = q.slice(3).join(',') || '?'
  if (!sets.has(name)) sets.set(name, [])
  sets.get(name).push(i)
  types[i] = name
}
const groups = [
  'WG1',
  'LgLG2',
  'AN05B102d',
  'DA1_vPN',
  'LHAV4a4',
  'DA1_lPN',
  'AL-AST1',
  'v2LN36',
  'VA1v_adPN',
  'LH007m',
  'LH008m',
  'pIP10',
]
for (const name of groups) assert.ok(sets.has(name))
const interventions = new Map([['intact', []]])
function include(source, target, name) {
  const label = name ?? source + '>' + target
  if (interventions.has(label)) return
  const ids = (k) => (typeof k === 'string' ? sets.get(k) : [k])
  const from = ids(source),
    to = ids(target)
  assert.ok(from && to)
  const rows = []
  for (const i of from) {
    const a = g.arbors[i],
      w = a ?? g.links
    const start = a ? 0 : g.ptr[i]
    for (let j = start; j < (a ? a.length : g.ptr[i + 1]); j++) {
      const k = w[j] & 262143
      if (to.includes(k)) rows.push([i, k, j - start, w[j] >>> 18])
    }
  }
  assert.ok(rows.length, label)
  interventions.set(label, rows)
}
for (const route of timeline.ways) {
  for (let j = 1; j < route.major.length; j++) {
    const a = route.major[j - 1],
      b = route.major[j]
    include(a.type, b.type)
    if (!long) {
      const label = a.body + '>' + b.body
      include(a.index, b.index, label)
      const edges = interventions.get(label)
      assert.equal(edges.length, 1)
      assert.equal(edges[0][3], b.contact.n)
    }
  }
}
include('LgLG2', 'AN05B102d')
interventions.set('ascendingPair', [
  ...interventions.get('AN05B102d>DA1_vPN'),
  ...interventions.get('AN05B102d>LHAV4a4'),
])
interventions.set(
  'lastThree',
  ['AL-AST1', 'DA1_vPN', 'v2LN36'].flatMap((k) => interventions.get(k + '>VA1v_adPN')),
)
interventions.set('restore', [])
const normalTrials = long
  ? [...interventions].filter(([k]) =>
      [
        'intact',
        'WG1>AN05B102d',
        'AN05B102d>LHAV4a4',
        'AN05B102d>DA1_vPN',
        'ascendingPair',
        'lastThree',
        'LHAV4a4>DA1_lPN',
        'v2LN36>VA1v_adPN',
        'restore',
      ].includes(k),
    )
  : [...interventions]
let experiment = normalTrials,
  transfer
if (passive) {
  const model = await import('./weights.mjs')
  transfer = model.buildTransfer(g)
  experiment = model.conditions.map((v) => [v, []])
}
if (delayed || feedback) {
  include('AN05B102d', 'LHAV4c1')
  include('LHAV4c1', 'DA1_lPN')
  const variants = new Map()
  const A = 'AN05B102d>LHAV4a4',
    B = 'AN05B102d>LHAV4c1',
    C = 'LHAV4a4>DA1_lPN',
    D = 'LHAV4c1>DA1_lPN',
    E = 'AN05B102d>DA1_vPN'
  const union = (k, names = [k]) => {
    const values = names.flatMap((x) => interventions.get(x))
    assert.equal(new Set(values.map((r) => r.slice(0, 2).join('/'))).size, values.length)
    variants.set(k, values)
  }
  for (const k of ['intact', 'WG1>AN05B102d', A, B, C, D, E]) union(k)
  union('incomingBoth', [A, B])
  union('outgoingBoth', [C, D])
  union('incomingThree', [A, B, E])
  union('outgoingThree', [C, D, E])
  for (const k of [
    'DA1_lPN>AL-AST1',
    '11780>10629',
    'DA1_lPN>v2LN36',
    'v2LN36>VA1v_adPN',
    'lastThree',
    'restore',
  ]) {
    if (interventions.has(k)) union(k)
  }
  experiment = [...variants]
}
const keep = long ? 4500 : timeline.stop
const snapshot = check
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const sensoryFrame = (a) => [
  a.x,
  a.y,
  a.z,
  a.yaw,
  a.speed,
  a.brain.chem,
  a.brain.P1,
  a.muscle.song,
  a.body.left,
  a.body.right,
]
const rnd = (x) => +x.toFixed(10) + 0
function follow(k, rows, condition) {
  const w = new IrRoom(release('contactC'), treatments[condition])
  const actor = w.flies[0],
    s = actor.rival.skin,
    drive = s.drive.bind(s)
  let mask
  s.drive = (n, ...args) => {
    if (!mask && (!delayed || w.ms >= 980)) {
      const initial = n.graph
      assert.equal(initial.n, g.n)
      assert.ok(!initial.terminalPolarity)
      mask = passive && k !== 'intact' && k !== 'restore' ? transfer(k) : Array(initial.n)
      for (const [i, j, ix, num] of rows) {
        const a = initial.arbors?.[i],
          l = a ?? initial.links
        const pos = a ? ix : initial.ptr[i] + ix
        assert.equal(l[pos], j + (num << 18))
        mask[i] ??= new Int8Array(a ? a.length : initial.ptr[i + 1] - initial.ptr[i]).fill(1)
        assert.equal(mask[i][ix], 1)
        mask[i][ix] = 0
      }
      if (rows.length || (passive && k !== 'intact' && k !== 'restore'))
        n.graph = { ...initial, terminalPolarity: mask }
    }
    drive(n, ...args)
  }
  const count = Object.fromEntries(groups.map((t) => [t, 0]))
  const hash = createHash('sha256'),
    early = createHash('sha256')
  const traces = []
  const summary = w.flies.map(() => ({ song: 0 }))
  let onset = null
  while (w.ms < keep) {
    w.step()
    assert.ok(w.maxError < 1e-5)
    const core = actor.rival.core
    for (const t of groups) for (const i of sets.get(t)) count[t] += core.spikes[i]
    const p = w.flies.map(sensoryFrame)
    if (w.ms < timeline.stop) early.update(JSON.stringify(p))
    hash.update(JSON.stringify(p))
    for (const [i, a] of w.flies.entries()) summary[i].song += +(a.muscle.song > 0.2)
    if (s.field.peak[6] || s.field.peak[7]) onset ??= w.ms
    traces.push({ p, va: readout.VA1v_adPN.map((i) => core.spikes[i]) })
  }
  const before = early.digest('hex')
  if (k === 'intact' && condition !== 'cover') {
    const ref = timeline.summary.find((v) => v.condition === condition)
    assert.equal(before, ref.motor)
    assert.equal(traces[timeline.stop / 10 - 1].p[0][5], ref.trace.at(-1)[2])
  }
  return { traces, values: { condition, before, digest: hash.digest('hex'), count, onset, summary } }
}
function diff(ref, alt) {
  const result = ref.values.summary.map(() => ({
    distance: 0,
    first: null,
    chem: 0,
    change: null,
    p1: 0,
    song: 0,
  }))
  let va = null
  for (const [i, t] of ref.traces.entries()) {
    const q = alt.traces[i]
    if (!va && t.va.some((v, j) => v !== q.va[j])) va = [(i + 1) * 10, t.va, q.va]
    for (const [k, x] of t.p.entries()) {
      const y = q.p[k],
        d = result[k]
      const dist = Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
      if (dist > 0) d.first ??= (i + 1) * 10
      d.distance = Math.max(d.distance, dist)
      const delta = y[5] - x[5]
      if (delta) d.change ??= (i + 1) * 10
      d.chem = Math.max(d.chem, Math.abs(delta))
      d.p1 = Math.max(d.p1, Math.abs(y[6] - x[6]))
      d.song += +(y[7] > 0.2) - +(x[7] > 0.2)
    }
  }
  return { va, result }
}
function run(id, rows) {
  const old = follow(id, rows, 'off'),
    cover = follow(id, rows, 'cover'),
    full = follow(id, rows, 'full')
  return {
    id,
    ms: keep,
    cut: rows.map(([i, j, ix, n]) => [g.ids[i], g.ids[j], n]),
    off: old.values,
    cover: cover.values,
    full: full.values,
    local: diff(old, cover),
    whole: diff(old, full),
  }
}
function save(file) {
  writeFileSync(file + '.tmp', JSON.stringify(snapshot) + '\n')
  renameSync(file + '.tmp', file)
}
for (const [i, [id, edges]] of experiment.entries()) {
  if (!snapshot[i]) {
    assert.ok(!check)
    snapshot.push(run(id, edges))
    save(tmp)
  }
  const row = snapshot[i]
  assert.equal(row.id, id)
  assert.deepEqual(
    row.cut,
    edges.map(([a, b, j, n]) => [g.ids[a], g.ids[b], n]),
  )
  if (check && (i === 1 || process.argv.includes('--all'))) assert.deepEqual(run(id, edges), row)
  if (passive && id === 'unit') assert.deepEqual({ ...row, id: 'intact' }, snapshot[0])
  if (id === 'restore') assert.deepEqual({ ...row, id: 'intact' }, snapshot[0])
  const d = row.whole.result[0]
  console.log(
    i,
    id,
    row.cut.length,
    row.local.va?.[0],
    row.whole.va?.[0],
    rnd(d.chem),
    rnd(d.distance),
    d.song,
  )
}
assert.equal(snapshot.length, experiment.length)
if (!check) save(out)
