import { Community } from '../unified/world.mjs'
import { setup } from '../unified/scenes.mjs'
import { attachLaunch, dn, projectionInto } from './launch.mjs'
import { id, types } from '../motor/connect.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const round = (x) => +x.toFixed(8)
const dest = new URL('../results/unified/radial/launch.json', import.meta.url).pathname
const check = process.argv.includes('--check')
const progress = process.env.CYBER_LAUNCH_PROGRESS ?? dest + '.partial'
const file = check
  ? JSON.parse(readFileSync(dest))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(progress))
    : []
const arms = ['original', 'all', 'link', 'input', 'restore']
const plan = [4119, 105821, 271723, 891211].flatMap((seed, j) => [
  ...['open', 'fed', 'screen', 'pool'].flatMap((id) =>
    ['original', 'all'].map((arm) => ({ seed, id, arm, ms: 6000 })),
  ),
  ...[-1, 1].flatMap((side) =>
    arms.map((arm) => ({ seed, id: 'shadow', arm, side, distance: [6, 10, 16, 22][j], ms: 3000 })),
  ),
  ...['original', 'all'].map((arm) => ({ seed, id: 'dark', arm, side: 1, distance: 6, ms: 3000 })),
])
const taps = []
const p = new Float64Array(22)
for (let j = 0; j < id.loom.length; j++) {
  const q = new Float64Array(id.loom.length)
  q[j] = 1
  projectionInto(q, p.fill(0), 1)
  for (let i = 0; i < p.length; i++) if (p[i]) taps.push([types.loom[j], dn[i], p[i]])
}
assert.equal(taps.length, 971)
assert.equal(
  taps.filter(([a, b]) => a === 'LPLC2' && b === 'DNp103').reduce((s, r) => s + r[2], 0),
  5065,
)
function run(task) {
  const { seed, id, arm, side, distance, ms } = task
  const cfg = setup(['open', 'screen', 'pool'].includes(id) ? id : 'open')
  if (!['open', 'screen', 'pool'].includes(id)) cfg.flies[0].energy = 0.89
  const w = new Community({ ...cfg, seed }),
    [m] = w.flies
  if (id === 'dark') w.cut.blind = true
  if (distance) {
    // Same external disk as the existing shadow experiment. Initial centre and
    // onset are set before any step. This is an optical stimulus, never a pulse
    // sent to an interneuron, motor pool or muscle.
    w.threat = { x: m.x + distance * Math.cos(0.73), y: m.y + side * distance * Math.sin(0.73), start: 0 }
  }
  const x = m.brain.environment.flight,
    t = m.thorax
  const opts = { input: arm === 'input', link: arm === 'link' || arm === 'restore' }
  const extra = arm === 'original' ? null : attachLaunch(m, opts)
  if (arm === 'restore') opts.link = false
  let earliest = null,
    unloaded = null,
    peak = 0,
    exposure = 0,
    gf = 0,
    output = 0,
    oa = 0,
    raise = 0,
    spike = null
  const d = new Float64Array(22),
    position = []
  while (w.ms < ms) {
    w.step()
    for (let i = 0; i < d.length; i++) d[i] = Math.max(d[i], x.drive[i])
    peak = Math.max(peak, x.driveMean)
    oa = Math.max(oa, x.oa)
    gf = Math.max(gf, m.brain.gf)
    output = Math.max(output, x.output)
    raise = Math.max(raise, x.wingSignal)
    exposure = Math.max(exposure, m.stimulus.expansion)
    if (!m.physical.support) unloaded ??= w.ms
    if (t.air.total) earliest ??= w.ms
    if (m.mech.tdt.spikes.some((z) => z)) spike ??= w.ms
    if (w.ms % 250 === 0)
      position.push([
        w.ms,
        round(m.x),
        round(m.y),
        round(m.z),
        round(m.yaw),
        round(x.driveMean),
        round(x.output),
      ])
    assert.ok(w.maxError < 1e-5)
  }
  if (extra) assert.equal(extra.steps, ms / 10)
  return {
    ...task,
    peak: round(peak),
    oa: round(oa),
    gf: round(gf),
    output: round(output),
    raise: round(raise),
    drive: Array.from(d, round),
    extra: round(extra?.peak ?? 0),
    exposure: round(exposure),
    spike,
    unloaded,
    earliest,
    flights: t.air.total,
    landings: t.landed,
    repeat: t.repeat,
    maxZ: round(t.altitude),
    food: round(m.stats.foodNL),
    water: round(m.stats.waterNL),
    position,
  }
}
function save(f) {
  writeFileSync(f + '.tmp', JSON.stringify(file) + '\n')
  renameSync(f + '.tmp', f)
}
for (const [j, t] of plan.entries()) {
  if (!file[j]) {
    assert.ok(!check)
    file.push(run(t))
    save(progress)
  }
  const r = file[j]
  for (const [k, v] of Object.entries(t)) assert.equal(r[k], v)
  if (check && [0, 1, 8, 9, 10, 11, 12, 18, 19, 47].includes(j)) assert.deepEqual(run(t), r)
  if (t.id === 'dark') assert.equal(r.extra, 0)
  if (t.arm === 'restore') assert.deepEqual({ ...r, arm: 'all' }, file[j - 3])
  console.log(
    j,
    r.id,
    r.seed,
    r.arm,
    r.side ?? '',
    r.extra,
    r.peak,
    r.output,
    r.gf,
    r.spike,
    r.earliest,
    r.flights,
  )
}
assert.equal(file.length, plan.length)
if (!check) save(dest)
