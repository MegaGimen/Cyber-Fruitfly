import { anatomy, Motion, integrate } from './motion.mjs'
import { locations, slide } from './stimulus.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { id, projection } from '../motor/connect.mjs'
import assert from 'node:assert/strict'
const target = new URL('../results/unified/radial/sweep.json', import.meta.url).pathname
const tmp = process.env.CYBER_SWEEP_PROGRESS ?? target + '.partial'
const check = process.argv.includes('--check')
const rows = check
  ? JSON.parse(readFileSync(target))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const plan = []
for (const rv of [40, 10, 80, 160, 320])
  for (const kind of ['dark', 'bright', 'recede', 'dim']) plan.push({ az: -35, el: 0, rv, kind })
for (const [az, el] of [
  [35, 0],
  [-18, 0],
  [-55, 0],
  [-70, 0],
  [18, 0],
  [55, 0],
  [70, 0],
  [-35, -26],
  [-35, 26],
  [-35, -35],
  [-35, 35],
  [35, -35],
  [35, 35],
])
  for (const kind of ['dark', 'recede', 'dim', 'occluded']) plan.push({ az, el, rv: 40, kind })
for (const cut of ['T4', 'T5', 'LPi', 'LPi43', 'LPLC2', 'restored'])
  plan.push({ az: -35, el: 0, rv: 40, kind: 'dark', cut })
for (const kind of ['dark', 'bright', 'recede', 'dim', 'flat'])
  plan.push({ az: -35, el: 0, rv: 0, extent: 30, kind })
const modes = [
  ['product', 1],
  ['pairs', 1],
  ['net', 1],
  ['product', 2],
  ['product', 3.85],
]
const out = projection('loom>gf')
const tidy = (x) => Number(x.toPrecision(11))
function trial(task) {
  const { az, el } = task
  const { next, end } = slide(task)
  const cut = task.cut && task.cut !== 'restored' ? { [task.cut]: true } : {}
  const d = locations(az, el, anatomy.centres)
  const here = [],
    away = []
  for (let i = 0; i < d.length; i++) (anatomy.leftTarget[i] === +(az > 0) ? here : away).push(i)
  const focus = here
    .slice()
    .sort((i, j) => d[i] - d[j])
    .slice(0, 5)
  const x = new Motion(),
    wc = new Float64Array(id.loom.length),
    gf = new Float64Array(id.gf.length)
  const trace = modes.map(([name, gain]) => ({
    name,
    gain,
    v: new Float64Array(d.length),
    total: new Float64Array(d.length),
    cell: 0,
    local: 0,
    population: 0,
    projection: 0,
    which: 0,
    sideLeak: 0,
    when: null,
  }))
  const start = next(-1)
  if (start.some((v) => v !== 0))
    for (let i = 0; i < 200; i++) {
      x.step(start, cut)
      for (const t of trace) if (!cut.LPLC2) integrate(t.v, x.ex, x.inh, t.gain, t.name)
    }
  for (const t of trace) t.before = t.v.slice()
  let activations = 0
  for (let j = 0; j <= end + 200; j++) {
    x.step(next(j), cut)
    for (const t of trace) {
      if (!cut.LPLC2) integrate(t.v, x.ex, x.inh, t.gain, t.name)
      let near = 0,
        pop = 0
      for (const i of here) {
        const v = t.v[i] - t.before[i]
        wc[anatomy.map[i]] = v
        t.total[i] += Math.max(0, v)
        pop += v
        t.cell = Math.max(t.cell, v)
      }
      for (const i of away) t.sideLeak = Math.max(t.sideLeak, Math.abs(t.v[i] - t.before[i]))
      for (const i of focus) near += wc[anatomy.map[i]]
      t.population = Math.max(t.population, pop / here.length)
      if (near / focus.length > t.local) {
        t.local = near / focus.length
        t.when = (j - end) * 10
      }
      out(wc, gf.fill(0))
      t.projection = Math.max(t.projection, ...gf)
    }
    activations += +x.drive.some((v) => v > 0)
  }
  const records = trace.map((t) => {
    const peak = Math.max(...t.total)
    const best = t.total.indexOf(peak)
    return {
      name: t.name,
      gain: t.gain,
      cell: tidy(t.cell),
      local: tidy(t.local),
      meanPeak: tidy(t.population),
      when: t.when,
      gf: tidy(t.projection),
      leak: tidy(t.sideLeak),
      degree: peak ? tidy(d[best]) : null,
    }
  })
  return { task, records, activations }
}
function save(file) {
  writeFileSync(file + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(file + '.tmp', file)
}
for (const [i, t] of plan.entries()) {
  if (!rows[i]) {
    assert.ok(!check)
    rows[i] = trial(t)
    save(tmp)
  }
  const q = rows[i]
  assert.deepEqual(q.task, t)
  if (t.cut === 'restored') assert.deepEqual(q.records, rows[0].records)
  if (t.kind === 'occluded' || t.cut === 'LPLC2' || t.kind === 'flat')
    assert.ok(q.records.every((v) => v.gf === 0 && v.local === 0))
  if (check && [0, 1, 2, 3, 20, 31, 72, 74, 76, 77, 78].includes(i)) assert.deepEqual(trial(t), q)
  const z = q.records[0]
  console.log(i, t.kind, t.az, t.el, t.rv, t.cut ?? '', z.local, z.gf, z.when, z.degree, z.leak)
}
assert.equal(rows.length, plan.length)
if (!check) save(target)
