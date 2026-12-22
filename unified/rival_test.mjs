import { archiveOdor } from './archive_odor.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { graph } from './native_node.mjs'
import { groups } from './rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const file = new URL('../results/unified/identity/rivals.json', import.meta.url)
const seeds = [4119, 127723, 237733, 357713, 487717, 612311, 728389, 818713, 978031]
const arms = [
  'rivals',
  'familiar',
  'trio',
  'Or67d',
  'Or65a',
  'Tk',
  'AIP',
  'bristle',
  'blind',
  'noCoat',
  'LgAG1',
  'AN05B023a',
  'AN05B102a',
  'no7T',
]
function run(seed, arm) {
  const config = setup(
    ['familiar', 'priorOr65aOff'].includes(arm) ? 'familiar' : arm === 'trio' ? 'trio' : 'rivals',
  )
  const k = seeds.indexOf(seed)
  const d = [4, 3.1, 4.8, 5.7, 6.5, 3.3, 4.1, 5.2, 6.1][k]
  const theta = [0, 0.08, -0.16, 0.23, -0.3, -0.12, 0.25, -0.18, 0.33][k]
  for (const [i, f] of config.flies.slice(0, 2).entries()) {
    f.x = ((i ? 1 : -1) * d) / 2 - (arm === 'trio' ? Math.max(0, d / 2 - 2) : 0)
    f.yaw += theta
    if (arm === 'no7T') f.tricosene = 0
    if (arm === 'noCoat') f.tricosene = f.cva = 0
  }
  for (const f of config.flies)
    for (const b of config.boxes ?? [])
      assert.ok(
        f.x <= b.left - 0.86 || f.x >= b.right + 0.86 || f.y <= b.bottom - 0.86 || f.y >= b.top + 0.86,
      )
  const w = archiveOdor(new Community({ ...config, seed }))
  for (const c of [w.cut, w.dark]) c[arm] = true

  const trace = [],
    touches = w.flies.map(() => [0, 0, 0, 0, 0, 0]),
    chemical = []
  for (let j = 0; j < 300; j++) {
    w.step()
    w.flies.forEach((a, i) => {
      for (let k = 0; k < 6; k++) if (a.stimulus.coating[k]) touches[i][k]++
      const z = a.rival.counts
      if (z.LgAG1 || z.AN05B023a || z.AN05B102a) chemical.push([w.ms, i, z.LgAG1, z.AN05B023a, z.AN05B102a])
      if (!a.stimulus.coating.some(Boolean)) assert.equal(a.stimulus.tricosene, 0)
    })
    assert.ok(w.maxError < 1e-5)
    if (j % 5 === 4)
      trace.push(w.flies.map((a) => [a.x, a.y, a.z, a.rival.left, a.rival.right].map((x) => +x.toFixed(6))))
  }
  assert.notEqual(w.flies[0].rival.core, w.flies[1].rival.core)
  return {
    seed,
    arm,
    d,
    theta,
    trace,
    touches,
    chemical,
    stats: w.flies.map((a) => a.rival.sum),
    error: w.maxError,
  }
}
// Offline stimulation controls are intentionally outside the worker.
function stimulus(target, off, raw = false) {
  const n = new NerveCord(graph, 0.275, raw ? Infinity : 2000, raw ? 0 : 0.15)
  const counts = {}
  for (const k of off) for (const i of groups[k]) n.silent[i] = 1
  for (const k of target) for (const i of groups[k]) n.inject(i, 25)
  for (let j = 0; j < 30; j++) {
    n.advance()
    for (const [k, ids] of Object.entries(groups))
      counts[k] = (counts[k] ?? 0) + ids.reduce((s, i) => s + n.spikes[i], 0)
  }
  return { target, off, raw, counts }
}
const check = process.argv.includes('--check')
const controls = [
  stimulus([], []),
  stimulus(['ORN_DA1', 'ORN_DL3'], []),
  stimulus(['Tk'], []),
  stimulus(['AIP'], []),
  stimulus(['AIP'], ['DNpe050', 'DNp60']),
  stimulus(['AIP'], [], true),
]
assert.ok(Object.values(controls[0].counts).every((x) => x === 0))
assert.ok(controls[3].counts.DNpe050 > 0 && controls[4].counts.DNpe050 === 0)
console.log(
  'controls',
  controls.map((c) => [
    c.counts.Tk,
    c.counts.AIP,
    c.counts.DNpe050,
    c.counts.DNp60,
    c.counts.left + c.counts.right,
  ]),
)
const plan = seeds.flatMap((s, i) => (i ? arms.slice(0, 3) : arms).map((a) => [s, a]))
const report = check ? JSON.parse(await readFile(file)) : { controls, plan, rows: [] }
assert.deepEqual(report.controls, controls)
assert.deepEqual(report.plan, plan)
for (const [i, [seed, arm]] of plan.entries()) {
  if (check && i >= arms.length) continue
  const row = run(seed, arm)
  if (check) assert.deepEqual(row, report.rows[i])
  else report.rows.push(row)
  const a = row.stats[0]
  console.log(
    seed,
    arm,
    a.DA1_lPN,
    a.LgAG1,
    a.AN05B023a,
    a.AN05B102a,
    a.Tk,
    a.AIP,
    a.DNpe050,
    a.left + a.right,
  )
}
assert.equal(report.rows.length, plan.length)
for (const { arm, stats, seed, trace } of report.rows) {
  if (arm === 'familiar')
    assert.deepEqual(trace, report.rows.find((r) => r.seed === seed && r.arm === 'rivals').trace)
  if (arm === 'noCoat') assert.ok(stats.every((a) => !a.ORN_DA1 && !a.ORN_DL3))
  if (arm === 'rivals') assert.ok(stats.every((a) => a.ORN_DA1 && a.DA1_lPN))
}
if (!check) await writeFile(file, JSON.stringify(report) + '\n')
