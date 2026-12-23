import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { bind, validate } from '../sap/whole.mjs'
import { view, indices, type } from '../sap/domain.mjs'
import { assay } from './assay.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const full = withCompartments(graph)
validate(full)
const plan = process.argv.includes('--positions')
const check = process.argv.includes('--check')
const dir = new URL('../results/unified/meniscus/', import.meta.url).pathname
const output = dir + (plan ? 'ranging' : 'gates') + '.json'
const work = process.env.CYBER_GATE ?? output + '.partial'
const prior = check
  ? JSON.parse(readFileSync(output))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(work))
    : []
function save(dest) {
  writeFileSync(dest + '.tmp', JSON.stringify(prior) + '\n')
  renameSync(dest + '.tmp', dest)
}
const groups = new Map(),
  vnc = []
for (const [k, line] of readFileSync(new URL('../native_fly/graph/nodes.csv', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .entries()) {
  const [, id, region, t] = line.trim().split(',')
  assert.equal(Number(id), full.ids[k])
  if (region === 'vnc_intrinsic') vnc.push(k)
  if (!/^(GNG|ANXXX462|INXXX1|DNge051|MN7|MN9)/.test(t)) continue
  if (!groups.has(t)) groups.set(t, [])
  groups.get(t).push(k)
}
const delayed = ['INXXX137', 'INXXX149', 'INXXX181'].flatMap((k) => groups.get(k))
assert.ok(delayed.length && delayed.every((i) => vnc.includes(i)))
const selected = [
  'ANXXX462a',
  'ANXXX462b',
  'GNG089',
  'GNG120',
  'GNG054',
  'GNG221',
  'GNG130',
  'DNge051',
  'GNG038',
  'GNG132',
  'MN7',
  'MN9',
]
const small = new Map(Array.from(indices, (i, k) => [i, k]))
const edits = [
  ['intact', []],
  ...['GNG089', 'GNG120', 'GNG054', 'GNG221'].map((t) => [t, [[t, 'MN7']]]),
  [
    'inhibitors',
    [
      ['GNG054', 'MN7'],
      ['GNG221', 'MN7'],
    ],
  ],
  ['GNG130', [['GNG130', 'MN9']]],
  ['DNge051', [['DNge051', 'MN9']]],
  ['ascendingA', [['ANXXX462a', 'GNG054']]],
  ['ascendingB', [['ANXXX462b', 'GNG054']]],
  [
    'ascendingAB',
    [
      ['ANXXX462a', 'GNG054'],
      ['ANXXX462b', 'GNG054'],
    ],
  ],
  ['positiveB', [['ANXXX462b', 'GNG089']]],
  ['early', [['GNG038', 'GNG132']]],
  ['late', [], delayed],
  ['cord', [], vnc],
  ['restore', []],
]
const schedule = []
if (plan) {
  const before = JSON.parse(readFileSync(dir + 'offsets.json')).filter(
    (r) => r.params.kind === 'sugar' && r.params.volume === 0.5,
  )
  assert.equal(before.length, 12)
  for (const q of before)
    for (const e of edits.filter((x) => ['intact', 'GNG054'].includes(x[0])))
      schedule.push([q.params, e, false])
} else
  for (const local of [false, true])
    for (const e of edits) {
      if (
        local &&
        !['intact', 'GNG089', 'GNG120', 'GNG054', 'GNG221', 'inhibitors', 'restore'].includes(e[0])
      )
        continue
      schedule.push([{ seed: 4119, kind: 'sugar', distance: 3, offset: 0, yaw: 0, volume: 0.5 }, e, local])
    }
function change(edits, local) {
  const source = local ? view() : full
  const mask = Array(source.n)
  const edges = []
  const id = (i) => (local ? indices[i] : i)
  const members = (t) => (local ? type(t) : groups.get(t))
  for (const [u, v] of edits) {
    let sum = 0
    for (const i of members(u)) {
      const row = source.arbors?.[i] ?? source.links.subarray(source.ptr[i], source.ptr[i + 1])
      const v0 = members(v)
      for (let k = 0; k < row.length; k++) {
        const link = row[k],
          j = link & 262143
        if (!v0.includes(j)) continue
        mask[i] ??= new Int8Array(row.length).fill(1)
        assert.equal(mask[i][k], 1)
        mask[i][k] = 0
        const count = link >>> 18
        edges.push([full.ids[id(i)], full.ids[id(j)], count])
        sum += count
      }
    }
    assert.ok(sum, u + ' → ' + v)
  }
  return { edges, network: edges.length ? { ...source, terminalPolarity: mask } : source }
}
function simulate(params, edit, local) {
  const [key, cuts, silenced = []] = edit
  const { edges, network } = change(cuts, local)
  let core
  const sense = createHash('sha256'),
    spikes = createHash('sha256'),
    before = createHash('sha256')
  const records = []
  for (const t of selected)
    for (const index of groups.get(t)) {
      const v = local ? small.get(index) : index
      if (v === undefined) continue
      records.push({ v, t, id: full.ids[index], at: null, n: 0 })
    }
  const setup = (w) => {
    const a = w.flies[0],
      p = a.palate.primary
    if (!local) {
      core = bind(a, network).cns
      for (const i of silenced) {
        assert.ok(!core.graph.sensory[i] && !core.graph.motor[i])
        core.silent[i] = 1
      }
    } else {
      core = p.brain
      if (edges.length) core.graph.terminalPolarity = network.terminalPolarity
    }
  }
  let final = 0,
    late = 0,
    initial = null
  const to = plan ? 450 : 80
  const observer = (w) => {
    const p = w.flies[0].palate.primary
    const input = JSON.stringify([w.ms, ...p.rank, ...p.weights])
    sense.update(input)
    if (w.ms <= 300) before.update(input)
    if (!initial && w.flies[0].palate.lips.some(Boolean)) initial = w.ms
    for (const x of records) {
      const n = core.spikes[x.v]
      x.n += n
      if (n) x.at ??= w.ms
    }
    if (w.ms > to * 10 - 100) final += core.fired
    if (!local) for (const i of delayed) late += core.spikes[i]
    const coded = new Uint32Array(core.nEmitted)
    for (let j = 0; j < core.nEmitted; j++) {
      const i = core.emitted[j]
      coded[j] = i + 262144 * core.spikes[i]
    }
    spikes.update(Buffer.from(coded.buffer))
  }
  const q = assay(params, { setup, observer, steps: to })
  return {
    q,
    edges,
    silenced: silenced.length,
    records,
    primary: initial,
    final,
    late,
    stimulus: sense.digest('hex'),
    early: before.digest('hex'),
    events: spikes.digest('hex'),
  }
}
let reference
for (const [index, [params, e, local]] of schedule.entries()) {
  const key = e[0]
  let item = prior[index]
  if (
    !item ||
    (check &&
      (process.argv.includes('--all') ||
        (!plan && ['intact', 'GNG054', 'cord'].includes(key)) ||
        (plan && index < 4)))
  ) {
    const t = simulate(params, e, local)
    if (check) assert.deepEqual(t, item.t)
    else {
      item = { key, local, t }
      prior.push(item)
      save(work)
    }
  }
  assert.equal(key, item.key)
  assert.equal(local, item.local)
  const { t } = item
  assert.deepEqual(t.q.params, params)
  if (key === 'intact') reference = t
  assert.equal(t.early, reference.early)
  if (key === 'restore') assert.deepEqual(t, reference)
  if (key === 'cord' || key === 'late') assert.equal(t.late, 0)
  const q = t.q
  console.log(
    index,
    params.seed,
    local ? 'local' : 'full',
    key,
    t.edges.reduce((s, k) => s + k[2], 0),
    t.silenced,
    q.n.MN9,
    q.n.MN7,
    q.first.draw,
    q.account.subjects[0].drawn.toFixed(6),
    q.intake.toFixed(6),
    t.late,
    t.final,
  )
  globalThis.gc?.()
}
assert.equal(prior.length, schedule.length)
if (!check) save(output)
